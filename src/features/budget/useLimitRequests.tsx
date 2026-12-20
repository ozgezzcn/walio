import { useTranslation } from 'react-i18next';

import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { suggestionStepMinor } from '@/domain/calculations/allocation';
import { validatePlan } from '@/domain/calculations/validation';
import { toMinor } from '@/domain/models/money';
import type { Category } from '@/domain/models/budget';
import type { AmountRequest } from '@/features/app-shell/ShellContext';
import { useMonthView } from '@/features/app-shell/useMonthView';
import { visualOf } from '@/features/categories/categoryVisuals';
import { useAppStore } from '@/store/appStore';
import { useTheme } from '@/theme/providers/ThemeProvider';

import { ImpactPanel } from './components/ImpactPanel';

/**
 * Builds the amount-sheet requests for the monthly limit and one category limit (V3–V5). Only
 * the edited value is written: other categories are never changed on the user's behalf, and a
 * monthly limit below the allocated total is refused with the reason instead (invariant 4).
 * Expenses are never touched; spending above a limit is valid data (§10).
 */
export function useLimitRequests(format: MoneyFormat) {
  const { t } = useTranslation();
  const theme = useTheme();
  const view = useMonthView();
  const setMonthlyLimit = useAppStore((s) => s.setMonthlyLimit);
  const setCategoryLimit = useAppStore((s) => s.setCategoryLimit);
  const money = (minor: number) => formatMoney(minor, format);

  if (!view?.hasPlan || view.period === 'past') return null;
  const { summary } = view;
  const allocatedMinor = summary.limitMinor - summary.unallocatedMinor;

  const monthly = (): AmountRequest => ({
    title: t('budgetEdit.editLimit'),
    subtitle: view.monthLabel,
    initialMinor: summary.limitMinor,
    validate: (amount) =>
      amount < allocatedMinor ? t('budgetEdit.limitTooLow', { amount: money(allocatedMinor) }) : null,
    impact: (amount) => {
      const next = amount ?? summary.limitMinor;
      return (
        <ImpactPanel
          testID="limit-impact"
          lines={[
            {
              label: t('budget.unallocated'),
              before: money(summary.unallocatedMinor),
              after: money(next - allocatedMinor),
              negative: next < allocatedMinor,
              testID: 'impact-unallocated',
            },
            {
              label: t('expense.previewMonth'),
              before: money(summary.remainingMinor),
              after: money(next - summary.spentMinor),
              negative: next < summary.spentMinor,
              testID: 'impact-month',
            },
          ]}
        />
      );
    },
    onSubmit: setMonthlyLimit,
  });

  const category = (target: Category): AmountRequest => {
    const row = summary.categories.find((c) => c.categoryId === target.id);
    const current = row?.limitMinor ?? 0;
    const spent = row?.spentMinor ?? 0;
    const others = summary.categories.filter((c) => c.categoryId !== target.id).map((c) => c.limitMinor);
    const available = current + Math.max(0, summary.unallocatedMinor);
    return {
      title: t('budgetEdit.categoryLimit', { name: target.name }),
      subtitle: view.monthLabel,
      initialMinor: current,
      allowZero: true,
      validate: (amount) => {
        const error = validatePlan(summary.limitMinor, [...others, toMinor(amount)]);
        return error?.code === 'allocation-exceeds'
          ? t('onboarding.overAllocated', { amount: money(error.exceedingMinor) })
          : null;
      },
      slider: {
        maxMinor: available,
        scaleMinor: summary.limitMinor,
        stepMinor: suggestionStepMinor(summary.limitMinor, format.exponent),
        color: theme.categoryColors[visualOf(target).color].fg,
        accessibilityLabel: t('budgetEdit.categoryLimit', { name: target.name }),
      },
      impact: (amount) => {
        const next = amount ?? current;
        const unallocatedAfter = summary.unallocatedMinor + current - next;
        return (
          <ImpactPanel
            testID="limit-impact"
            lines={[
              {
                label: t('expense.previewCategory', { name: target.name }),
                before: money(current - spent),
                after: money(next - spent),
                negative: next < spent,
                testID: 'impact-category',
              },
              {
                label: t('budget.unallocated'),
                before: money(summary.unallocatedMinor),
                after: money(unallocatedAfter),
                negative: unallocatedAfter < 0,
                testID: 'impact-unallocated',
              },
            ]}
          />
        );
      },
      onSubmit: (amount) => setCategoryLimit(target.id, toMinor(amount)),
    };
  };

  return { monthly, category };
}
