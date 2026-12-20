import { parseAmount } from '../calculations/parseAmount';
import { addMinor, DomainError, divFloor, minorFactor, subtractMinor, sumMinor, toMinor } from './money';

describe('toMinor (M1)', () => {
  it.each([0, 1, -1, 4_000_000 /* 40.000,00 */, Number.MAX_SAFE_INTEGER])('accepts safe integer %p', (n) => {
    expect(toMinor(n)).toBe(n);
  });

  it.each([0.1, 12.5, Number.NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('rejects %p', (n) => {
    expect(() => toMinor(n)).toThrow(DomainError);
  });
});

describe('integer arithmetic', () => {
  it('adds 0,10 + 0,20 to exactly 0,30', () => {
    const a = parseAmount('0,10', 2);
    const b = parseAmount('0,20', 2);
    if (!a.ok || !b.ok) throw new Error('parse failed');
    expect(addMinor(a.value, b.value)).toBe(30); // 0,30
  });

  it('subtracts into negative remaining without error (overspend allowed)', () => {
    expect(subtractMinor(toMinor(100_000), toMinor(150_000))).toBe(-50_000); // 1.000 − 1.500 = −500,00
  });

  it('sums an empty list to zero', () => {
    expect(sumMinor([])).toBe(0);
  });

  it('sums the preview seed spending to 20.760,00', () => {
    // 3.250 + 5.380 + 1.830 + 9.000 + 1.300
    const values = [325_000, 538_000, 183_000, 900_000, 130_000].map(toMinor);
    expect(sumMinor(values)).toBe(2_076_000); // 20.760,00
  });

  it('rejects a sum that leaves the safe integer range', () => {
    expect(() => addMinor(toMinor(Number.MAX_SAFE_INTEGER), toMinor(1))).toThrow(DomainError);
  });
});

describe('divFloor (R5)', () => {
  it('floors 100 / 3 to 33', () => {
    expect(divFloor(100, 3)).toBe(33);
  });

  it('returns exact results for exact divisions', () => {
    expect(divFloor(1_924_000, 17)).toBe(113_176); // 19.240,00 / 17 days = 1.131,76 (floored)
  });

  it('returns 0 for a zero dividend', () => {
    expect(divFloor(0, 5)).toBe(0);
  });

  it.each([
    [10, 0],
    [10, -1],
    [-1, 3],
    [1.5, 2],
    [10, 2.5],
  ])('rejects divFloor(%p, %p)', (a, b) => {
    expect(() => divFloor(a, b)).toThrow(DomainError);
  });
});

describe('minorFactor (M4)', () => {
  it.each([
    [0, 1],
    [2, 100],
    [3, 1000],
  ])('exponent %p → %p', (exp, factor) => {
    expect(minorFactor(exp)).toBe(factor);
  });
});
