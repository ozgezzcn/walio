import type { LocalDate, MonthKey } from '../models/budget';
import { DomainError } from '../models/money';

/** Calendar fields of a local date. Month is 1–12. */
export type LocalDay = { year: number; month: number; day: number };

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export function daysInMonth(year: number, month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new DomainError(`Invalid month ${month}`);
  }
  if (month === 2 && isLeapYear(year)) return 29;
  return DAYS[month - 1] as number;
}

/** Reads local calendar components (T1) — never via UTC ISO strings. */
export function localDayFromDate(date: Date): LocalDay {
  return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

/** Milliseconds until the next local midnight (+1 s), for rolling "today" over while open (T4). */
export function msUntilNextLocalMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  return Math.max(1_000, next.getTime() - now.getTime());
}

export function toLocalDate(d: LocalDay): LocalDate {
  return `${d.year}-${pad2(d.month)}-${pad2(d.day)}` as LocalDate;
}

export function toMonthKey(d: Pick<LocalDay, 'year' | 'month'>): MonthKey {
  return `${d.year}-${pad2(d.month)}` as MonthKey;
}

/** Month key of a stored local date (`YYYY-MM-DD` → `YYYY-MM`, T2). */
export function monthKeyOfLocalDate(date: LocalDate): MonthKey {
  return date.slice(0, 7) as MonthKey;
}

/** Days left in the month counting today (DOMAIN_RULES §6). Always >= 1. */
export function remainingDaysIncludingToday(today: LocalDay): number {
  const dim = daysInMonth(today.year, today.month);
  if (!Number.isInteger(today.day) || today.day < 1 || today.day > dim) {
    throw new DomainError(
      `Invalid day ${String(today.day)} for ${String(today.year)}-${String(today.month)}`,
    );
  }
  return dim - today.day + 1;
}

/** Parses `YYYY-MM` (validated). */
export function parseMonthKey(key: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);
  if (!match || month < 1 || month > 12) throw new DomainError(`Invalid month key ${key}`);
  return { year, month };
}

/** Parses `YYYY-MM-DD` (validated, leap-year aware). */
export function parseLocalDate(date: string): LocalDay {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);
  const day = Number(match?.[3]);
  if (!match || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new DomainError(`Invalid local date ${date}`);
  }
  return { year, month, day };
}

export function isValidLocalDate(date: string): date is LocalDate {
  try {
    parseLocalDate(date);
    return true;
  } catch {
    return false;
  }
}

/** Month key `n` months away (negative = earlier). Dec + 1 → Jan of the next year. */
export function addMonths(key: MonthKey, n: number): MonthKey {
  const { year, month } = parseMonthKey(key);
  const index = year * 12 + (month - 1) + n;
  return toMonthKey({ year: Math.floor(index / 12), month: (index % 12) + 1 });
}

/** -1 / 0 / 1 ordering of two month keys (string order equals time order for `YYYY-MM`). */
export function compareMonthKeys(a: MonthKey, b: MonthKey): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Calendar days of a month as local dates (`YYYY-MM-01` … last day). */
export function daysOfMonth(key: MonthKey): LocalDate[] {
  const { year, month } = parseMonthKey(key);
  return Array.from({ length: daysInMonth(year, month) }, (_, i) => toLocalDate({ year, month, day: i + 1 }));
}

/** Relative position of a month to the month containing `today`. */
export function monthPeriod(key: MonthKey, today: LocalDay): 'past' | 'current' | 'future' {
  const order = compareMonthKeys(key, toMonthKey(today));
  return order < 0 ? 'past' : order > 0 ? 'future' : 'current';
}

/** ElapsedDays (DOMAIN_RULES §6): current → today.day, past → all days, future → 0. */
export function elapsedDays(key: MonthKey, today: LocalDay): number {
  const period = monthPeriod(key, today);
  if (period === 'future') return 0;
  if (period === 'current') return today.day;
  const { year, month } = parseMonthKey(key);
  return daysInMonth(year, month);
}
