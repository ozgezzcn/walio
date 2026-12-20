import { useMemo } from 'react';

import { dailyAvailable, summarizeMonth } from '@/domain/calculations/budget';
import { remainingDaysIncludingToday } from '@/domain/calculations/calendar';

import { usePreviewStore } from './previewStore';

/** View model for the preview dashboard; all numbers derive from plan + expenses. */
export function usePreviewDashboard() {
  const plan = usePreviewStore((s) => s.plan);
  const expenses = usePreviewStore((s) => s.expenses);
  const today = usePreviewStore((s) => s.today);

  return useMemo(() => {
    const summary = summarizeMonth(plan, expenses);
    return {
      summary,
      today,
      daysLeft: remainingDaysIncludingToday(today),
      dailyAvailableMinor: dailyAvailable(summary.remainingMinor, today),
    };
  }, [plan, expenses, today]);
}
