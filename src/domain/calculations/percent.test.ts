import { toMinor } from '../models/money';
import { formatPermille, overPermille, usedPermille } from './percent';

const m = toMinor;

describe('usedPermille (P6)', () => {
  it('reports 20.760 of 40.000 as 519 ‰ (51,9 %), not 51 %', () => {
    expect(usedPermille(m(4_000_000), m(2_076_000))).toBe(519); // 40.000,00 / 20.760,00
  });

  it('floors so 99,96 % never shows as 100 %', () => {
    expect(usedPermille(m(1_000_000), m(999_600))).toBe(999); // 10.000,00 / 9.996,00
  });

  it('reports overspend above 1000 ‰', () => {
    expect(usedPermille(m(4_000_000), m(4_128_000))).toBe(1032); // 103,2 %
  });

  it.each([
    [0, 500],
    [4_000_000, 0],
  ])('returns 0 for limit %p / spent %p', (limit, spent) => {
    expect(usedPermille(m(limit), m(spent))).toBe(0);
  });
});

describe('formatPermille', () => {
  it.each([
    [519, 'tr', '%51,9'],
    [519, 'en', '51.9%'],
    [0, 'tr', '%0'],
    [1000, 'tr', '%100'],
    [200, 'tr', '%20'],
    [75, 'tr', '%7,5'],
    [2250, 'en', '225%'],
    [1032, 'tr', '%103,2'],
    [999, 'en', '99.9%'],
  ] as const)('%p ‰ in %s → %s', (permille, locale, expected) => {
    expect(formatPermille(permille, locale)).toBe(expected);
  });

  it('shows a tiny share as below 0,1 % instead of zero', () => {
    expect(formatPermille(0, 'tr', true)).toBe('<%0,1');
    expect(formatPermille(0, 'en', true)).toBe('<0.1%');
  });

  it('rejects fractional input', () => {
    expect(() => formatPermille(51.9, 'tr')).toThrow(RangeError);
  });
});

describe('overPermille (P6a)', () => {
  it.each([
    ['10.000 limit, 10.450 spent → 4,5 %', 1_000_000, 1_045_000, 45, '%4,5'],
    ['exact limit → 0', 1_000_000, 1_000_000, 0, '%0'],
    ['under the limit → 0', 1_000_000, 999_999, 0, '%0'],
    ['one kuruş over 10.000 → below 0,1 %', 1_000_000, 1_000_001, 0, '<%0,1'],
    ['twice the limit → 100 %', 500_000, 1_000_000, 1000, '%100'],
    ['huge overspend → 99.900 %', 100, 100_000, 999_000, '%99900'],
  ])('%s', (_name, limit, spent, expected, label) => {
    const permille = overPermille(toMinor(limit), toMinor(spent));
    expect(permille).toBe(expected);
    expect(formatPermille(permille, 'tr', spent > limit)).toBe(label);
  });

  it('zero or negative limit is never "over" by a percentage', () => {
    expect(overPermille(toMinor(0), toMinor(5_000))).toBe(0);
  });

  it('is not the used share', () => {
    expect(usedPermille(toMinor(1_000_000), toMinor(1_045_000))).toBe(1045);
    expect(overPermille(toMinor(1_000_000), toMinor(1_045_000))).toBe(45);
  });
});
