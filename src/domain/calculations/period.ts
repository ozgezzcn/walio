import type { CategoryId, Expense, LocalDate } from '../models/budget';
import { divFloor, toMinor, type Minor } from '../models/money';

import { changePercent } from './analytics';
import {
  addMonths,
  daysInMonth,
  monthKeyOfLocalDate,
  parseLocalDate,
  parseMonthKey,
  toLocalDate,
  toMonthKey,
  type LocalDay,
} from './calendar';
import { usedPermille } from './percent';

/**
 * Period analytics (DOMAIN_RULES R8). Pure, integer money, local calendar dates compared
 * as `YYYY-MM-DD` strings (no time zones). A period has a calendar span (what the chart shows),
 * an observed part (tracked days up to today: totals and averages) and, when it is fair, a
 * previous window of the same shape for comparison.
 */

export type AnalysisPeriod = 'thisMonth' | 'lastMonth' | 'last3Months';
export const ANALYSIS_PERIODS: readonly AnalysisPeriod[] = ['thisMonth', 'lastMonth', 'last3Months'];

/** Inclusive local dates. */
export type DateWindow = { from: LocalDate; to: LocalDate };

export type PeriodWindows = {
  period: AnalysisPeriod;
  span: DateWindow;
  /** Tracked days up to today; null when none has passed (e.g. tracking starts later). */
  observed: DateWindow | null;
  /** Same days N months earlier; null when that window was not fully tracked (R6). */
  previous: DateWindow | null;
  bucket: 'day' | 'week';
  today: LocalDate;
};

type DatedAmount = Pick<Expense, 'amountMinor' | 'spentOn'>;
type CategorizedAmount = Pick<Expense, 'amountMinor' | 'spentOn' | 'categoryId'>;

const SHIFT: Record<AnalysisPeriod, number> = { thisMonth: 1, lastMonth: 1, last3Months: 3 };
const DAYS_PER_WEEK = 7;
const MS_PER_DAY = 86_400_000;

const minDate = (a: LocalDate, b: LocalDate) => (a < b ? a : b);
const maxDate = (a: LocalDate, b: LocalDate) => (a > b ? a : b);

function firstOf(key: string): LocalDate {
  const { year, month } = parseMonthKey(key);
  return toLocalDate({ year, month, day: 1 });
}

function lastOf(key: string): LocalDate {
  const { year, month } = parseMonthKey(key);
  return toLocalDate({ year, month, day: daysInMonth(year, month) });
}

function isLastOfMonth(date: LocalDate): boolean {
  const d = parseLocalDate(date);
  return d.day === daysInMonth(d.year, d.month);
}

/** Same day number `months` earlier, clamped to that month's length; a month end stays a month end. */
export function shiftDate(date: LocalDate, months: number): LocalDate {
  const d = parseLocalDate(date);
  const key = addMonths(toMonthKey(d), -months);
  const { year, month } = parseMonthKey(key);
  const length = daysInMonth(year, month);
  const day = isLastOfMonth(date) ? length : Math.min(d.day, length);
  return toLocalDate({ year, month, day });
}

/** Days between two local dates (inclusive count), via UTC day numbers (no DST effects). */
export function dayCount(window: DateWindow): number {
  const n = (date: LocalDate) => {
    const d = parseLocalDate(date);
    return Date.UTC(d.year, d.month - 1, d.day) / MS_PER_DAY;
  };
  return n(window.to) - n(window.from) + 1;
}

function addDays(date: LocalDate, days: number): LocalDate {
  const d = parseLocalDate(date);
  const utc = new Date(Date.UTC(d.year, d.month - 1, d.day + days));
  return toLocalDate({ year: utc.getUTCFullYear(), month: utc.getUTCMonth() + 1, day: utc.getUTCDate() });
}

/**
 * R6 tracking start: the day the first budget started, or an earlier expense date of that same
 * month (same rule as `firstTrackedDay`). Null = installs without a recorded start: everything
 * is tracked.
 */
export function trackingStart(
  startedOn: LocalDate | null,
  startMonthDates: readonly LocalDate[],
): LocalDate | null {
  if (startedOn === null) return null;
  const key = monthKeyOfLocalDate(startedOn);
  return startMonthDates.reduce(
    (first, date) => (monthKeyOfLocalDate(date) === key && date < first ? date : first),
    startedOn,
  );
}

export function periodWindows(
  period: AnalysisPeriod,
  today: LocalDay,
  tracking: LocalDate | null,
): PeriodWindows {
  const current = toMonthKey(today);
  const todayDate = toLocalDate(today);
  const span: DateWindow =
    period === 'thisMonth'
      ? { from: firstOf(current), to: lastOf(current) }
      : period === 'lastMonth'
        ? { from: firstOf(addMonths(current, -1)), to: lastOf(addMonths(current, -1)) }
        : { from: firstOf(addMonths(current, -2)), to: todayDate };
  const from = tracking === null ? span.from : maxDate(span.from, tracking);
  const to = minDate(span.to, todayDate);
  const observed = from <= to ? { from, to } : null;
  const shifted = observed
    ? { from: shiftDate(observed.from, SHIFT[period]), to: shiftDate(observed.to, SHIFT[period]) }
    : null;
  // Comparing with days before tracking began would read untracked days as "spent nothing".
  const previous = shifted && (tracking === null || shifted.from >= tracking) ? shifted : null;
  return {
    period,
    span,
    observed,
    previous,
    bucket: period === 'last3Months' ? 'week' : 'day',
    today: todayDate,
  };
}

export type BucketState = 'observed' | 'untracked' | 'future';
export type Bucket = { from: LocalDate; to: LocalDate; totalMinor: Minor; state: BucketState };

function inWindow(date: LocalDate, w: DateWindow): boolean {
  return date >= w.from && date <= w.to;
}

function sumIn(expenses: readonly DatedAmount[], w: DateWindow): { totalMinor: Minor; count: number } {
  let total = 0;
  let count = 0;
  for (const e of expenses) {
    if (inWindow(e.spentOn, w)) {
      total += e.amountMinor;
      count += 1;
    }
  }
  return { totalMinor: toMinor(total), count };
}

/**
 * Chart buckets over the span: one per day, or Monday-first weeks clipped to the span. Days after
 * today are `future` (no bar, not a zero), days before tracking `untracked`.
 */
export function periodBuckets(expenses: readonly DatedAmount[], w: PeriodWindows): Bucket[] {
  const buckets: Bucket[] = [];
  let from = w.span.from;
  while (from <= w.span.to) {
    let to = from;
    if (w.bucket === 'week') {
      const d = parseLocalDate(from);
      const weekday = (new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay() + 6) % DAYS_PER_WEEK;
      to = minDate(addDays(from, DAYS_PER_WEEK - 1 - weekday), w.span.to);
    }
    const state: BucketState =
      from > w.today ? 'future' : w.observed === null || to < w.observed.from ? 'untracked' : 'observed';
    buckets.push({ from, to, totalMinor: sumIn(expenses, { from, to }).totalMinor, state });
    from = addDays(to, 1);
  }
  return buckets;
}

/** Fewest bar slots a chart shows, so one or two tracked days don't become giant bars. */
export const MIN_CHART_SLOTS = 7;

/**
 * Bucket index range a chart shows by default (inclusive): from the first observed bucket to the
 * last one, widened forward to at least `minSlots` (those extra slots stay future/empty, never
 * zero spending). Untracked leading and future trailing buckets otherwise waste the width.
 * Null when nothing is observed.
 */
export function chartRange(
  buckets: readonly Bucket[],
  minSlots: number = MIN_CHART_SLOTS,
): { start: number; end: number } | null {
  const start = buckets.findIndex((b) => b.state === 'observed');
  if (start < 0) return null;
  let last = start;
  buckets.forEach((b, i) => {
    if (b.state === 'observed') last = i;
  });
  const end = Math.min(buckets.length - 1, Math.max(last, start + minSlots - 1));
  // Near the end of the span, widen backwards instead (untracked slots stay empty).
  return { start: Math.max(0, Math.min(start, end - minSlots + 1)), end };
}

export type PeriodSummary = {
  totalMinor: Minor;
  count: number;
  /** floor(total / observed days); null without an observed day. */
  averageMinor: Minor | null;
  observedDays: number;
  previousTotalMinor: Minor | null;
  /** Integer percent vs the previous window; null when not comparable or the previous is 0. */
  changePercent: number | null;
};

export function periodSummary(expenses: readonly DatedAmount[], w: PeriodWindows): PeriodSummary {
  const { totalMinor, count } = sumIn(expenses, w.span);
  const observedDays = w.observed ? dayCount(w.observed) : 0;
  const previousTotalMinor = w.previous ? sumIn(expenses, w.previous).totalMinor : null;
  return {
    totalMinor,
    count,
    averageMinor: observedDays > 0 ? toMinor(divFloor(totalMinor, observedDays)) : null,
    observedDays,
    previousTotalMinor,
    changePercent: previousTotalMinor === null ? null : changePercent(totalMinor, previousTotalMinor),
  };
}

export type CategoryShare = {
  categoryId: CategoryId;
  totalMinor: Minor;
  count: number;
  /** floor(total × 1000 / period total) — display per-mille (P6). */
  sharePermille: number;
};

/** Real spending per category in the span, largest first (ties by id, stable). Archived included. */
export function categoryBreakdown(expenses: readonly CategorizedAmount[], w: DateWindow): CategoryShare[] {
  const map = new Map<CategoryId, { total: number; count: number }>();
  let grand = 0;
  for (const e of expenses) {
    if (!inWindow(e.spentOn, w)) continue;
    const row = map.get(e.categoryId) ?? { total: 0, count: 0 };
    row.total += e.amountMinor;
    row.count += 1;
    map.set(e.categoryId, row);
    grand += e.amountMinor;
  }
  return [...map]
    .map(([categoryId, r]) => ({
      categoryId,
      totalMinor: toMinor(r.total),
      count: r.count,
      sharePermille: grand > 0 ? divFloor(r.total * 1000, grand) : 0,
    }))
    .sort((a, b) => b.totalMinor - a.totalMinor || (a.categoryId < b.categoryId ? -1 : 1));
}

export type Insight =
  | { kind: 'limit'; categoryId: CategoryId; usedPermille: number; over: boolean }
  | { kind: 'categoryChange'; categoryId: CategoryId; changePercent: number }
  | { kind: 'peak'; from: LocalDate; to: LocalDate; totalMinor: Minor };

/** A category is worth a limit insight from 80 % of its limit. */
export const LIMIT_INSIGHT_PERMILLE = 800;
export const MAX_INSIGHTS = 3;

/**
 * Up to three statements that are each a direct calculation over the same data as the screen:
 * the category nearest to (or over) its limit, the biggest category change vs the comparable
 * window, and the highest day/week. Nothing is shown that the numbers cannot prove.
 */
export function periodInsights(input: {
  expenses: readonly CategorizedAmount[];
  windows: PeriodWindows;
  buckets: readonly Bucket[];
  /** Category limits of the running month (thisMonth only); empty otherwise. */
  limits: readonly { categoryId: CategoryId; limitMinor: Minor }[];
}): Insight[] {
  const { expenses, windows, buckets, limits } = input;
  const insights: Insight[] = [];
  const current = categoryBreakdown(expenses, windows.span);
  const spentOf = new Map(current.map((c) => [c.categoryId, c.totalMinor]));

  const nearest = limits
    .filter((l) => l.limitMinor > 0)
    .map((l) => ({ ...l, used: usedPermille(l.limitMinor, spentOf.get(l.categoryId) ?? toMinor(0)) }))
    .filter((l) => l.used >= LIMIT_INSIGHT_PERMILLE)
    .sort((a, b) => b.used - a.used || (a.categoryId < b.categoryId ? -1 : 1))[0];
  if (nearest) {
    insights.push({
      kind: 'limit',
      categoryId: nearest.categoryId,
      usedPermille: nearest.used,
      over: (spentOf.get(nearest.categoryId) ?? 0) > nearest.limitMinor,
    });
  }

  if (windows.previous) {
    const before = new Map(
      categoryBreakdown(expenses, windows.previous).map((c) => [c.categoryId, c.totalMinor]),
    );
    const changed = current
      .filter((c) => (before.get(c.categoryId) ?? 0) > 0)
      .map((c) => {
        const prev = before.get(c.categoryId) ?? toMinor(0);
        return {
          categoryId: c.categoryId,
          diff: Math.abs(c.totalMinor - prev),
          change: changePercent(c.totalMinor, prev),
        };
      })
      .filter((c) => c.change !== null && c.change !== 0)
      .sort((a, b) => b.diff - a.diff || (a.categoryId < b.categoryId ? -1 : 1))[0];
    if (changed && changed.change !== null) {
      insights.push({
        kind: 'categoryChange',
        categoryId: changed.categoryId,
        changePercent: changed.change,
      });
    }
  }

  const observed = buckets.filter((b) => b.state === 'observed' && b.totalMinor > 0);
  // A "highest day" needs at least two days with spending to be a statement at all.
  if (observed.length >= 2) {
    const peak = observed.reduce((best, b) => (b.totalMinor > best.totalMinor ? b : best));
    insights.push({ kind: 'peak', from: peak.from, to: peak.to, totalMinor: peak.totalMinor });
  }
  return insights.slice(0, MAX_INSIGHTS);
}
