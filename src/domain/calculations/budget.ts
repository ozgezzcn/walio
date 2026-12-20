import type { BudgetStatus, CategoryId, Expense, MonthlyPlan } from '../models/budget';
import { divFloor, subtractMinor, sumMinor, toMinor, type Minor } from '../models/money';
import { monthKeyOfLocalDate, remainingDaysIncludingToday, type LocalDay } from './calendar';
import { usedPermille } from './percent';

/** Formulas: DOMAIN_RULES §5–§6 and §10. Remaining values are always derived. */

export type CategorySummary = {
  categoryId: CategoryId;
  limitMinor: Minor;
  spentMinor: Minor;
  remainingMinor: Minor;
  status: BudgetStatus;
};

export type MonthSummary = {
  limitMinor: Minor;
  spentMinor: Minor;
  remainingMinor: Minor;
  unallocatedMinor: Minor;
  /** Integer percent for display, floor(spent * 100 / limit) (P6). */
  usedPercent: number;
  /** Per-mille used (P6): one source for the percent label and the ring progress. */
  usedPermille: number;
  status: BudgetStatus;
  categories: readonly CategorySummary[];
};

/** §10 thresholds using integer comparison. */
export function budgetStatus(limitMinor: Minor, spentMinor: Minor): BudgetStatus {
  if (limitMinor === 0) return spentMinor > 0 ? 'unbudgeted' : 'healthy';
  if (spentMinor > limitMinor) return 'over';
  if (spentMinor * 100 >= limitMinor * 80) return 'warning';
  return 'healthy';
}

export function usedPercent(limitMinor: Minor, spentMinor: Minor): number {
  if (limitMinor === 0 || spentMinor <= 0) return 0;
  return divFloor(spentMinor * 100, limitMinor);
}

export function spentByCategory(expenses: readonly Expense[]): Map<CategoryId, Minor> {
  const totals = new Map<CategoryId, Minor>();
  for (const e of expenses) {
    totals.set(e.categoryId, toMinor((totals.get(e.categoryId) ?? 0) + e.amountMinor));
  }
  return totals;
}

/**
 * Summarises one month. `expenses` must already be filtered to the month and exclude
 * soft-deleted rows. Categories spent without a budget row are reported with limit 0.
 */
export function summarizeMonth(plan: MonthlyPlan, expenses: readonly Expense[]): MonthSummary {
  // E(m): only expenses dated in the plan's month count, whatever the caller passes in.
  const monthExpenses = expenses.filter((e) => monthKeyOfLocalDate(e.spentOn) === plan.monthKey);
  const spentMap = spentByCategory(monthExpenses);
  const categories: CategorySummary[] = plan.categoryBudgets.map((b) => {
    const spent = spentMap.get(b.categoryId) ?? toMinor(0);
    spentMap.delete(b.categoryId);
    return {
      categoryId: b.categoryId,
      limitMinor: b.limitMinor,
      spentMinor: spent,
      remainingMinor: subtractMinor(b.limitMinor, spent),
      status: budgetStatus(b.limitMinor, spent),
    };
  });
  for (const [categoryId, spent] of spentMap) {
    categories.push({
      categoryId,
      limitMinor: toMinor(0),
      spentMinor: spent,
      remainingMinor: subtractMinor(toMinor(0), spent),
      status: budgetStatus(toMinor(0), spent),
    });
  }

  const spentMinor = sumMinor(monthExpenses.map((e) => e.amountMinor));
  const allocated = sumMinor(plan.categoryBudgets.map((b) => b.limitMinor));
  return {
    limitMinor: plan.limitMinor,
    spentMinor,
    remainingMinor: subtractMinor(plan.limitMinor, spentMinor),
    unallocatedMinor: subtractMinor(plan.limitMinor, allocated),
    usedPercent: usedPercent(plan.limitMinor, spentMinor),
    usedPermille: usedPermille(plan.limitMinor, spentMinor),
    status: budgetStatus(plan.limitMinor, spentMinor),
    categories,
  };
}

/** DailyAvailable for the current month: floor(max(0, remaining) / remainingDaysInclToday). */
export function dailyAvailable(remainingMinor: Minor, today: LocalDay): Minor {
  const positive = remainingMinor > 0 ? remainingMinor : 0;
  return toMinor(divFloor(positive, remainingDaysIncludingToday(today)));
}

export type ExpensePreview = {
  monthRemainingBefore: Minor;
  monthRemainingAfter: Minor;
  categoryRemainingBefore: Minor;
  categoryRemainingAfter: Minor;
  categoryStatusAfter: BudgetStatus;
  monthStatusAfter: BudgetStatus;
};

/** Pre-save preview (EX-7): the after-state if `amountMinor` were added to `categoryId`. */
export function previewExpense(
  summary: MonthSummary,
  categoryId: CategoryId,
  amountMinor: Minor,
): ExpensePreview {
  const category = summary.categories.find((c) => c.categoryId === categoryId);
  const categoryLimit = category?.limitMinor ?? toMinor(0);
  const categorySpent = category?.spentMinor ?? toMinor(0);
  const categoryRemainingBefore = subtractMinor(categoryLimit, categorySpent);
  const newCategorySpent = toMinor(categorySpent + amountMinor);
  const newMonthSpent = toMinor(summary.spentMinor + amountMinor);
  return {
    monthRemainingBefore: summary.remainingMinor,
    monthRemainingAfter: subtractMinor(summary.remainingMinor, amountMinor),
    categoryRemainingBefore,
    categoryRemainingAfter: subtractMinor(categoryRemainingBefore, amountMinor),
    categoryStatusAfter: budgetStatus(categoryLimit, newCategorySpent),
    monthStatusAfter: budgetStatus(summary.limitMinor, newMonthSpent),
  };
}

/**
 * What the month summary should communicate (DOMAIN_RULES §10, P6):
 * empty — nothing spent; healthy / warning (≥ 80 %); exact — spent equals the limit;
 * over — spent above the limit; extreme — spent at least twice the limit.
 */
export type MonthState = 'empty' | 'healthy' | 'warning' | 'exact' | 'over' | 'extreme';

export function monthState(summary: Pick<MonthSummary, 'limitMinor' | 'spentMinor'>): MonthState {
  const { limitMinor, spentMinor } = summary;
  if (spentMinor <= 0) return 'empty';
  if (limitMinor <= 0) return 'extreme';
  if (spentMinor === limitMinor) return 'exact';
  if (spentMinor >= limitMinor * 2) return 'extreme';
  if (spentMinor > limitMinor) return 'over';
  return budgetStatus(limitMinor, spentMinor) === 'warning' ? 'warning' : 'healthy';
}

const ATTENTION_RANK: Record<BudgetStatus, number> = { over: 0, unbudgeted: 0, warning: 1, healthy: 2 };

/**
 * DA-5 (PRODUCT_REQUIREMENTS) dashboard: categories that need attention first (over or
 * unbudgeted spending, then warning), then by share used (highest first), then by spending.
 * Stable: equal rows keep the plan order. Uses integer per-mille only.
 */
export function sortByAttention<T extends { summary: CategorySummary }>(rows: readonly T[]): T[] {
  const used = (s: CategorySummary) => (s.limitMinor > 0 ? usedPermille(s.limitMinor, s.spentMinor) : 0);
  return rows
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        ATTENTION_RANK[a.row.summary.status] - ATTENTION_RANK[b.row.summary.status] ||
        used(b.row.summary) - used(a.row.summary) ||
        b.row.summary.spentMinor - a.row.summary.spentMinor ||
        a.index - b.index,
    )
    .map((entry) => entry.row);
}

export type CategoryImpact = {
  categoryId: CategoryId;
  limitMinor: Minor;
  remainingBeforeMinor: Minor;
  remainingAfterMinor: Minor;
  statusAfter: BudgetStatus;
};

export type ExpenseChangePreview = {
  monthRemainingBeforeMinor: Minor;
  monthRemainingAfterMinor: Minor;
  monthStatusAfter: BudgetStatus;
  /** Signed change of the month's spending (+ more spent, − less spent). */
  monthSpentDeltaMinor: number;
  /** Categories whose remaining changes: the expense's (new) category first, then the one it left. */
  categories: CategoryImpact[];
};

/**
 * Pre-save preview of adding (`original` null) or editing an expense (EX-7, C4): the month is
 * summarized as it is now and as it will be after the write, with the SAME `summarizeMonth` the
 * dashboard uses — so the preview can never differ from the saved result. Editing replaces the
 * old expense (its amount is not subtracted twice); a category change restores the old
 * category; a date moved into or out of the plan's month changes that month accordingly.
 * Returns null when neither the old nor the new expense belongs to the plan's month.
 */
export function previewExpenseChange(
  plan: MonthlyPlan,
  expenses: readonly Expense[],
  original: Expense | null,
  next: Omit<Expense, 'id'>,
): ExpenseChangePreview | null {
  const inMonth = (e: Pick<Expense, 'spentOn'>) => monthKeyOfLocalDate(e.spentOn) === plan.monthKey;
  if (!inMonth(next) && !(original && inMonth(original))) return null;
  const others = original ? expenses.filter((e) => e.id !== original.id) : expenses;
  // The stored list may not hold the original yet (e.g. edited from another month's history).
  const current =
    original && inMonth(original) && others.length === expenses.length ? [...expenses, original] : expenses;
  const before = summarizeMonth(plan, current);
  const after = summarizeMonth(plan, [
    ...others,
    { ...next, id: original?.id ?? ('preview' as Expense['id']) },
  ]);

  const touched: CategoryId[] = [];
  if (inMonth(next)) touched.push(next.categoryId);
  // The category the expense leaves (other category, or the same one when the date leaves the month).
  if (original && inMonth(original) && !touched.includes(original.categoryId))
    touched.push(original.categoryId);
  const zero = toMinor(0);
  const categories = touched.map((categoryId): CategoryImpact => {
    const b = before.categories.find((c) => c.categoryId === categoryId);
    const a = after.categories.find((c) => c.categoryId === categoryId);
    const limitMinor = a?.limitMinor ?? b?.limitMinor ?? zero;
    return {
      categoryId,
      limitMinor,
      remainingBeforeMinor: b?.remainingMinor ?? limitMinor,
      remainingAfterMinor: a?.remainingMinor ?? limitMinor,
      statusAfter: a?.status ?? budgetStatus(limitMinor, zero),
    };
  });
  return {
    monthRemainingBeforeMinor: before.remainingMinor,
    monthRemainingAfterMinor: after.remainingMinor,
    monthStatusAfter: after.status,
    monthSpentDeltaMinor: after.spentMinor - before.spentMinor,
    categories,
  };
}
