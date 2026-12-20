import type { MonthKey } from '../models/budget';
import { divFloor, toMinor, type Minor } from '../models/money';
import { FORECAST_MIN_ELAPSED_DAYS, trackedElapsedDays } from './analytics';
import { daysInMonth, monthPeriod, parseMonthKey, type LocalDay } from './calendar';

/** Spending more than 10 % above the plan's pace counts as "ahead of plan" (R7). */
export const PACE_AHEAD_PERCENT = 110;
/** "Near the limit" from 80 % used — the same threshold as the warning status (§10). */
const NEAR_LIMIT_PERCENT = 80;

export type BudgetPace =
  /** No statement: not the current month, no expenses, or fewer than 3 tracked days. */
  | { kind: 'none' }
  | { kind: 'on-track'; plannedMinor: Minor }
  | { kind: 'ahead'; plannedMinor: Minor }
  | { kind: 'near-limit' }
  | { kind: 'exact' }
  | { kind: 'over'; overMinor: Minor };

/**
 * R7: one short, never-misleading statement about the month. Over / exact / near
 * the limit are facts and always shown for the current month; "on track" / "ahead" compare
 * spending with the even plan to date — `floor(limit × trackedElapsed / trackedDays)` (R6 start
 * day) — and need the same evidence as the forecast (R2: ≥ 3 tracked days, ≥ 1 expense).
 * Integer comparisons only.
 */
export function budgetPace(input: {
  limitMinor: Minor;
  spentMinor: Minor;
  expenseCount: number;
  key: MonthKey;
  today: LocalDay;
  firstDay?: number;
}): BudgetPace {
  const { limitMinor, spentMinor, expenseCount, key, today, firstDay = 1 } = input;
  if (monthPeriod(key, today) !== 'current' || limitMinor <= 0) return { kind: 'none' };
  if (spentMinor > limitMinor) return { kind: 'over', overMinor: toMinor(spentMinor - limitMinor) };
  if (spentMinor === limitMinor) return { kind: 'exact' };
  if (spentMinor * 100 >= limitMinor * NEAR_LIMIT_PERCENT) return { kind: 'near-limit' };
  const elapsed = trackedElapsedDays(key, today, firstDay);
  if (expenseCount === 0 || elapsed < FORECAST_MIN_ELAPSED_DAYS) return { kind: 'none' };
  const { year, month } = parseMonthKey(key);
  const trackedDays = daysInMonth(year, month) - (firstDay - 1);
  const plannedMinor = toMinor(divFloor(limitMinor * elapsed, trackedDays));
  return spentMinor * trackedDays * 100 > limitMinor * elapsed * PACE_AHEAD_PERCENT
    ? { kind: 'ahead', plannedMinor }
    : { kind: 'on-track', plannedMinor };
}
