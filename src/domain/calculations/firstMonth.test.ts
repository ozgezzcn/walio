import type { LocalDate, MonthKey } from '../models/budget';
import { toMinor } from '../models/money';

import { averageDaily, firstTrackedDay, forecastMonth, trackedElapsedDays } from './analytics';
import { dailyAvailable } from './budget';
import { localDayFromDate, remainingDaysIncludingToday, toMonthKey } from './calendar';
import { dayStrip, isWholeAmount, QUICK_PICKS, wholeUnits } from './onboardingPlan';

/** DOMAIN_RULES §6 R6 — first budget covers today and the rest of the month (no proration). */
const d = (s: string) => s as LocalDate;
const day = (year: number, month: number, dayOfMonth: number) => ({ year, month, day: dayOfMonth });
const m = toMinor;

describe('first month: whole amount over the remaining days incl. today', () => {
  it('16 Dec, 40.000 TL → 16 days, 2.500 TL a day, budget stays 40.000 TL', () => {
    const today = day(2026, 12, 16);
    expect(remainingDaysIncludingToday(today)).toBe(16);
    expect(dailyAvailable(m(4_000_000), today)).toBe(250_000);
  });

  it.each([
    ['31-day month, last day', day(2026, 12, 31), 1, 4_000_000],
    ['30-day month, first day', day(2026, 4, 1), 30, 133_333],
    ['February 2026 (28 days), day 28', day(2026, 2, 28), 1, 4_000_000],
    ['February 2028 (leap, 29 days), day 28', day(2028, 2, 28), 2, 2_000_000],
    ['February 2028 (leap), day 29', day(2028, 2, 29), 1, 4_000_000],
  ])('%s', (_label, today, days, daily) => {
    expect(remainingDaysIncludingToday(today)).toBe(days);
    expect(dailyAvailable(m(4_000_000), today)).toBe(daily);
  });

  it('local midnight decides the day (23:59 is still the 31st; 00:00 is the 1st of January)', () => {
    const before = localDayFromDate(new Date(2026, 11, 31, 23, 59));
    const after = localDayFromDate(new Date(2027, 0, 1, 0, 0));
    expect(before).toEqual(day(2026, 12, 31));
    expect(remainingDaysIncludingToday(before)).toBe(1);
    expect(toMonthKey(after)).toBe('2027-01');
    expect(remainingDaysIncludingToday(after)).toBe(31);
  });
});

describe('dayStrip', () => {
  it.each([
    [day(2026, 12, 16), 31, 15],
    [day(2026, 2, 1), 28, 0],
    [day(2028, 2, 29), 29, 28],
    [day(2026, 4, 30), 30, 29],
  ])('%o → %i marks, %i past', (today, total, past) => {
    const strip = dayStrip(today);
    expect(strip).toHaveLength(total);
    expect(strip.filter((k) => k === 'past')).toHaveLength(past);
    expect(strip.filter((k) => k === 'today')).toHaveLength(1);
    expect(strip[today.day - 1]).toBe('today');
  });
});

describe('quick picks and whole units', () => {
  it('every currency has four increasing round shortcuts', () => {
    for (const picks of Object.values(QUICK_PICKS)) {
      expect(picks).toHaveLength(4);
      expect([...picks].sort((a, b) => a - b)).toEqual(picks);
      expect(picks.every((p) => isWholeAmount(p, 2))).toBe(true);
    }
    expect(wholeUnits(1_000_000, 2)).toBe(10_000);
    expect(isWholeAmount(4_000_050, 2)).toBe(false);
  });
});

describe('R6 tracked days', () => {
  const dec = '2026-12' as MonthKey;

  it('first tracked day: start date in that month, or an earlier expense of that month', () => {
    expect(firstTrackedDay(dec, null)).toBe(1);
    expect(firstTrackedDay(dec, d('2026-12-16'))).toBe(16);
    expect(firstTrackedDay(dec, d('2026-12-16'), [d('2026-12-20'), d('2026-12-10')])).toBe(10);
    expect(firstTrackedDay(dec, d('2026-12-16'), [d('2026-11-30')])).toBe(16);
    expect(firstTrackedDay('2027-01' as MonthKey, d('2026-12-16'))).toBe(1);
  });

  it('elapsed days count from the first tracked day', () => {
    expect(trackedElapsedDays(dec, day(2026, 12, 16), 16)).toBe(1);
    expect(trackedElapsedDays(dec, day(2026, 12, 31), 16)).toBe(16);
    expect(trackedElapsedDays(dec, day(2027, 1, 5), 16)).toBe(16); // past month: tracked days only
    expect(trackedElapsedDays('2027-02' as MonthKey, day(2027, 1, 5), 1)).toBe(0);
  });

  it('average daily spending uses tracked days only', () => {
    // Started 16 Dec, 1.800 TL spent by 18 Dec → 3 tracked days → 600 TL a day (not 1.800/18).
    expect(averageDaily(m(180_000), dec, day(2026, 12, 18), 16)).toBe(60_000);
    expect(averageDaily(m(180_000), dec, day(2026, 12, 18))).toBe(10_000);
  });

  it('forecast projects over the tracked part of the month only', () => {
    const base = { spentMinor: m(180_000), limitMinor: m(4_000_000), expenseCount: 2, key: dec };
    // Day 2 of tracking: not enough data yet.
    expect(forecastMonth({ ...base, today: day(2026, 12, 17), firstDay: 16 }).kind).toBe('not-enough-data');
    // Day 3 of 16 tracked days: 1.800 × 16 / 3 = 9.600 TL.
    expect(forecastMonth({ ...base, today: day(2026, 12, 18), firstDay: 16 })).toEqual({
      kind: 'estimate',
      spentMinor: 960_000,
      remainingMinor: 3_040_000,
    });
    // Without R6 (day 1 start) the classic R2 value is unchanged: 1.800 × 31 / 18.
    expect(forecastMonth({ ...base, today: day(2026, 12, 18) })).toMatchObject({ spentMinor: 310_000 });
    // Last day: tracked elapsed = tracked days → the forecast is the actual total.
    expect(forecastMonth({ ...base, today: day(2026, 12, 31), firstDay: 16 })).toMatchObject({
      spentMinor: 180_000,
    });
  });

  it('a start on the last day of the month: one tracked day, forecast stays hidden', () => {
    const base = { spentMinor: m(50_000), limitMinor: m(100_000), expenseCount: 1, key: dec };
    expect(forecastMonth({ ...base, today: day(2026, 12, 31), firstDay: 31 }).kind).toBe('not-enough-data');
    expect(averageDaily(m(50_000), dec, day(2026, 12, 31), 31)).toBe(50_000);
  });
});
