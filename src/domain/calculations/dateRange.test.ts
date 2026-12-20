import type { LocalDate } from '../models/budget';
import { completeRange, inRange, nextRangeDraft } from './dateRange';

const d = (s: string) => s as LocalDate;

describe('date range selection', () => {
  it('first tap starts, second tap closes (inclusive)', () => {
    const start = nextRangeDraft({ from: null, to: null }, d('2026-12-05'));
    expect(start).toEqual({ from: '2026-12-05', to: null });
    const closed = nextRangeDraft(start, d('2026-12-10'));
    expect(closed).toEqual({ from: '2026-12-05', to: '2026-12-10' });
    expect(inRange(d('2026-12-05'), closed)).toBe(true);
    expect(inRange(d('2026-12-10'), closed)).toBe(true);
    expect(inRange(d('2026-12-11'), closed)).toBe(false);
    expect(inRange(d('2026-12-04'), closed)).toBe(false);
  });

  it('an earlier second day swaps the ends; a third tap starts over', () => {
    const swapped = nextRangeDraft({ from: d('2026-12-10'), to: null }, d('2026-11-28'));
    expect(swapped).toEqual({ from: '2026-11-28', to: '2026-12-10' });
    expect(nextRangeDraft(swapped, d('2026-12-01'))).toEqual({ from: '2026-12-01', to: null });
  });

  it('a single day is a one-day range; across months and years compares by date', () => {
    expect(completeRange({ from: d('2026-12-31'), to: null })).toEqual({
      from: '2026-12-31',
      to: '2026-12-31',
    });
    expect(completeRange({ from: null, to: null })).toBeNull();
    const yearEnd = { from: d('2026-12-30'), to: d('2027-01-02') };
    expect(inRange(d('2027-01-01'), yearEnd)).toBe(true);
    expect(inRange(d('2026-02-01'), yearEnd)).toBe(false);
  });
});
