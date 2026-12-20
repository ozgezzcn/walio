import { MAX_AMOUNT_MINOR, toMinor } from '../models/money';
import {
  fillEmptyAllocation,
  suggestAllocation,
  suggestionDiff,
  suggestionFor,
  suggestionMode,
  suggestionStepMinor,
} from './allocation';

const m = toMinor;
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

describe('suggestionStepMinor', () => {
  it.each([
    [4_000_000, 2, 10_000], // 40.000 ₺ → 100 ₺
    [100_000, 2, 1_000], // 1.000 ₺ → 10 ₺
    [5_000, 2, 100], // 50 ₺ → 1 ₺
    [50, 2, 100], // below one unit → still one whole unit
    [MAX_AMOUNT_MINOR, 2, 100_000_000], // 999.999.999,99 → 1.000.000 ₺
  ])('limit %i (exp %i) → step %i', (limit, exp, step) => {
    expect(suggestionStepMinor(m(limit), exp)).toBe(step);
  });
});

describe('suggestAllocation (D-046)', () => {
  it('splits 40.000 ₺ by weights rounded down to 100 ₺', () => {
    const result = suggestAllocation(m(4_000_000), [25, 15, 10, 30, 8], m(10_000));
    expect(result).toEqual([1_000_000, 600_000, 400_000, 1_200_000, 320_000]);
    expect(4_000_000 - sum(result)).toBe(480_000); // 12 % stays unallocated
  });

  it('normalizes weights above 100 and never exceeds the limit (V4)', () => {
    const result = suggestAllocation(m(4_000_000), [35, 30, 25, 25, 15, 10], m(10_000));
    expect(sum(result)).toBeLessThanOrEqual(4_000_000);
    expect(result[0]).toBe(1_000_000); // 35/140 of 40.000
  });

  it('never exceeds an awkward limit with three equal weights (floor, R5)', () => {
    const limit = 100_001;
    const result = suggestAllocation(m(limit), [50, 50, 50], m(1));
    expect(result).toEqual([33_333, 33_333, 33_333]);
    expect(sum(result)).toBeLessThanOrEqual(limit);
  });

  it('returns zeros for a zero limit, ignores negative/fractional weights', () => {
    expect(suggestAllocation(m(0), [10, 20], m(100))).toEqual([0, 0]);
    expect(suggestAllocation(m(10_000), [-5, 10.9], m(100))).toEqual([0, 1_000]);
  });

  it('handles the maximum limit with safe integers only', () => {
    const result = suggestAllocation(m(MAX_AMOUNT_MINOR), [35, 30, 25, 10], m(100));
    for (const v of result) expect(Number.isSafeInteger(v)).toBe(true);
    expect(sum(result)).toBeLessThanOrEqual(MAX_AMOUNT_MINOR);
  });

  it('rejects a non-positive step', () => {
    expect(() => suggestAllocation(m(1000), [10], m(0))).toThrow(RangeError);
  });
});

describe('onboarding suggestion policy (Phase 9.6.2)', () => {
  const TL = 100;

  it('picks the mode from what the user already entered', () => {
    expect(suggestionMode([0, 0, 0])).toBe('all');
    expect(suggestionMode([500 * TL, 0, 0])).toBe('empty');
    expect(suggestionMode([500 * TL, 1, 2])).toBe('replace');
    expect(suggestionMode([])).toBe('all');
  });

  it('keeps typed amounts and fills only empty categories', () => {
    const next = fillEmptyAllocation(m(40_000 * TL), [15_000 * TL, 0, 0], [30, 25, 15], m(100 * TL));
    expect(next).toEqual([15_000 * TL, 10_000 * TL, 6_000 * TL]);
  });

  it('scales the new amounts down so the total never exceeds the limit', () => {
    const limit = 40_000 * TL;
    const next = fillEmptyAllocation(m(limit), [36_000 * TL, 0, 0], [25, 15, 30], m(100 * TL));
    expect(next[0]).toBe(36_000 * TL);
    expect(sum(next)).toBeLessThanOrEqual(limit);
    // 6.000 + 12.000 TL suggested, only 4.000 TL left: scaled by 4/18 and floored to 100 TL.
    expect(next.slice(1)).toEqual([1_300 * TL, 2_600 * TL]);
  });

  it('does nothing when nothing is left to allocate or nothing is empty', () => {
    expect(fillEmptyAllocation(m(1_000 * TL), [1_000 * TL, 0], [10, 10], m(10 * TL))).toEqual([
      1_000 * TL,
      0,
    ]);
    expect(fillEmptyAllocation(m(1_000 * TL), [100 * TL, 200 * TL], [10, 10], m(10 * TL))).toEqual([
      100 * TL,
      200 * TL,
    ]);
  });

  it('stays exact near the maximum amount (no float drift)', () => {
    const next = fillEmptyAllocation(
      m(MAX_AMOUNT_MINOR),
      [MAX_AMOUNT_MINOR - 1_000_000, 0, 0],
      [50, 50, 50],
      m(100),
    );
    expect(next.every(Number.isSafeInteger)).toBe(true);
    expect(sum(next)).toBeLessThanOrEqual(MAX_AMOUNT_MINOR);
  });

  it('suggestionFor: all → weights; replace → weights; empty → keeps typed amounts', () => {
    const limit = m(40_000 * TL);
    const step = m(100 * TL);
    expect(suggestionFor(limit, [0, 0], [25, 15], step)).toEqual([10_000 * TL, 6_000 * TL]);
    expect(suggestionFor(limit, [1, 2], [25, 15], step)).toEqual([10_000 * TL, 6_000 * TL]);
    expect(suggestionFor(limit, [7_000 * TL, 0], [25, 15], step)).toEqual([7_000 * TL, 6_000 * TL]);
  });

  it('suggestionDiff lists only changed rows and both totals; applies nothing', () => {
    const current = [9_900 * TL, 0, 3_000 * TL];
    const diff = suggestionDiff(current, [10_000 * TL, 6_000 * TL, 3_000 * TL]);
    expect(diff.changes).toEqual([
      { index: 0, fromMinor: 9_900 * TL, toMinor: 10_000 * TL, deltaMinor: 100 * TL },
      { index: 1, fromMinor: 0, toMinor: 6_000 * TL, deltaMinor: 6_000 * TL },
    ]);
    expect(diff.allocatedBefore).toBe(12_900 * TL);
    expect(diff.allocatedAfter).toBe(19_000 * TL);
    expect(current).toEqual([9_900 * TL, 0, 3_000 * TL]);
  });
});
