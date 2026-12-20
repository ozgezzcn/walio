import { monthState, summarizeMonth } from '@/domain/calculations/budget';
import { toMinor } from '@/domain/models/money';

import { PREVIEW_CATEGORY_IDS } from './mockData';
import { usePreviewStore } from './previewStore';

const summary = () => {
  const { plan, expenses } = usePreviewStore.getState();
  return summarizeMonth(plan, expenses);
};
const market = () => summary().categories.find((c) => c.categoryId === PREVIEW_CATEGORY_IDS.market);

beforeEach(() => usePreviewStore.getState().reset());

describe('development preview data', () => {
  it('starts with consistent totals: 40.000 limit, 20.760 spent, 19.240 remaining', () => {
    const s = summary();
    expect(s.limitMinor).toBe(4_000_000);
    expect(s.spentMinor).toBe(2_076_000);
    expect(s.remainingMinor).toBe(1_924_000);
    expect(s.unallocatedMinor).toBe(400_000);
    expect(market()).toMatchObject({ limitMinor: 800_000, spentMinor: 325_000, remainingMinor: 475_000 });
    expect(s.categories.reduce((sum, c) => sum + c.spentMinor, 0)).toBe(s.spentMinor);
  });

  it('updates monthly and category remaining together when a 750 TL market expense is saved', () => {
    const result = usePreviewStore.getState().saveExpense({
      operationId: 'op-1',
      amountMinor: toMinor(75_000),
      categoryId: PREVIEW_CATEGORY_IDS.market,
    });
    expect(result).toBe('saved');
    expect(summary().remainingMinor).toBe(1_849_000); // 18.490 TL
    expect(market()?.remainingMinor).toBe(400_000); // 4.000 TL
  });

  it('never saves the same operation twice (double submit / retry)', () => {
    const input = {
      operationId: 'op-dup',
      amountMinor: toMinor(75_000),
      categoryId: PREVIEW_CATEGORY_IDS.market,
    };
    expect(usePreviewStore.getState().saveExpense(input)).toBe('saved');
    expect(usePreviewStore.getState().saveExpense(input)).toBe('duplicate');
    expect(usePreviewStore.getState().expenses.filter((e) => e.id === 'op-dup')).toHaveLength(1);
    expect(summary().spentMinor).toBe(2_151_000);
  });

  it('rejects zero, negative and unknown-category expenses', () => {
    const save = usePreviewStore.getState().saveExpense;
    expect(save({ operationId: 'a', amountMinor: toMinor(0), categoryId: PREVIEW_CATEGORY_IDS.market })).toBe(
      'invalid',
    );
    expect(
      save({ operationId: 'b', amountMinor: toMinor(-100), categoryId: PREVIEW_CATEGORY_IDS.market }),
    ).toBe('invalid');
    expect(
      save({
        operationId: 'c',
        amountMinor: toMinor(100),
        categoryId: 'nope' as typeof PREVIEW_CATEGORY_IDS.market,
      }),
    ).toBe('invalid');
    expect(summary().spentMinor).toBe(2_076_000);
  });

  it('allows overspending and shows a negative remaining amount', () => {
    usePreviewStore.getState().saveExpense({
      operationId: 'big',
      amountMinor: toMinor(2_000_000),
      categoryId: PREVIEW_CATEGORY_IDS.market,
    });
    expect(market()?.remainingMinor).toBe(-1_525_000);
    expect(market()?.status).toBe('over');
    expect(summary().remainingMinor).toBe(-76_000);
  });

  it('reset restores the seed data', () => {
    usePreviewStore.getState().saveExpense({
      operationId: 'x',
      amountMinor: toMinor(75_000),
      categoryId: PREVIEW_CATEGORY_IDS.market,
    });
    usePreviewStore.getState().reset();
    expect(summary().remainingMinor).toBe(1_924_000);
    expect(usePreviewStore.getState().expenses).toHaveLength(11);
  });
});

describe('preview clock (T4)', () => {
  it('dates an expense by the save time, not by when the preview was built', () => {
    usePreviewStore.getState().reset(new Date(2026, 11, 31, 23, 50)); // 31 Dec 2026 23:50 local
    const result = usePreviewStore.getState().saveExpense({
      operationId: 'after-midnight',
      amountMinor: toMinor(75_000), // 750,00 TL
      categoryId: PREVIEW_CATEGORY_IDS.market,
      now: new Date(2027, 0, 1, 0, 5), // 1 Jan 2027 00:05 local
    });
    expect(result).toBe('saved');
    const state = usePreviewStore.getState();
    expect(state.plan.monthKey).toBe('2027-01');
    expect(state.today).toEqual({ year: 2027, month: 1, day: 1 });
    expect(state.expenses.find((e) => e.id === 'after-midnight')?.spentOn).toBe('2027-01-01');
    // January starts from a fresh preview seed (20.760,00) plus the new 750,00 — December is gone.
    expect(state.expenses.every((e) => e.spentOn.startsWith('2027-01'))).toBe(true);
    expect(summary().spentMinor).toBe(2_151_000); // 21.510,00
    expect(market()?.remainingMinor).toBe(400_000); // 4.000,00
  });

  it('keeps the current month when the save happens later on the same month', () => {
    usePreviewStore.getState().reset(new Date(2026, 11, 15, 9, 0));
    usePreviewStore.getState().saveExpense({
      operationId: 'same-month',
      amountMinor: toMinor(75_000), // 750,00 TL
      categoryId: PREVIEW_CATEGORY_IDS.market,
      now: new Date(2026, 11, 20, 18, 0),
    });
    expect(usePreviewStore.getState().plan.monthKey).toBe('2026-12');
    expect(summary().remainingMinor).toBe(1_849_000); // 18.490,00
  });
});

describe('demo scenarios', () => {
  const now = new Date(2026, 11, 15, 10);
  const summaryOf = () => {
    const { plan, expenses } = usePreviewStore.getState();
    return summarizeMonth(plan, expenses);
  };

  it.each([
    ['normal', 'healthy', 1_924_000],
    ['empty', 'empty', 4_000_000],
    ['warning', 'warning', 600_000],
    ['exact', 'exact', 0],
    ['over', 'over', -576_000],
    ['extreme', 'extreme', -5_000_000],
    ['large', 'healthy', 9_999_999_999],
  ] as const)('%s → month state %s, remaining %i minor', (scenario, state, remaining) => {
    usePreviewStore.getState().loadScenario(scenario, now);
    const summary = summaryOf();
    expect(monthState(summary)).toBe(state);
    expect(summary.remainingMinor).toBe(remaining);
  });

  it('unbudgeted: a category with limit 0 and spending is reported as unbudgeted', () => {
    usePreviewStore.getState().loadScenario('unbudgeted', now);
    const fun = summaryOf().categories.find((c) => c.categoryId === PREVIEW_CATEGORY_IDS.fun);
    expect(fun?.status).toBe('unbudgeted');
    expect(fun?.remainingMinor).toBe(-130_000);
  });
});
