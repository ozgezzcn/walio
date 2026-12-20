import type { LocalDate, MonthKey } from '../models/budget';
import { divFloor, toMinor, type Minor } from '../models/money';

import {
  daysInMonth,
  elapsedDays,
  monthKeyOfLocalDate,
  monthPeriod,
  parseLocalDate,
  parseMonthKey,
  type LocalDay,
} from './calendar';

/** DOMAIN_RULES §6 (R1–R5): averages, forecast, shares. Integer math only. */

export const FORECAST_MIN_ELAPSED_DAYS = 3;

/**
 * R6: first tracked day of month `key`. In the month the first budget was created (onboarding),
 * tracking starts that day — or on an earlier date of that month if the user logged an expense
 * there. Every other month (and every install without a recorded start) starts on day 1.
 */
export function firstTrackedDay(
  key: MonthKey,
  startedOn: LocalDate | null,
  expenseDates: readonly LocalDate[] = [],
): number {
  if (startedOn === null || monthKeyOfLocalDate(startedOn) !== key) return 1;
  let first = parseLocalDate(startedOn).day;
  for (const date of expenseDates) {
    if (monthKeyOfLocalDate(date) === key) first = Math.min(first, parseLocalDate(date).day);
  }
  return first;
}

/** Elapsed days counted from `firstDay` (R6); 0 for a future month or before the start. */
export function trackedElapsedDays(key: MonthKey, today: LocalDay, firstDay = 1): number {
  return Math.max(0, elapsedDays(key, today) - (firstDay - 1));
}

/** AverageDailyExpense = floor(spent / trackedElapsed); null when no tracked day has passed. */
export function averageDaily(spentMinor: Minor, key: MonthKey, today: LocalDay, firstDay = 1): Minor | null {
  const elapsed = trackedElapsedDays(key, today, firstDay);
  if (elapsed === 0) return null;
  return toMinor(divFloor(spentMinor, elapsed));
}

export type Forecast =
  | { kind: 'not-enough-data' }
  | { kind: 'actual'; spentMinor: Minor } // past month: real total, not a guess
  /** remainingMinor is null without a plan: there is no limit to compare the estimate with. */
  | { kind: 'estimate'; spentMinor: Minor; remainingMinor: Minor | null };

/**
 * R2: forecast = floor(spent × trackedDays / trackedElapsed), only for the current month, from the
 * third tracked day and with at least one expense. Past months report their actual total.
 * R6: in the first month tracking starts on `firstDay`, so the days before the first budget are
 * neither counted as spending-free nor projected (`firstDay` = 1 elsewhere: the classic R2).
 */
export function forecastMonth(input: {
  spentMinor: Minor;
  limitMinor: Minor | null;
  expenseCount: number;
  key: MonthKey;
  today: LocalDay;
  /** R6: first tracked day of the month (default 1). */
  firstDay?: number;
}): Forecast {
  const { spentMinor, limitMinor, expenseCount, key, today, firstDay = 1 } = input;
  const period = monthPeriod(key, today);
  if (period === 'past') return { kind: 'actual', spentMinor };
  const elapsed = trackedElapsedDays(key, today, firstDay);
  if (period === 'future' || elapsed < FORECAST_MIN_ELAPSED_DAYS || expenseCount === 0) {
    return { kind: 'not-enough-data' };
  }
  const { year, month } = parseMonthKey(key);
  const trackedDays = daysInMonth(year, month) - (firstDay - 1);
  const product = spentMinor * trackedDays;
  if (!Number.isSafeInteger(product)) throw new RangeError('forecast overflow'); // R3
  const estimate = toMinor(divFloor(product, elapsed));
  return {
    kind: 'estimate',
    spentMinor: estimate,
    remainingMinor: limitMinor === null ? null : toMinor(limitMinor - estimate),
  };
}

/** R4: integer share percent floor(part × 100 / total); 0 when total is 0. */
export function sharePercent(partMinor: number, totalMinor: number): number {
  if (totalMinor <= 0 || partMinor <= 0) return 0;
  return divFloor(partMinor * 100, totalMinor);
}

/** Change of spending as an integer percent; null without previous spending (no "+∞ %"). */
export function changePercent(currentMinor: number, previousMinor: number): number | null {
  if (previousMinor <= 0) return null;
  const diff = currentMinor - previousMinor;
  const magnitude = divFloor(Math.abs(diff) * 100, previousMinor);
  return diff < 0 ? -magnitude : magnitude;
}
