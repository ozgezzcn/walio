import type { Minor } from './money';

export type CategoryId = string & { readonly __brand: 'CategoryId' };
export type ExpenseId = string & { readonly __brand: 'ExpenseId' };

/** Local calendar date `YYYY-MM-DD` (DOMAIN_RULES T2). */
export type LocalDate = string & { readonly __brand: 'LocalDate' };
/** Local calendar month `YYYY-MM`. */
export type MonthKey = string & { readonly __brand: 'MonthKey' };

export type CategoryBudget = {
  categoryId: CategoryId;
  limitMinor: Minor;
};

export type MonthlyPlan = {
  monthKey: MonthKey;
  limitMinor: Minor;
  categoryBudgets: readonly CategoryBudget[];
};

export type Expense = {
  id: ExpenseId;
  amountMinor: Minor;
  categoryId: CategoryId;
  spentOn: LocalDate;
};

/** DOMAIN_RULES §10 */
export type BudgetStatus = 'healthy' | 'warning' | 'over' | 'unbudgeted';

/** A spending category (global; per-month limits live in plans). */
export type Category = {
  id: CategoryId;
  name: string;
  /** Icon key from the curated set (unknown keys fall back in the UI). */
  icon: string;
  /** Category palette key, never a raw color. */
  color: string;
  sortOrder: number;
  /** UTC ISO; null = active. Archived categories keep their history (C5). */
  archivedAt: string | null;
};

/** Stored expense with its optional note and audit timestamps (T2: UTC ISO). */
export type ExpenseRecord = Expense & {
  note: string | null;
  createdAt: string;
  updatedAt: string;
};
