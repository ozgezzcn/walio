import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { firstTrackedDay } from '@/domain/calculations/analytics';
import {
  dailyAvailable,
  summarizeMonth,
  type MonthSummary,
  sortByAttention,
} from '@/domain/calculations/budget';
import {
  daysInMonth,
  isValidLocalDate,
  monthPeriod,
  parseMonthKey,
  remainingDaysIncludingToday,
} from '@/domain/calculations/calendar';
import { budgetPace, type BudgetPace } from '@/domain/calculations/pace';
import type { Category, CategoryId, ExpenseRecord, MonthKey } from '@/domain/models/budget';
import { divFloor, toMinor, type Minor } from '@/domain/models/money';
import type { CategoryRowData } from '@/features/dashboard/components/CategoriesCard';
import { visualOf, type CategoryVisual } from '@/features/categories/categoryVisuals';
import { useAppStore } from '@/store/appStore';
import { useCategories } from '@/hooks/useCategories';

export type MonthView = {
  monthKey: MonthKey;
  monthLabel: string;
  period: 'past' | 'current' | 'future';
  hasPlan: boolean;
  summary: MonthSummary;
  expenses: ExpenseRecord[];
  /** Current month: today's allowance; future: planned per day; past: 0 (not shown). */
  dailyMinor: Minor;
  daysLeft: number;
  rows: CategoryRowData[];
  categoryById: Map<CategoryId, Category>;
  copySource: MonthKey | null;
  /** R7 statement about the month (current month only). */
  pace: BudgetPace;
};

export function formatMonthLabel(key: MonthKey, language: string): string {
  const { year, month } = parseMonthKey(key);
  return new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'tr-TR', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, 1));
}

const FALLBACK_VISUAL: CategoryVisual = { icon: 'circle-ellipsis', color: 'slate' };

export function categoryVisualOrFallback(category: Category | undefined): CategoryVisual {
  return category ? visualOf(category) : FALLBACK_VISUAL;
}

/**
 * View model of the selected month. Every number is derived here from plan + expense rows with
 * domain functions (C1); nothing financial is stored in component state.
 */
export function useMonthView(): MonthView | null {
  const month = useAppStore((s) => s.month);
  const categories = useCategories();
  const today = useAppStore((s) => s.today);
  const startedOn = useAppStore((s) => s.settings?.firstPlanStartedOn ?? null);
  const { i18n } = useTranslation();

  return useMemo(() => {
    if (!month) return null;
    const categoryById = new Map(categories.map((c) => [c.id, c]));
    const plan = month.plan ?? { monthKey: month.monthKey, limitMinor: toMinor(0), categoryBudgets: [] };
    const summary = summarizeMonth(plan, month.expenses);
    const period = monthPeriod(month.monthKey, today);
    const { year, month: m } = parseMonthKey(month.monthKey);
    const dailyMinor =
      period === 'current'
        ? dailyAvailable(summary.remainingMinor, today)
        : period === 'future' && month.plan
          ? toMinor(divFloor(month.plan.limitMinor, daysInMonth(year, m)))
          : toMinor(0);
    // DA-5: categories that need attention (over, then warning, then most used) come first.
    const rows = sortByAttention(
      summary.categories.map((c) => {
        const category = categoryById.get(c.categoryId);
        return { summary: c, name: category?.name ?? '—', visual: categoryVisualOrFallback(category) };
      }),
    );
    // R6: the first budget month is tracked from its start day.
    const firstDay = firstTrackedDay(
      month.monthKey,
      startedOn !== null && isValidLocalDate(startedOn) ? startedOn : null,
      month.expenses.map((e) => e.spentOn),
    );
    const pace = month.plan
      ? budgetPace({
          limitMinor: summary.limitMinor,
          spentMinor: summary.spentMinor,
          expenseCount: month.expenses.length,
          key: month.monthKey,
          today,
          firstDay,
        })
      : ({ kind: 'none' } as const);
    return {
      pace,
      monthKey: month.monthKey,
      monthLabel: formatMonthLabel(month.monthKey, i18n.language),
      period,
      hasPlan: month.plan !== null,
      summary,
      expenses: month.expenses,
      dailyMinor,
      daysLeft: period === 'current' ? remainingDaysIncludingToday(today) : 0,
      rows,
      categoryById,
      copySource: month.copySource,
    };
  }, [categories, i18n.language, month, startedOn, today]);
}
