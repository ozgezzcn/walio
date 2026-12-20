import type { CategoryId, LocalDate } from '../models/budget';
import { toMinor } from '../models/money';

import {
  categoryBreakdown,
  chartRange,
  dayCount,
  periodBuckets,
  periodInsights,
  periodSummary,
  periodWindows,
  shiftDate,
  trackingStart,
} from './period';

const D = (s: string) => s as LocalDate;
const C = (s: string) => s as CategoryId;
const today = { year: 2026, month: 12, day: 15 };
const exp = (spentOn: string, amount: number, category = 'market') => ({
  spentOn: D(spentOn),
  amountMinor: toMinor(amount),
  categoryId: C(category),
});

describe('period windows (R8)', () => {
  it('this month compares 1–15 Dec with 1–15 Nov, never the whole of November', () => {
    const w = periodWindows('thisMonth', today, null);
    expect(w.span).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(w.observed).toEqual({ from: '2026-12-01', to: '2026-12-15' });
    expect(w.previous).toEqual({ from: '2026-11-01', to: '2026-11-15' });
  });

  it('last month is the full previous month vs the full month before (month ends kept)', () => {
    const w = periodWindows('lastMonth', today, null);
    expect(w.observed).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(w.previous).toEqual({ from: '2026-10-01', to: '2026-10-31' });
  });

  it('last 3 months runs to today and compares with the same days 3 months earlier', () => {
    const w = periodWindows('last3Months', today, null);
    expect(w.span).toEqual({ from: '2026-10-01', to: '2026-12-15' });
    expect(w.previous).toEqual({ from: '2026-07-01', to: '2026-09-15' });
    expect(w.bucket).toBe('week');
  });

  it('R6: tracking from 10 Dec → observed from the 10th, no comparison with untracked November', () => {
    const w = periodWindows('thisMonth', today, D('2026-12-10'));
    expect(w.observed).toEqual({ from: '2026-12-10', to: '2026-12-15' });
    expect(w.previous).toBeNull();
    expect(periodWindows('lastMonth', today, D('2026-12-10')).observed).toBeNull();
  });

  it('R6: the previous window must be fully tracked to be compared', () => {
    expect(periodWindows('thisMonth', today, D('2026-11-05')).previous).toBeNull();
    expect(periodWindows('thisMonth', today, D('2026-11-01')).previous).not.toBeNull();
  });

  it('year boundary and short months', () => {
    const jan = periodWindows('thisMonth', { year: 2027, month: 1, day: 31 }, null);
    expect(jan.previous).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    const mar = periodWindows('thisMonth', { year: 2028, month: 3, day: 30 }, null);
    expect(mar.previous).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(shiftDate(D('2027-03-29'), 1)).toBe('2027-02-28');
    expect(shiftDate(D('2027-01-15'), 3)).toBe('2026-10-15');
    expect(dayCount({ from: D('2026-12-01'), to: D('2026-12-15') })).toBe(15);
    expect(dayCount({ from: D('2028-02-01'), to: D('2028-03-01') })).toBe(30);
  });

  it('tracking start follows R6: an earlier expense of the start month moves it back', () => {
    expect(trackingStart(null, [])).toBeNull();
    expect(trackingStart(D('2026-12-10'), [D('2026-12-04'), D('2026-11-30')])).toBe('2026-12-04');
  });
});

describe('period buckets', () => {
  it('daily: future days are future (not zero spending), untracked days are marked', () => {
    const w = periodWindows('thisMonth', today, D('2026-12-03'));
    const b = periodBuckets([exp('2026-12-05', 1050), exp('2026-12-05', 1), exp('2026-12-15', 300)], w);
    expect(b).toHaveLength(31);
    expect(b[0]?.state).toBe('untracked');
    expect(b[2]?.state).toBe('observed');
    expect(b[4]?.totalMinor).toBe(1051);
    expect(b[14]).toMatchObject({ state: 'observed', totalMinor: 300 });
    expect(b[15]?.state).toBe('future');
  });

  it('weekly: Monday-first weeks clipped to the span, sums exact', () => {
    const w = periodWindows('last3Months', today, null);
    const b = periodBuckets([exp('2026-10-01', 100), exp('2026-10-04', 5), exp('2026-12-14', 7)], w);
    // 1 Oct 2026 is a Thursday: first bucket 1–4 Oct.
    expect(b[0]).toMatchObject({ from: '2026-10-01', to: '2026-10-04', totalMinor: 105 });
    expect(b[1]?.from).toBe('2026-10-05');
    expect(b[b.length - 1]).toMatchObject({ from: '2026-12-14', to: '2026-12-15', totalMinor: 7 });
    expect(b.reduce((s, x) => s + x.totalMinor, 0)).toBe(112);
  });
});

describe('period summary', () => {
  const expenses = [
    exp('2026-11-02', 10_000),
    exp('2026-11-20', 99_999), // after 15 Nov: not part of the comparison window
    exp('2026-12-01', 4_000),
    exp('2026-12-15', 7_001),
  ];

  it('totals, count, average over observed days, change vs the same days', () => {
    const s = periodSummary(expenses, periodWindows('thisMonth', today, null));
    expect(s).toMatchObject({ totalMinor: 11_001, count: 2, observedDays: 15, previousTotalMinor: 10_000 });
    expect(s.averageMinor).toBe(733); // floor(11001 / 15)
    expect(s.changePercent).toBe(10);
  });

  it('no comparison percent when the previous window had no spending', () => {
    const s = periodSummary([exp('2026-12-01', 500)], periodWindows('thisMonth', today, null));
    expect(s.previousTotalMinor).toBe(0);
    expect(s.changePercent).toBeNull();
  });

  it('empty period: zero totals, no average when nothing observed', () => {
    const s = periodSummary([], periodWindows('lastMonth', today, D('2026-12-10')));
    expect(s).toMatchObject({ totalMinor: 0, count: 0, averageMinor: null, changePercent: null });
  });
});

describe('category breakdown and insights', () => {
  const expenses = [
    exp('2026-12-02', 600, 'food'),
    exp('2026-12-03', 1_000, 'market'),
    exp('2026-12-04', 1_000, 'archived'),
    exp('2026-12-05', 401, 'market'),
    exp('2026-11-03', 2_000, 'market'),
    exp('2026-11-04', 500, 'food'),
  ];

  it('sorted by spending with counts and per-mille shares; archived categories kept', () => {
    const rows = categoryBreakdown(expenses, { from: D('2026-12-01'), to: D('2026-12-31') });
    expect(rows.map((r) => [r.categoryId, r.totalMinor, r.count, r.sharePermille])).toEqual([
      ['market', 1_401, 2, 466],
      ['archived', 1_000, 1, 333],
      ['food', 600, 1, 199],
    ]);
    expect(rows.reduce((s, r) => s + r.totalMinor, 0)).toBe(3_001);
  });

  it('limit, biggest category change and peak day — max three, all provable', () => {
    const w = periodWindows('thisMonth', today, null);
    const insights = periodInsights({
      expenses,
      windows: w,
      buckets: periodBuckets(expenses, w),
      limits: [
        { categoryId: C('food'), limitMinor: toMinor(700) },
        { categoryId: C('market'), limitMinor: toMinor(10_000) },
      ],
    });
    expect(insights).toEqual([
      { kind: 'limit', categoryId: 'food', usedPermille: 857, over: false },
      { kind: 'categoryChange', categoryId: 'market', changePercent: -29 },
      { kind: 'peak', from: '2026-12-03', to: '2026-12-03', totalMinor: 1_000 },
    ]);
  });

  it('an exceeded limit wins over a near one and is marked over; a zero limit never gives one', () => {
    const rows = [
      exp('2026-12-02', 1_200, 'food'), // ₺12,00 of ₺10,00 → 1200 ‰, over
      exp('2026-12-03', 900, 'market'), // ₺9,00 of ₺10,00 → 900 ‰
      exp('2026-12-04', 5_000, 'archived'), // limit 0: unbudgeted, not a limit insight
    ];
    const w = periodWindows('thisMonth', today, null);
    const [first] = periodInsights({
      expenses: rows,
      windows: w,
      buckets: periodBuckets(rows, w),
      limits: [
        { categoryId: C('food'), limitMinor: toMinor(1_000) },
        { categoryId: C('market'), limitMinor: toMinor(1_000) },
        { categoryId: C('archived'), limitMinor: toMinor(0) },
      ],
    });
    expect(first).toEqual({ kind: 'limit', categoryId: 'food', usedPermille: 1_200, over: true });
  });

  it('no limit insight under 80 %, no peak with a single spending day', () => {
    const one = [exp('2026-12-02', 100, 'food')];
    const w = periodWindows('thisMonth', today, null);
    expect(
      periodInsights({
        expenses: one,
        windows: w,
        buckets: periodBuckets(one, w),
        limits: [{ categoryId: C('food'), limitMinor: toMinor(1_000) }],
      }),
    ).toEqual([]);
  });
});

describe('chart range (default visible bars)', () => {
  const buckets = (period: 'thisMonth' | 'lastMonth', now: typeof today, tracking: string | null) =>
    periodBuckets([], periodWindows(period, now, tracking ? D(tracking) : null));

  it('running month: day 1 → today, no trailing future days', () => {
    const b = buckets('thisMonth', today, null);
    expect(chartRange(b)).toEqual({ start: 0, end: 14 });
  });

  it('day 2 of the month keeps at least 7 slots; the extra ones are future, not zero', () => {
    const b = buckets('thisMonth', { year: 2026, month: 12, day: 2 }, null);
    const r = chartRange(b);
    expect(r).toEqual({ start: 0, end: 6 });
    expect(b.slice(2, 7).every((x) => x.state === 'future')).toBe(true);
  });

  it('skips the untracked days before the R6 start', () => {
    const b = buckets('thisMonth', today, '2026-12-10');
    expect(chartRange(b)).toEqual({ start: 9, end: 15 });
  });

  it('tracking that starts near the month end widens backwards', () => {
    const b = buckets('lastMonth', today, '2026-11-28');
    expect(chartRange(b)).toEqual({ start: 23, end: 29 });
  });

  it('a full past month is shown whole; nothing observed gives null', () => {
    expect(chartRange(buckets('lastMonth', today, null))).toEqual({ start: 0, end: 29 });
    expect(chartRange(buckets('lastMonth', today, '2026-12-01'))).toBeNull();
  });
});
