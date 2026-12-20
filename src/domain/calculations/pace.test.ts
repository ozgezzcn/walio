import type { MonthKey } from '../models/budget';
import { toMinor } from '../models/money';
import { budgetPace } from './pace';

const key = '2026-12' as MonthKey;
const day = (d: number) => ({ year: 2026, month: 12, day: d });
const pace = (
  limit: number,
  spent: number,
  today: number,
  extra: { count?: number; firstDay?: number } = {},
) =>
  budgetPace({
    limitMinor: toMinor(limit),
    spentMinor: toMinor(spent),
    expenseCount: extra.count ?? 1,
    key,
    today: day(today),
    firstDay: extra.firstDay,
  });

describe('budgetPace (R7)', () => {
  it('states facts first: over (with the amount), exact, near the limit', () => {
    expect(pace(4_000_000, 4_045_000, 2)).toEqual({ kind: 'over', overMinor: 45_000 });
    expect(pace(4_000_000, 4_000_000, 2)).toEqual({ kind: 'exact' });
    expect(pace(4_000_000, 3_200_000, 2)).toEqual({ kind: 'near-limit' }); // exactly 80 %
    expect(pace(4_000_000, 3_199_999, 2).kind).toBe('none'); // below 80 %, day 2: no claim
  });

  it('needs three tracked days and an expense before comparing with the plan', () => {
    expect(pace(3_100_000, 100_000, 2)).toEqual({ kind: 'none' });
    expect(pace(3_100_000, 0, 10, { count: 0 })).toEqual({ kind: 'none' });
    expect(pace(3_100_000, 100_000, 3).kind).toBe('on-track');
  });

  it('on track vs ahead around the 110 % margin of the even plan to date', () => {
    // 31 days, day 10: planned = 31.000 × 10 / 31 = 10.000.
    expect(pace(3_100_000, 1_000_000, 10)).toEqual({ kind: 'on-track', plannedMinor: 1_000_000 });
    expect(pace(3_100_000, 1_100_000, 10).kind).toBe('on-track'); // exactly +10 %
    expect(pace(3_100_000, 1_100_001, 10)).toEqual({ kind: 'ahead', plannedMinor: 1_000_000 });
  });

  it('R6: the first month is measured from its start day', () => {
    // Started 16 Dec: 16 tracked days; on 20 Dec 5 have passed → planned 40.000 × 5 / 16 = 12.500.
    expect(pace(4_000_000, 1_250_000, 20, { firstDay: 16 })).toEqual({
      kind: 'on-track',
      plannedMinor: 1_250_000,
    });
    expect(pace(4_000_000, 1_400_000, 20, { firstDay: 16 }).kind).toBe('ahead');
    // Classic day-1 reading would wrongly call this "on track" (planned 25.806).
    expect(pace(4_000_000, 1_400_000, 20).kind).toBe('on-track');
  });

  it('says nothing for past or future months or without a limit', () => {
    expect(
      budgetPace({
        limitMinor: toMinor(100),
        spentMinor: toMinor(500),
        expenseCount: 1,
        key: '2026-11' as MonthKey,
        today: day(15),
      }),
    ).toEqual({ kind: 'none' });
    expect(
      budgetPace({
        limitMinor: toMinor(100),
        spentMinor: toMinor(0),
        expenseCount: 0,
        key: '2027-01' as MonthKey,
        today: day(15),
      }),
    ).toEqual({ kind: 'none' });
    expect(pace(0, 500, 15)).toEqual({ kind: 'none' });
  });

  it('stays exact at the maximum amount (no float)', () => {
    const max = 99_999_999_999;
    expect(pace(max, max - 1, 31).kind).toBe('near-limit');
    expect(pace(max, divFloorish(max, 2), 31).kind).toBe('on-track');
  });
});

function divFloorish(a: number, b: number) {
  return Math.floor(a / b);
}
