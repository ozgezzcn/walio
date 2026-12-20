import { z } from '@/data/zod';

import { csvRow, minorToDecimalString } from '@/domain/calculations/csv';
import { CATEGORY_NAME_MAX_LENGTH, categoryNameKey } from '@/domain/calculations/validation';
import { isValidLocalDate, localDayFromDate, toLocalDate } from '@/domain/calculations/calendar';
import { utf8ByteLength } from '@/domain/calculations/utf8';
import { MAX_AMOUNT_MINOR } from '@/domain/models/money';

import type { Db, SqlExecutor } from '../db/types';
import { SCHEMA_VERSION } from '../migrations';

import { DataError } from './errors';
import { noteColumns } from './expenseRepository';
import { readSettings, settingsSchema, writeSetting, type SettingKey } from './settingsRepository';

/** Format id written into every backup file (D-065). */
export const BACKUP_FORMAT = 'walio-backup';
/** Written before the Walio rename; such files keep restoring (D-065). */
const LEGACY_BACKUP_FORMAT = 'paymobile-backup';
/**
 * Largest backup file, in UTF-8 bytes. Export and restore share it, so every file the app writes
 * can be read back. Years of expenses take well under 1 MB.
 */
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;

const minor = z
  .number()
  .int()
  .refine((n) => Number.isSafeInteger(n) && n <= MAX_AMOUNT_MINOR);
/** UTC ISO timestamps as the app writes them (`toISOString`); also the history paging cursor. */
const iso = z
  .string()
  .max(40)
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/);
const id = z.string().min(1).max(64);
/** Same normalization as names typed in the app (trim + single spaces). */
const categoryName = z
  .string()
  .transform((s) => s.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(1).max(CATEGORY_NAME_MAX_LENGTH));
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const localDate = z.string().refine((s): boolean => isValidLocalDate(s), 'invalid date');

const backupDataSchema = z.object({
  settings: z.object({
    userName: z.string().max(40).nullable(),
    currency: z.enum(['TRY', 'USD', 'EUR', 'GBP']),
    themePreference: z.enum(['system', 'light', 'dark']),
    hapticsEnabled: z.boolean(),
    reducedMotion: z.enum(['system', 'on', 'off']),
    /** Older backups have none and restore as 'system'. */
    language: z.enum(['system', 'tr', 'en']).optional(),
    // Only an onboarded app can export; a null here would reopen onboarding over restored data.
    onboardingCompletedAt: iso,
    // R6. Older backups have no start date: restored as null (day-1 calculations).
    firstPlanStartedOn: localDate.nullable().optional(),
  }),
  categories: z.array(
    z.object({
      id,
      name: categoryName,
      icon: z.string().min(1).max(40),
      color: z.string().min(1).max(40),
      sortOrder: z.number().int(),
      archivedAt: iso.nullable(),
      createdAt: iso,
      updatedAt: iso,
    }),
  ),
  budgetMonths: z.array(
    z.object({
      monthKey,
      limitMinor: minor.refine((n) => n > 0),
      currency: z.enum(['TRY', 'USD', 'EUR', 'GBP']),
      createdAt: iso,
      updatedAt: iso,
    }),
  ),
  categoryBudgets: z.array(
    z.object({
      monthKey,
      categoryId: id,
      limitMinor: minor.refine((n) => n >= 0),
      updatedAt: iso,
    }),
  ),
  expenses: z.array(
    z.object({
      id,
      amountMinor: minor.refine((n) => n > 0),
      categoryId: id,
      spentOn: localDate,
      note: z.string().max(120).nullable(),
      createdAt: iso,
      updatedAt: iso,
      // Always null in files written now (deleted expenses are left out); older files may hold
      // deleted rows, which restore skips. Kept in the format so older app versions can read it.
      deletedAt: iso.nullable(),
    }),
  ),
});

type BackupData = z.infer<typeof backupDataSchema>;

const backupSchema = z.object({
  format: z.enum([BACKUP_FORMAT, LEGACY_BACKUP_FORMAT]),
  schemaVersion: z.number().int().positive(),
  exportedAt: iso,
  appVersion: z.string().max(40),
  data: backupDataSchema,
});

export type Backup = z.infer<typeof backupSchema>;

export type BackupPreview = {
  exportedAt: string;
  categories: number;
  months: number;
  expenses: number;
};

/**
 * Every row of user data as plain JSON (derived search keys are rebuilt on restore). Deleted
 * expenses are left out (C4): the user removed them, so a copy leaving the device must not carry them.
 */
export async function exportBackup(db: SqlExecutor, appVersion: string, now = new Date()): Promise<Backup> {
  const stored = await readSettings(db);
  const onboardingCompletedAt = stored.onboardingCompletedAt;
  // Export is only offered after onboarding; a backup without it could not be restored (schema).
  if (onboardingCompletedAt === null) throw new DataError('invalid-backup', { reason: 'not-onboarded' });
  const settings = { ...stored, onboardingCompletedAt };
  const categories = await db.getAllAsync<{
    id: string;
    name: string;
    icon: string;
    color: string;
    sort_order: number;
    archived_at: string | null;
    created_at: string;
    updated_at: string;
  }>(
    'SELECT id, name, icon, color, sort_order, archived_at, created_at, updated_at FROM categories ORDER BY sort_order, id',
    [],
  );
  const months = await db.getAllAsync<{
    month_key: string;
    limit_minor: number;
    currency: 'TRY' | 'USD' | 'EUR' | 'GBP';
    created_at: string;
    updated_at: string;
  }>(
    'SELECT month_key, limit_minor, currency, created_at, updated_at FROM budget_months ORDER BY month_key',
    [],
  );
  const budgets = await db.getAllAsync<{
    month_key: string;
    category_id: string;
    limit_minor: number;
    updated_at: string;
  }>(
    'SELECT month_key, category_id, limit_minor, updated_at FROM category_budgets ORDER BY month_key, category_id',
    [],
  );
  const expenses = await db.getAllAsync<{
    id: string;
    amount_minor: number;
    category_id: string;
    spent_on: string;
    note: string | null;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
  }>(
    `SELECT id, amount_minor, category_id, spent_on, note, created_at, updated_at, deleted_at FROM expenses
     WHERE deleted_at IS NULL ORDER BY spent_on, created_at, id`,
    [],
  );
  return {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    appVersion,
    data: {
      settings,
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        icon: c.icon,
        color: c.color,
        sortOrder: c.sort_order,
        archivedAt: c.archived_at,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
      })),
      budgetMonths: months.map((m) => ({
        monthKey: m.month_key,
        limitMinor: m.limit_minor,
        currency: m.currency,
        createdAt: m.created_at,
        updatedAt: m.updated_at,
      })),
      categoryBudgets: budgets.map((b) => ({
        monthKey: b.month_key,
        categoryId: b.category_id,
        limitMinor: b.limit_minor,
        updatedAt: b.updated_at,
      })),
      expenses: expenses.map((e) => ({
        id: e.id,
        amountMinor: e.amount_minor,
        categoryId: e.category_id,
        spentOn: e.spent_on,
        note: e.note,
        createdAt: e.created_at,
        updatedAt: e.updated_at,
        deletedAt: e.deleted_at,
      })),
    },
  };
}

/**
 * The backup as the text of the file the user receives. Throws DataError('invalid-backup',
 * reason 'too-large') for a file restore would refuse, instead of writing it.
 */
export function serializeBackup(backup: Backup): string {
  const text = JSON.stringify(backup, null, 2);
  if (utf8ByteLength(text) > MAX_BACKUP_BYTES) throw new DataError('invalid-backup', { reason: 'too-large' });
  return text;
}

/** Cross-row rules a JSON schema cannot express (ids unique, references, V4, active names unique). */
function integrityProblem(data: BackupData, latestDate: string): string | null {
  const categoryIds = new Set<string>();
  const activeNames = new Set<string>();
  for (const c of data.categories) {
    if (categoryIds.has(c.id)) return 'duplicate-category';
    categoryIds.add(c.id);
    if (c.archivedAt === null) {
      const key = categoryNameKey(c.name);
      if (activeNames.has(key)) return 'duplicate-category-name';
      activeNames.add(key);
    }
  }
  const months = new Map<string, number>();
  for (const m of data.budgetMonths) {
    if (months.has(m.monthKey)) return 'duplicate-month';
    // M5: one currency per installation; a foreign-currency plan would be shown in the wrong unit.
    if (m.currency !== data.settings.currency) return 'currency-mismatch';
    months.set(m.monthKey, m.limitMinor);
  }
  const allocated = new Map<string, number>();
  const pairs = new Set<string>();
  for (const b of data.categoryBudgets) {
    if (!months.has(b.monthKey) || !categoryIds.has(b.categoryId)) return 'dangling-budget';
    const pair = `${b.monthKey}|${b.categoryId}`;
    if (pairs.has(pair)) return 'duplicate-budget';
    pairs.add(pair);
    allocated.set(b.monthKey, (allocated.get(b.monthKey) ?? 0) + b.limitMinor);
  }
  for (const [key, sum] of allocated) {
    if (sum > (months.get(key) ?? 0)) return 'allocation-exceeds';
  }
  const expenseIds = new Set<string>();
  for (const e of data.expenses) {
    if (expenseIds.has(e.id)) return 'duplicate-expense';
    expenseIds.add(e.id);
    if (!categoryIds.has(e.categoryId)) return 'dangling-expense';
    // V7: no future expenses (one day of slack for a backup made in a time zone ahead).
    if (e.spentOn > latestDate) return 'future-expense';
  }
  return null;
}

/**
 * Parses and validates a backup file (JSON text). Throws DataError('invalid-backup') with a
 * reason: 'too-large', 'json', 'schema', 'newer' (made by a newer app) or an integrity code.
 */
export function parseBackup(text: string, now = new Date()): Backup {
  if (utf8ByteLength(text) > MAX_BACKUP_BYTES) throw new DataError('invalid-backup', { reason: 'too-large' });
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new DataError('invalid-backup', { reason: 'json' });
  }
  const version = (json as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (typeof version === 'number' && version > SCHEMA_VERSION) {
    throw new DataError('invalid-backup', { reason: 'newer' });
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) throw new DataError('invalid-backup', { reason: 'schema' });
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const problem = integrityProblem(parsed.data.data, toLocalDate(localDayFromDate(tomorrow)));
  if (problem) throw new DataError('invalid-backup', { reason: problem });
  return parsed.data;
}

export function previewBackup(backup: Backup): BackupPreview {
  return {
    exportedAt: backup.exportedAt,
    categories: backup.data.categories.length,
    months: backup.data.budgetMonths.length,
    expenses: backup.data.expenses.filter((e) => e.deletedAt === null).length,
  };
}

/**
 * Replaces ALL user data with the backup in one transaction: on any failure (constraint, I/O)
 * everything rolls back and the current data stays untouched. Restoring the same file twice
 * yields the same state (no duplicates: rows are replaced, not merged).
 */
export async function restoreBackup(db: Db, backup: Backup): Promise<void> {
  const { data } = backup;
  await db.transaction(async (tx) => {
    await tx.runAsync('DELETE FROM expenses', []);
    await tx.runAsync('DELETE FROM category_budgets', []);
    await tx.runAsync('DELETE FROM budget_months', []);
    await tx.runAsync('DELETE FROM categories', []);
    await tx.runAsync('DELETE FROM settings', []);
    for (const c of data.categories) {
      await tx.runAsync(
        `INSERT INTO categories (id, name, name_key, icon, color, sort_order, archived_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          c.id,
          c.name.trim(),
          categoryNameKey(c.name),
          c.icon,
          c.color,
          c.sortOrder,
          c.archivedAt,
          c.createdAt,
          c.updatedAt,
        ],
      );
    }
    for (const m of data.budgetMonths) {
      await tx.runAsync(
        'INSERT INTO budget_months (month_key, limit_minor, currency, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        [m.monthKey, m.limitMinor, m.currency, m.createdAt, m.updatedAt],
      );
    }
    for (const b of data.categoryBudgets) {
      await tx.runAsync(
        'INSERT INTO category_budgets (month_key, category_id, limit_minor, updated_at) VALUES (?, ?, ?, ?)',
        [b.monthKey, b.categoryId, b.limitMinor, b.updatedAt],
      );
    }
    // Deleted expenses in older files are not brought back onto the device (C4).
    for (const e of data.expenses.filter((row) => row.deletedAt === null)) {
      await tx.runAsync(
        `INSERT INTO expenses (id, amount_minor, category_id, spent_on, month_key, note, note_key, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          e.id,
          e.amountMinor,
          e.categoryId,
          e.spentOn,
          e.spentOn.slice(0, 7),
          ...noteColumns(e.note),
          e.createdAt,
          e.updatedAt,
          null,
        ],
      );
    }
    for (const key of Object.keys(settingsSchema.shape) as SettingKey[]) {
      await writeSetting(tx, key, (data.settings[key] ?? null) as never);
    }
  });
}

/**
 * Active (not deleted) expenses as CSV: date, category, amount as a plain decimal, currency,
 * note. Header labels come from the caller (i18n). Formula-like cells are neutralised.
 */
export async function exportExpensesCsv(
  db: SqlExecutor,
  input: {
    header: readonly string[];
    currency: string;
    exponent: number;
    /** Locale conventions for spreadsheets (defaults: ',' and '.'). */
    delimiter?: ',' | ';';
    decimalSeparator?: '.' | ',';
    /** Display name for a stored category name (built-in names in the export language). */
    categoryName?: (stored: string) => string;
  },
): Promise<string> {
  const rows = await db.getAllAsync<{
    spent_on: string;
    name: string;
    amount_minor: number;
    note: string | null;
  }>(
    `SELECT e.spent_on, c.name, e.amount_minor, e.note
     FROM expenses e JOIN categories c ON c.id = e.category_id
     WHERE e.deleted_at IS NULL
     ORDER BY e.spent_on, e.created_at, e.id`,
    [],
  );
  const delimiter = input.delimiter ?? ',';
  const lines = [
    csvRow(input.header, delimiter),
    ...rows.map((r) =>
      csvRow(
        [
          r.spent_on,
          input.categoryName ? input.categoryName(r.name) : r.name,
          minorToDecimalString(r.amount_minor, input.exponent, input.decimalSeparator ?? '.'),
          input.currency,
          r.note ?? '',
        ],
        delimiter,
      ),
    ),
  ];
  return `${lines.join('\r\n')}\r\n`;
}
