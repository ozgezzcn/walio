import { create } from 'zustand';
import type { z } from 'zod';

import {
  addMonths,
  compareMonthKeys,
  localDayFromDate,
  toMonthKey,
  type LocalDay,
} from '@/domain/calculations/calendar';
import { openAppDatabase } from '@/data/db/client';
import { acquireDatabaseOwnership } from '@/data/db/tabLock';
import type { Db } from '@/data/db/types';
import { DataError } from '@/data/repositories/errors';
import {
  exportBackup,
  serializeBackup,
  exportExpensesCsv,
  parseBackup,
  previewBackup,
  restoreBackup,
  type Backup,
  type BackupPreview,
} from '@/data/repositories/backupRepository';
import {
  completeOnboarding,
  ONBOARDING_DRAFT_KEY,
  resetAllData,
  type OnboardingInput,
  repairOnboardingMarker,
} from '@/data/repositories/appRepository';
import {
  copyPlan,
  getPlan,
  latestPlanBefore,
  setCategoryLimit,
  setMonthlyLimit,
  writePlanInTx,
  type StoredPlan,
} from '@/data/repositories/budgetRepository';
import {
  archiveCategory,
  categoryUsage,
  deleteUnusedCategory,
  hasBudgetBefore,
  insertCategory,
  listCategories,
  unarchiveCategory,
  updateCategory,
  type NewCategory,
} from '@/data/repositories/categoryRepository';
import {
  createExpense,
  deleteExpense,
  getExpense,
  listMonthExpenses,
  restoreExpense,
  updateExpense,
  type CreateResult,
  type ExpenseInput,
} from '@/data/repositories/expenseRepository';
import {
  readDocument,
  readSettings,
  writeDocument,
  writeSetting,
  type AppSettings,
  type SettingKey,
} from '@/data/repositories/settingsRepository';
import type { Category, CategoryId, ExpenseId, ExpenseRecord, MonthKey } from '@/domain/models/budget';
import { toMinor } from '@/domain/models/money';

import { useSettingsStore } from './settingsStore';

export type MonthData = {
  monthKey: MonthKey;
  plan: StoredPlan | null;
  expenses: ExpenseRecord[];
  /** Latest earlier month with a plan (offer "copy plan" when this month has none, B1). */
  copySource: MonthKey | null;
  /** Previous calendar month: plan + expenses for comparisons (analytics). */
  previous: { plan: StoredPlan | null; expenses: ExpenseRecord[] };
};

/** `blocked`: web only, another tab owns the database; boot continues when it closes. */
type Status = 'booting' | 'blocked' | 'ready' | 'error';

type AppState = {
  status: Status;
  db: Db | null;
  settings: AppSettings | null;
  /** All categories, archived included (history needs their names). */
  categories: Category[];
  today: LocalDay;
  selectedMonth: MonthKey;
  month: MonthData | null;
  /** Bumps on every successful write; screens use it to re-read lists. */
  revision: number;
  /** The last soft-deleted expense, for Undo (C4). */
  lastDeleted: ExpenseRecord | null;
  /**
   * Set only after the onboarding transaction committed: the success screen shows it once, then
   * the dashboard. Session-only (never stored), so a restart always opens the dashboard.
   */
  onboardingSuccess: OnboardingInput | null;

  boot: (open?: () => Promise<Db>, now?: Date) => Promise<void>;
  refresh: () => Promise<void>;
  /** Re-reads "today" (foreground, midnight / month rollover, T4). */
  syncToday: (now?: Date) => Promise<void>;
  selectMonth: (monthKey: MonthKey) => Promise<void>;
  finishOnboarding: (input: OnboardingInput, now?: Date) => Promise<void>;
  dismissOnboardingSuccess: () => void;
  loadOnboardingDraft: <T>(schema: z.ZodType<T>) => Promise<T | null>;
  saveOnboardingDraft: (draft: unknown) => Promise<void>;
  addExpense: (operationId: string, input: ExpenseInput, now?: Date) => Promise<CreateResult>;
  editExpense: (id: ExpenseId, input: ExpenseInput, now?: Date) => Promise<void>;
  removeExpense: (id: ExpenseId) => Promise<void>;
  undoRemove: (id: ExpenseId) => Promise<void>;
  setMonthlyLimit: (limitMinor: number) => Promise<void>;
  setCategoryLimit: (categoryId: CategoryId, limitMinor: number) => Promise<void>;
  copyPlanFrom: (source: MonthKey) => Promise<void>;
  /** New plan for the selected month: the limit, active categories at 0 (tracked, V3). */
  createPlanForSelectedMonth: (limitMinor: number) => Promise<void>;
  createCategory: (input: NewCategory, limitMinor: number) => Promise<void>;
  editCategory: (id: CategoryId, patch: { name?: string; icon?: string; color?: string }) => Promise<void>;
  /** Archives a used category, deletes an unused one. Returns what happened. */
  removeCategory: (id: CategoryId) => Promise<'archived' | 'deleted'>;
  restoreCategory: (id: CategoryId) => Promise<void>;
  updateSetting: <K extends SettingKey>(key: K, value: AppSettings[K]) => Promise<void>;
  resetEverything: () => Promise<void>;
  /** JSON text of a full backup (nothing leaves the device unless the user shares the file). */
  createBackup: (appVersion: string) => Promise<string>;
  exportCsv: (options: Omit<Parameters<typeof exportExpensesCsv>[1], 'currency'>) => Promise<string>;
  /** Replaces all data with a validated backup (one transaction) and reloads everything. */
  restoreFromBackup: (backup: Backup) => Promise<void>;
  /** Parses + validates a backup file; throws DataError('invalid-backup', { reason }). */
  inspectBackup: (text: string) => { backup: Backup; preview: BackupPreview };
};

function requireDb(db: Db | null): Db {
  if (!db) throw new Error('Database not ready');
  return db;
}

async function loadMonth(db: Db, monthKey: MonthKey): Promise<MonthData> {
  const prevKey = addMonths(monthKey, -1);
  const [plan, expenses, copySource, prevPlan, prevExpenses] = await Promise.all([
    getPlan(db, monthKey),
    listMonthExpenses(db, monthKey),
    latestPlanBefore(db, monthKey),
    getPlan(db, prevKey),
    listMonthExpenses(db, prevKey),
  ]);
  return { monthKey, plan, expenses, copySource, previous: { plan: prevPlan, expenses: prevExpenses } };
}

/** Pushes persisted preferences into the UI settings store (theme provider, haptics). */
function applyPreferences(settings: AppSettings) {
  const ui = useSettingsStore.getState();
  ui.setThemePreference(settings.themePreference);
  ui.setHapticsEnabled(settings.hapticsEnabled);
  ui.setReducedMotion(settings.reducedMotion);
  ui.setLanguage(settings.language);
}

/** Longest a cold start may wait for SQLite before showing the error + retry state. */
export const BOOT_TIMEOUT_MS = 10_000;
let bootAttempt = 0;
/**
 * An open that outlived its boot timeout. A retry waits for it instead of opening the database a
 * second time (web OPFS allows one connection; native would run two migration passes).
 */
let pendingOpen: { open: () => Promise<Db>; promise: Promise<Db> } | null = null;

/**
 * Real app state. SQLite holds the truth; this store keeps the selected month's rows as a cache
 * and re-reads after every write (derived totals, C1). Financial state never depends on an
 * animation: writes complete first, then the UI animates to the new values.
 */
export const useAppStore = create<AppState>()((set, get) => {
  const isEditableMonth = (key: MonthKey) => compareMonthKeys(key, toMonthKey(get().today)) >= 0;
  /** C7: plans of past months are history; writes target the current or a future month only. */
  const editableMonth = (): MonthKey => {
    const key = get().selectedMonth;
    if (!isEditableMonth(key)) throw new DataError('past-month', { monthKey: key });
    return key;
  };

  const reload = async (patch: Partial<AppState> = {}) => {
    const db = requireDb(get().db);
    const before = get().selectedMonth;
    // A patch may move the selection (restore, reset): load the month it selects, so the month on
    // screen is always the month that edits write to.
    const monthKey = patch.selectedMonth ?? before;
    const [categories, month] = await Promise.all([
      listCategories(db, { includeArchived: true }),
      loadMonth(db, monthKey),
    ]);
    // The user may have switched months while this was loading: keep their choice and its rows.
    if (get().selectedMonth === before) {
      set({ ...patch, categories, month, revision: get().revision + 1 });
    } else {
      const { selectedMonth: _replaced, ...rest } = patch;
      set({ ...rest, categories, revision: get().revision + 1 });
    }
  };

  /**
   * Re-reads after a committed write. The write already succeeded, so a failed refresh must not
   * surface as a failed save (a retry would then be a silent duplicate, C2): retry once, and keep
   * the committed patch either way.
   */
  const afterWrite = async (patch: Partial<AppState> = {}) => {
    try {
      await reload(patch);
    } catch {
      try {
        await reload(patch);
      } catch (error) {
        if (__DEV__)
          console.warn('Refresh after write failed', error instanceof Error ? error.message : error);
        set({ ...patch, revision: get().revision + 1 });
      }
    }
  };

  return {
    status: 'booting',
    db: null,
    settings: null,
    categories: [],
    today: localDayFromDate(new Date()),
    selectedMonth: toMonthKey(localDayFromDate(new Date())),
    month: null,
    revision: 0,
    lastDeleted: null,
    onboardingSuccess: null,

    boot: async (open = openAppDatabase, now = new Date()) => {
      const attempt = ++bootAttempt;
      set({ status: 'booting' });
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        // Waiting for another tab is not a failure: no timeout runs until this tab owns the data.
        const waiting = acquireDatabaseOwnership(() => {
          if (attempt === bootAttempt) set({ status: 'blocked' });
        });
        if (waiting) {
          await waiting;
          if (attempt !== bootAttempt) return;
          set({ status: 'booting' });
        }
        // A database that never answers ends in the error state (with retry), not a spinner.
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('boot-timeout')), BOOT_TIMEOUT_MS);
        });
        const opening = pendingOpen?.open === open ? pendingOpen.promise : open();
        const entry = { open, promise: opening };
        pendingOpen = entry;
        opening.catch(() => {
          if (pendingOpen === entry) pendingOpen = null;
        });
        const db = await Promise.race([opening, timeout]);
        if (pendingOpen === entry) pendingOpen = null;
        // An existing user is never treated as new (lost "onboarded" marker → restored).
        await Promise.race([repairOnboardingMarker(db, now), timeout]);
        const settings = await Promise.race([readSettings(db), timeout]);
        applyPreferences(settings);
        const today = localDayFromDate(now);
        const selectedMonth = toMonthKey(today);
        const [categories, month] = await Promise.race([
          Promise.all([listCategories(db, { includeArchived: true }), loadMonth(db, selectedMonth)]),
          timeout,
        ]);
        if (attempt !== bootAttempt) return; // a retry replaced this attempt
        set({
          status: 'ready',
          db,
          settings,
          categories,
          today,
          selectedMonth,
          month,
          revision: 0,
          lastDeleted: null,
        });
      } catch (error) {
        if (attempt !== bootAttempt) return;
        if (__DEV__) console.warn('Database failed to open', error instanceof Error ? error.message : error);
        set({ status: 'error' });
      } finally {
        clearTimeout(timer);
      }
    },

    refresh: () => reload(),

    syncToday: async (now = new Date()) => {
      const today = localDayFromDate(now);
      const previous = get().today;
      if (today.year === previous.year && today.month === previous.month && today.day === previous.day)
        return;
      const wasOnCurrent = get().selectedMonth === toMonthKey(previous);
      set({ today, ...(wasOnCurrent ? { selectedMonth: toMonthKey(today) } : {}) });
      if (get().db) await afterWrite();
    },

    selectMonth: async (monthKey) => {
      const db = requireDb(get().db);
      set({ selectedMonth: monthKey });
      const month = await loadMonth(db, monthKey);
      // Ignore a stale response if the user already moved on.
      if (get().selectedMonth === monthKey) set({ month });
    },

    finishOnboarding: async (input, now = new Date()) => {
      const db = requireDb(get().db);
      await completeOnboarding(db, input, now);
      const settings = await readSettings(db);
      await afterWrite({ settings, onboardingSuccess: input });
    },

    dismissOnboardingSuccess: () => set({ onboardingSuccess: null }),

    loadOnboardingDraft: (schema) => readDocument(requireDb(get().db), ONBOARDING_DRAFT_KEY, schema),
    saveOnboardingDraft: (draft) => writeDocument(requireDb(get().db), ONBOARDING_DRAFT_KEY, draft),

    addExpense: async (operationId, input, now = new Date()) => {
      const result = await createExpense(requireDb(get().db), operationId, input, now);
      await afterWrite();
      return result;
    },

    editExpense: async (id, input, now = new Date()) => {
      await updateExpense(requireDb(get().db), id, input, now);
      await afterWrite();
    },

    removeExpense: async (id) => {
      const db = requireDb(get().db);
      const record = await getExpense(db, id);
      if (!record) return;
      await deleteExpense(db, id);
      await afterWrite({ lastDeleted: record });
    },

    undoRemove: async (id) => {
      const record = get().lastDeleted;
      // Only the expense this snackbar was shown for (a newer delete replaces the undo target).
      if (!record || record.id !== id) return;
      await restoreExpense(requireDb(get().db), record.id);
      await afterWrite({ lastDeleted: null });
    },

    setMonthlyLimit: async (limitMinor) => {
      await setMonthlyLimit(requireDb(get().db), editableMonth(), limitMinor);
      await afterWrite();
    },

    setCategoryLimit: async (categoryId, limitMinor) => {
      await setCategoryLimit(requireDb(get().db), editableMonth(), categoryId, limitMinor);
      await afterWrite();
    },

    copyPlanFrom: async (source) => {
      await copyPlan(requireDb(get().db), source, editableMonth());
      await afterWrite();
    },

    createPlanForSelectedMonth: async (limitMinor) => {
      const db = requireDb(get().db);
      const active = get().categories.filter((c) => c.archivedAt === null);
      const monthKey = editableMonth();
      await db.transaction(async (tx) => {
        // Never overwrite an existing plan from a stale "no plan" view.
        if (await getPlan(tx, monthKey)) throw new DataError('plan-exists');
        await writePlanInTx(tx, {
          monthKey,
          limitMinor: toMinor(limitMinor),
          currency: get().settings?.currency ?? 'TRY',
          categoryBudgets: active.map((c) => ({ categoryId: c.id, limitMinor: toMinor(0) })),
        });
      });
      await afterWrite();
    },

    createCategory: async (input, limitMinor) => {
      const db = requireDb(get().db);
      // A category created while viewing a past month joins the current month's plan (C7).
      const month = isEditableMonth(get().selectedMonth) ? get().selectedMonth : toMonthKey(get().today);
      await db.transaction(async (tx) => {
        await insertCategory(tx, input);
        const plan = await getPlan(tx, month);
        // The new category joins this month's plan (V4 still checked by writePlanInTx).
        if (plan) {
          await writePlanInTx(tx, {
            ...plan,
            categoryBudgets: [
              ...plan.categoryBudgets,
              { categoryId: input.id as CategoryId, limitMinor: toMinor(limitMinor) },
            ],
          });
        }
      });
      await afterWrite();
    },

    editCategory: async (id, patch) => {
      await updateCategory(requireDb(get().db), id, patch);
      await afterWrite();
    },

    removeCategory: async (id) => {
      const db = requireDb(get().db);
      const currentMonth = toMonthKey(get().today);
      // One transaction: usage check + archive/delete never leave a half-applied state.
      const used = await db.transaction(async (tx) => {
        const referenced = (await categoryUsage(tx, id)) > 0 || (await hasBudgetBefore(tx, id, currentMonth));
        if (referenced) await archiveCategory(tx, id, currentMonth);
        else await deleteUnusedCategory(tx, id, currentMonth);
        return referenced;
      });
      await afterWrite();
      return used ? 'archived' : 'deleted';
    },

    restoreCategory: async (id) => {
      await unarchiveCategory(requireDb(get().db), id);
      await afterWrite();
    },

    updateSetting: async (key, value) => {
      const db = requireDb(get().db);
      await writeSetting(db, key, value);
      const settings = await readSettings(db);
      applyPreferences(settings);
      set({ settings });
    },

    resetEverything: async () => {
      const db = requireDb(get().db);
      await resetAllData(db);
      const settings = await readSettings(db);
      applyPreferences(settings);
      await afterWrite({ settings, lastDeleted: null, selectedMonth: toMonthKey(get().today) });
    },

    createBackup: async (appVersion) =>
      // One read transaction: a consistent snapshot even if a write is queued meanwhile. The file
      // is refused when restore could not read it back (size limit, MAX_BACKUP_BYTES).
      serializeBackup(await requireDb(get().db).transaction((tx) => exportBackup(tx, appVersion))),

    exportCsv: (options) =>
      exportExpensesCsv(requireDb(get().db), { ...options, currency: get().settings?.currency ?? 'TRY' }),

    inspectBackup: (text) => {
      const backup = parseBackup(text);
      return { backup, preview: previewBackup(backup) };
    },

    restoreFromBackup: async (backup) => {
      const db = requireDb(get().db);
      await restoreBackup(db, backup);
      const settings = await readSettings(db);
      applyPreferences(settings);
      await afterWrite({ settings, lastDeleted: null, selectedMonth: toMonthKey(get().today) });
    },
  };
});
