import type { CategoryId, Expense, ExpenseId, LocalDate, MonthKey, MonthlyPlan } from '../models/budget';
import { toMinor } from '../models/money';
import { previewExpenseChange, summarizeMonth } from './budget';

const market = 'market' as CategoryId;
const transport = 'transport' as CategoryId;
const fun = 'fun' as CategoryId;
const plan: MonthlyPlan = {
  monthKey: '2026-12' as MonthKey,
  limitMinor: toMinor(4_000_000),
  categoryBudgets: [
    { categoryId: market, limitMinor: toMinor(800_000) },
    { categoryId: transport, limitMinor: toMinor(300_000) },
    { categoryId: fun, limitMinor: toMinor(0) },
  ],
};
const day = (d: string) => d as LocalDate;
const expense = (amount: number, categoryId: CategoryId, spentOn = '2026-12-15'): Expense => ({
  id: 'e1' as ExpenseId,
  amountMinor: toMinor(amount),
  categoryId,
  spentOn: day(spentOn),
});
const remaining = (expenses: Expense[], id: CategoryId) =>
  summarizeMonth(plan, expenses).categories.find((c) => c.categoryId === id)?.remainingMinor;

describe('previewExpenseChange (EX-7, C4) — the 40.000 / Market 8.000 / Ulaşım 3.000 scenario', () => {
  it('1. add 750 to Market: month 39.250, Market 7.250', () => {
    const p = previewExpenseChange(plan, [], null, {
      amountMinor: toMinor(75_000),
      categoryId: market,
      spentOn: day('2026-12-15'),
    });
    expect(p).toMatchObject({
      monthRemainingBeforeMinor: 4_000_000,
      monthRemainingAfterMinor: 3_925_000,
      monthSpentDeltaMinor: 75_000,
      categories: [{ categoryId: market, remainingBeforeMinor: 800_000, remainingAfterMinor: 725_000 }],
    });
  });

  it('2. edit 750 → 1.000: the old amount is replaced, not subtracted twice (7.250 → 7.000)', () => {
    const stored = [expense(75_000, market)];
    const next = { amountMinor: toMinor(100_000), categoryId: market, spentOn: day('2026-12-15') };
    const p = previewExpenseChange(plan, stored, stored[0] ?? null, next);
    expect(p).toMatchObject({
      monthRemainingBeforeMinor: 3_925_000,
      monthRemainingAfterMinor: 3_900_000,
      monthSpentDeltaMinor: 25_000,
      categories: [{ categoryId: market, remainingBeforeMinor: 725_000, remainingAfterMinor: 700_000 }],
    });
    // Preview equals the summary after the write.
    expect(remaining([{ ...expense(100_000, market) }], market)).toBe(700_000);
  });

  it('3. same amount, Market → Ulaşım: month unchanged, Market restored, Ulaşım charged', () => {
    const stored = [expense(100_000, market)];
    const p = previewExpenseChange(plan, stored, stored[0] ?? null, {
      amountMinor: toMinor(100_000),
      categoryId: transport,
      spentOn: day('2026-12-15'),
    });
    expect(p).toMatchObject({
      monthRemainingBeforeMinor: 3_900_000,
      monthRemainingAfterMinor: 3_900_000,
      monthSpentDeltaMinor: 0,
      categories: [
        { categoryId: transport, remainingBeforeMinor: 300_000, remainingAfterMinor: 200_000 },
        { categoryId: market, remainingBeforeMinor: 700_000, remainingAfterMinor: 800_000 },
      ],
    });
  });

  it('moving the date out of the month gives the money back to this month', () => {
    const stored = [expense(100_000, transport)];
    const p = previewExpenseChange(plan, stored, stored[0] ?? null, {
      amountMinor: toMinor(100_000),
      categoryId: transport,
      spentOn: day('2026-11-30'),
    });
    expect(p).toMatchObject({
      monthRemainingAfterMinor: 4_000_000,
      monthSpentDeltaMinor: -100_000,
      categories: [{ categoryId: transport, remainingBeforeMinor: 200_000, remainingAfterMinor: 300_000 }],
    });
  });

  it('moving an expense of another month into this month charges this month in full', () => {
    const other = expense(50_000, market, '2026-11-20');
    const p = previewExpenseChange(plan, [], other, {
      amountMinor: toMinor(50_000),
      categoryId: market,
      spentOn: day('2026-12-01'),
    });
    expect(p?.monthSpentDeltaMinor).toBe(50_000);
    expect(p?.categories).toEqual([
      expect.objectContaining({
        categoryId: market,
        remainingBeforeMinor: 800_000,
        remainingAfterMinor: 750_000,
      }),
    ]);
  });

  it('nothing in this month → null', () => {
    expect(
      previewExpenseChange(plan, [], null, {
        amountMinor: toMinor(1),
        categoryId: market,
        spentOn: day('2027-01-01'),
      }),
    ).toBeNull();
  });

  it('kuruş amounts and crossing a limit (never blocked, status says over)', () => {
    const p = previewExpenseChange(plan, [expense(299_999, transport)], null, {
      amountMinor: toMinor(2),
      categoryId: transport,
      spentOn: day('2026-12-15'),
    });
    expect(p?.categories[0]).toMatchObject({
      remainingBeforeMinor: 1,
      remainingAfterMinor: -1,
      statusAfter: 'over',
    });
  });

  it('zero-limit category → unbudgeted', () => {
    const p = previewExpenseChange(plan, [], null, {
      amountMinor: toMinor(1_050),
      categoryId: fun,
      spentOn: day('2026-12-15'),
    });
    expect(p?.categories[0]).toMatchObject({
      limitMinor: 0,
      remainingAfterMinor: -1_050,
      statusAfter: 'unbudgeted',
    });
  });

  it('edited expense missing from the stored list is still counted once', () => {
    const original = expense(75_000, market);
    const p = previewExpenseChange(plan, [], original, {
      amountMinor: toMinor(100_000),
      categoryId: market,
      spentOn: day('2026-12-15'),
    });
    expect(p?.monthSpentDeltaMinor).toBe(25_000);
  });
});
