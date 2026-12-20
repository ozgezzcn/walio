import type { CategoryId, Expense, ExpenseId, LocalDate, MonthlyPlan, MonthKey } from '../models/budget';
import { toMinor } from '../models/money';
import { budgetStatus, dailyAvailable, previewExpense, sortByAttention, summarizeMonth } from './budget';
import { daysInMonth, remainingDaysIncludingToday } from './calendar';

const market = 'market' as CategoryId;
const food = 'food' as CategoryId;
const m = toMinor;

const plan: MonthlyPlan = {
  monthKey: '2026-12' as MonthKey,
  limitMinor: m(4_000_000), // 40.000 TL
  categoryBudgets: [
    { categoryId: market, limitMinor: m(800_000) }, // 8.000 TL
    { categoryId: food, limitMinor: m(600_000) }, // 6.000 TL
  ],
};

let seq = 0;
const expense = (categoryId: CategoryId, amount: number): Expense => ({
  id: `e${(seq += 1)}` as ExpenseId,
  categoryId,
  amountMinor: m(amount),
  spentOn: '2026-12-10' as LocalDate,
});

describe('summarizeMonth (DOMAIN_RULES §5)', () => {
  it('reproduces the spec example: 40.000 / 8.000 / 750 → 39.250 / 7.250', () => {
    const s = summarizeMonth(plan, [expense(market, 75_000)]);
    expect(s.remainingMinor).toBe(3_925_000);
    expect(s.categories.find((c) => c.categoryId === market)?.remainingMinor).toBe(725_000);
  });

  it('handles zero spending', () => {
    const s = summarizeMonth(plan, []);
    expect(s.spentMinor).toBe(0);
    expect(s.remainingMinor).toBe(4_000_000);
    expect(s.usedPercent).toBe(0);
    expect(s.categories.every((c) => c.status === 'healthy' && c.remainingMinor === c.limitMinor)).toBe(true);
  });

  it('keeps remaining negative when overspent and marks it over', () => {
    const s = summarizeMonth(plan, [expense(market, 800_001)]);
    const c = s.categories.find((x) => x.categoryId === market);
    expect(c?.remainingMinor).toBe(-1);
    expect(c?.status).toBe('over');
    expect(s.remainingMinor).toBe(4_000_000 - 800_001);

    const overMonth = summarizeMonth(plan, [expense(food, 4_100_000)]);
    expect(overMonth.remainingMinor).toBe(-100_000);
    expect(overMonth.status).toBe('over');
  });

  it('computes unallocated budget and keeps invariants', () => {
    const expenses = [expense(market, 12_345), expense(food, 67_890), expense(market, 1)];
    const s = summarizeMonth(plan, expenses);
    expect(s.unallocatedMinor).toBe(2_600_000);
    expect(s.remainingMinor + s.spentMinor).toBe(s.limitMinor);
    expect(s.categories.reduce((sum, c) => sum + c.spentMinor, 0)).toBe(s.spentMinor);
  });

  it('reports spending in a category without a budget row as unbudgeted', () => {
    const other = 'other' as CategoryId;
    const s = summarizeMonth(plan, [expense(other, 5_000)]);
    const c = s.categories.find((x) => x.categoryId === other);
    expect(c).toMatchObject({
      limitMinor: 0,
      spentMinor: 5_000,
      remainingMinor: -5_000,
      status: 'unbudgeted',
    });
  });
});

describe('budgetStatus thresholds (DOMAIN_RULES §10)', () => {
  it.each([
    [79, 'healthy'],
    [80, 'warning'],
    [100, 'warning'],
    [101, 'over'],
  ])('%p%% used → %p', (percent, status) => {
    expect(budgetStatus(m(10_000), m(percent * 100))).toBe(status);
  });
});

describe('dailyAvailable (DOMAIN_RULES §6)', () => {
  it('floors remaining over remaining days including today', () => {
    // 19.240 TL on Dec 15 → 17 days left → 1.131,76 TL (floor)
    expect(dailyAvailable(m(1_924_000), { year: 2026, month: 12, day: 15 })).toBe(113_176);
  });

  it('is zero when the month is overspent', () => {
    expect(dailyAvailable(m(-5_000), { year: 2026, month: 12, day: 15 })).toBe(0);
  });

  it('leap February: on the 28th of 2028 two days are left (28 and 29)', () => {
    expect(dailyAvailable(m(500_001), { year: 2028, month: 2, day: 28 })).toBe(250_000);
    expect(dailyAvailable(m(500_001), { year: 2027, month: 2, day: 28 })).toBe(500_001);
  });

  it('equals the remaining amount on the last day of the month', () => {
    expect(dailyAvailable(m(12_345), { year: 2026, month: 12, day: 31 })).toBe(12_345);
  });
});

describe('calendar boundaries (DOMAIN_RULES T5)', () => {
  it.each([
    [2026, 2, 28],
    [2027, 2, 28],
    [2028, 2, 29],
    [2100, 2, 28],
    [2000, 2, 29],
    [2026, 4, 30],
    [2026, 12, 31],
  ])('%p-%p has %p days', (y, mo, d) => {
    expect(daysInMonth(y, mo)).toBe(d);
  });

  it('counts today in the remaining days', () => {
    expect(remainingDaysIncludingToday({ year: 2028, month: 2, day: 29 })).toBe(1);
    expect(remainingDaysIncludingToday({ year: 2026, month: 1, day: 1 })).toBe(31);
  });
});

describe('previewExpense (EX-7)', () => {
  it('shows month and category after-state without mutating the summary', () => {
    const s = summarizeMonth(plan, [expense(market, 325_000)]);
    const p = previewExpense(s, market, m(75_000));
    expect(p).toMatchObject({
      monthRemainingBefore: 3_675_000,
      monthRemainingAfter: 3_600_000,
      categoryRemainingBefore: 475_000,
      categoryRemainingAfter: 400_000,
      categoryStatusAfter: 'healthy',
    });
    expect(s.remainingMinor).toBe(3_675_000);
  });

  it('flags a category that would go over its limit', () => {
    const s = summarizeMonth(plan, [expense(food, 590_000)]);
    const p = previewExpense(s, food, m(20_000));
    expect(p.categoryRemainingAfter).toBe(-10_000);
    expect(p.categoryStatusAfter).toBe('over');
  });
});

describe('month membership E(m) (§5, §11 #4)', () => {
  const exp = (id: string, amount: number, spentOn: string): Expense => ({
    id: id as ExpenseId,
    amountMinor: m(amount),
    categoryId: market,
    spentOn: spentOn as LocalDate,
  });

  it('counts 31 Dec in December and ignores 1 Jan', () => {
    const s = summarizeMonth(plan, [exp('a', 75_000, '2026-12-31'), exp('b', 50_000, '2027-01-01')]);
    expect(s.spentMinor).toBe(75_000); // only 750,00
  });

  it('ignores the last day of the previous month', () => {
    const s = summarizeMonth(plan, [exp('a', 75_000, '2026-11-30')]);
    expect(s.spentMinor).toBe(0);
    expect(s.remainingMinor).toBe(4_000_000); // 40.000,00
  });
});

describe('remainingDaysIncludingToday input guard', () => {
  it.each([0, 32, 1.5])('rejects day %p', (day) => {
    expect(() => remainingDaysIncludingToday({ year: 2026, month: 12, day })).toThrow();
  });

  it('accepts 29 Feb in a leap year and rejects it otherwise', () => {
    expect(remainingDaysIncludingToday({ year: 2028, month: 2, day: 29 })).toBe(1);
    expect(() => remainingDaysIncludingToday({ year: 2027, month: 2, day: 29 })).toThrow();
  });
});

describe('sortByAttention (DA-5)', () => {
  const row = (id: string, limit: number, spent: number) => {
    const limitMinor = toMinor(limit);
    const spentMinor = toMinor(spent);
    return {
      id,
      summary: {
        categoryId: id as CategoryId,
        limitMinor,
        spentMinor,
        remainingMinor: toMinor(limit - spent),
        status: budgetStatus(limitMinor, spentMinor),
      },
    };
  };

  it('orders over → warning → healthy, then by share used, stable for ties', () => {
    const rows = [
      row('healthy-low', 100_000, 10_000), // 10 %
      row('warning', 100_000, 85_000), // 85 %
      row('healthy-high', 100_000, 50_000), // 50 %
      row('over', 100_000, 100_001), // 1 kuruş over
      row('unused-a', 100_000, 0),
      row('unbudgeted', 0, 5_000),
      row('unused-b', 100_000, 0),
    ];
    expect(sortByAttention(rows).map((r) => r.id)).toEqual([
      'over',
      'unbudgeted',
      'warning',
      'healthy-high',
      'healthy-low',
      'unused-a',
      'unused-b',
    ]);
  });
});
