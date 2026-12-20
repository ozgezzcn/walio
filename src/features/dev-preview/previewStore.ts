import { create } from 'zustand';

import { localDayFromDate, toLocalDate, toMonthKey, type LocalDay } from '@/domain/calculations/calendar';
import type { CategoryId, Expense, ExpenseId, MonthlyPlan } from '@/domain/models/budget';
import type { Minor } from '@/domain/models/money';

import { createPreviewPlan, createScenario, createSeedExpenses, type PreviewScenario } from './mockData';

export type SaveExpenseInput = {
  /** Idempotency key generated once per entry session and reused on retry (C2). */
  operationId: string;
  amountMinor: Minor;
  categoryId: CategoryId;
  /** Wall-clock time of the save; "today" is resolved here, never cached (T4). Injectable for tests. */
  now?: Date;
};

export type SaveExpenseResult = 'saved' | 'duplicate' | 'invalid';

type PreviewState = {
  today: LocalDay;
  plan: MonthlyPlan;
  /** Source of truth for spending. Totals are derived (C1) — nothing else is stored. */
  expenses: readonly Expense[];
  saveExpense: (input: SaveExpenseInput) => SaveExpenseResult;
  reset: (now?: Date) => void;
  /** Visual QA: replaces plan + expenses with a demo state. */
  loadScenario: (scenario: PreviewScenario, now?: Date) => void;
  scenario: PreviewScenario;
};

function initialState(today: LocalDay) {
  return {
    today,
    plan: createPreviewPlan(today),
    expenses: createSeedExpenses(today),
    scenario: 'normal' as PreviewScenario,
  };
}

/** In-memory store for the development preview only (real persistence: Phase 4). */
export const usePreviewStore = create<PreviewState>()((set, get) => ({
  ...initialState(localDayFromDate(new Date())),
  saveExpense: ({ operationId, amountMinor, categoryId, now = new Date() }) => {
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return 'invalid'; // V1
    const today = localDayFromDate(now);
    // Month rolled over since the preview was built: start the new month's preview plan.
    if (toMonthKey(today) !== get().plan.monthKey) set(initialState(today));
    const { expenses, plan } = get();
    if (!plan.categoryBudgets.some((b) => b.categoryId === categoryId)) return 'invalid'; // V6
    // Same operation id = same expense: a retry or double tap never adds a second row.
    if (expenses.some((e) => e.id === operationId)) return 'duplicate';
    const expense: Expense = {
      id: operationId as ExpenseId,
      amountMinor,
      categoryId,
      spentOn: toLocalDate(today),
    };
    set({ today, expenses: [...expenses, expense] });
    return 'saved';
  },
  reset: (now = new Date()) => set(initialState(localDayFromDate(now))),
  loadScenario: (scenario, now = new Date()) => {
    const today = localDayFromDate(now);
    set({ today, scenario, ...createScenario(scenario, today) });
  },
}));
