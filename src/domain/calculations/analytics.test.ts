import type { MonthKey } from '../models/budget';
import { toMinor } from '../models/money';

import { averageDaily, changePercent, forecastMonth, sharePercent } from './analytics';
import {
  addMonths,
  compareMonthKeys,
  daysOfMonth,
  elapsedDays,
  monthPeriod,
  parseLocalDate,
} from './calendar';

const dec = '2026-12' as MonthKey;
const today = { year: 2026, month: 12, day: 15 };
const m = toMinor;

describe('calendar month helpers', () => {
  it.each([
    ['2026-12', 1, '2027-01'],
    ['2027-01', -1, '2026-12'],
    ['2026-01', -13, '2024-12'],
    ['2028-02', 0, '2028-02'],
  ] as const)('%s + %i → %s', (from, n, expected) => {
    expect(addMonths(from as MonthKey, n)).toBe(expected);
  });

  it('orders months and classifies them relative to today', () => {
    expect(compareMonthKeys('2026-11' as MonthKey, dec)).toBe(-1);
    expect(monthPeriod('2026-11' as MonthKey, today)).toBe('past');
    expect(monthPeriod(dec, today)).toBe('current');
    expect(monthPeriod('2027-01' as MonthKey, today)).toBe('future');
  });

  it('knows leap-year February', () => {
    expect(daysOfMonth('2028-02' as MonthKey)).toHaveLength(29);
    expect(daysOfMonth('2027-02' as MonthKey)).toHaveLength(28);
    expect(() => parseLocalDate('2027-02-29')).toThrow();
    expect(parseLocalDate('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 });
  });

  it('elapsed days: current = today, past = all days, future = 0', () => {
    expect(elapsedDays(dec, today)).toBe(15);
    expect(elapsedDays('2026-11' as MonthKey, today)).toBe(30);
    expect(elapsedDays('2027-01' as MonthKey, today)).toBe(0);
  });
});

describe('forecast (R2)', () => {
  const base = { spentMinor: m(1_500_000), limitMinor: m(4_000_000), expenseCount: 2, key: dec };

  it('leap day 29 Feb 2028: the estimate equals the actual (29 of 29 days)', () => {
    const f = forecastMonth({
      spentMinor: m(290_000),
      limitMinor: m(500_000),
      expenseCount: 3,
      key: '2028-02' as MonthKey,
      today: { year: 2028, month: 2, day: 29 },
    });
    expect(f).toEqual({ kind: 'estimate', spentMinor: 290_000, remainingMinor: 210_000 });
  });

  it('is hidden on day 1–2 and with no expenses', () => {
    expect(forecastMonth({ ...base, today: { ...today, day: 2 } }).kind).toBe('not-enough-data');
    expect(forecastMonth({ ...base, expenseCount: 0, today }).kind).toBe('not-enough-data');
  });

  it('multiplies before dividing on day 3+', () => {
    // 15.000 TL in 3 days of a 31-day month → floor(1_500_000 × 31 / 3) = 15_500_000
    expect(forecastMonth({ ...base, today: { ...today, day: 3 } })).toEqual({
      kind: 'estimate',
      spentMinor: 15_500_000,
      remainingMinor: -11_500_000,
    });
  });

  it('has no remaining without a plan (never a fake overspend)', () => {
    const result = forecastMonth({ ...base, limitMinor: null, today: { ...today, day: 3 } });
    expect(result).toEqual({ kind: 'estimate', spentMinor: 15_500_000, remainingMinor: null });
  });

  it('past months show the actual total', () => {
    expect(forecastMonth({ ...base, key: '2026-11' as MonthKey, today })).toEqual({
      kind: 'actual',
      spentMinor: 1_500_000,
    });
  });
});

describe('averages, shares, totals', () => {
  it('average daily floors and is null for future months', () => {
    expect(averageDaily(m(100), dec, { ...today, day: 3 })).toBe(33);
    expect(averageDaily(m(100), '2027-01' as MonthKey, today)).toBeNull();
  });

  it('share percent floors and never divides by zero', () => {
    expect(sharePercent(1, 3)).toBe(33);
    expect(sharePercent(5, 0)).toBe(0);
  });

  it('change percent needs previous spending', () => {
    expect(changePercent(150, 100)).toBe(50);
    expect(changePercent(50, 100)).toBe(-50);
    expect(changePercent(50, 0)).toBeNull();
  });
});
