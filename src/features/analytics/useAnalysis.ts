import { useEffect, useMemo, useState } from 'react';

import { forecastMonth, type Forecast } from '@/domain/calculations/analytics';
import {
  isValidLocalDate,
  parseLocalDate,
  toLocalDate,
  toMonthKey,
  type LocalDay,
} from '@/domain/calculations/calendar';
import {
  categoryBreakdown,
  periodBuckets,
  periodInsights,
  periodSummary,
  periodWindows,
  trackingStart,
  type AnalysisPeriod,
  type Bucket,
  type CategoryShare,
  type Insight,
  type PeriodSummary,
  type PeriodWindows,
} from '@/domain/calculations/period';
import type { ExpenseRecord, LocalDate } from '@/domain/models/budget';
import { getPlan, type StoredPlan } from '@/data/repositories/budgetRepository';
import { listExpensesBetween } from '@/data/repositories/expenseRepository';
import { useAppStore } from '@/store/appStore';

export type AnalysisData = {
  windows: PeriodWindows;
  summary: PeriodSummary;
  buckets: Bucket[];
  breakdown: CategoryShare[];
  insights: Insight[];
  /** Running month only (R2/R6); null for closed periods. */
  forecast: Forecast | null;
  /** The running month's plan (forecast vs limit); null without one. */
  plan: StoredPlan | null;
};

type Loaded = {
  key: string;
  period: AnalysisPeriod;
  today: LocalDay;
  expenses: ExpenseRecord[];
  plan: StoredPlan | null;
  tracking: LocalDate | null;
};

/**
 * Analytics for a period. Reads the period and its comparison window straight from
 * SQLite (feature hook → repository, like History) and re-reads after every write (`revision`),
 * so adding, editing or deleting an expense updates every chart and number together. All math is
 * in `domain/calculations/period.ts`.
 */
/** `active`: the tab is visible. A hidden tab does not query; it catches up when shown. */
export function useAnalysis(period: AnalysisPeriod, active = true) {
  const db = useAppStore((s) => s.db);
  const revision = useAppStore((s) => s.revision);
  const today = useAppStore((s) => s.today);
  const startedOn = useAppStore((s) => s.settings?.firstPlanStartedOn ?? null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const key = `${period}|${toLocalDate(today)}|${startedOn ?? ''}|${revision}`;

  useEffect(() => {
    if (!db || !active) return;
    let cancelled = false;
    const run = async () => {
      const start = startedOn !== null && isValidLocalDate(startedOn) ? startedOn : null;
      // R6: an earlier expense in the start month moves the tracking start back (firstTrackedDay).
      const startMonth = start
        ? await listExpensesBetween(db, `${start.slice(0, 7)}-01` as LocalDate, start)
        : [];
      const tracking = trackingStart(
        start,
        startMonth.map((e) => e.spentOn),
      );
      const w = periodWindows(period, today, tracking);
      const from = w.previous && w.previous.from < w.span.from ? w.previous.from : w.span.from;
      const [expenses, plan] = await Promise.all([
        listExpensesBetween(db, from, w.span.to),
        getPlan(db, toMonthKey(today)),
      ]);
      return { key, period, today, expenses, plan, tracking };
    };
    run().then(
      (next) => {
        if (cancelled) return;
        setFailed(false);
        setLoaded(next);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
    // `key` covers period, today, start date and every write.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, key, active]);

  const data = useMemo<AnalysisData | null>(() => {
    if (!loaded) return null;
    // Computed for the period and day the rows were read for, never mixed with a newer selection.
    const { period: p, today: day } = loaded;
    const windows = periodWindows(p, day, loaded.tracking);
    const buckets = periodBuckets(loaded.expenses, windows);
    const summary = periodSummary(loaded.expenses, windows);
    const thisMonth = p === 'thisMonth';
    const firstDay =
      loaded.tracking !== null && loaded.tracking.slice(0, 7) === toMonthKey(day)
        ? parseLocalDate(loaded.tracking).day
        : 1;
    return {
      windows,
      summary,
      buckets,
      breakdown: categoryBreakdown(loaded.expenses, windows.span),
      insights: periodInsights({
        expenses: loaded.expenses,
        windows,
        buckets,
        limits: thisMonth ? (loaded.plan?.categoryBudgets ?? []) : [],
      }),
      forecast: thisMonth
        ? forecastMonth({
            spentMinor: summary.totalMinor,
            limitMinor: loaded.plan ? loaded.plan.limitMinor : null,
            expenseCount: summary.count,
            key: toMonthKey(day),
            today: day,
            firstDay,
          })
        : null,
      plan: loaded.plan,
    };
  }, [loaded]);

  // While a new period loads, the previous one stays visible (no flash of an empty screen).
  return { data, loading: loaded?.key !== key, failed };
}
