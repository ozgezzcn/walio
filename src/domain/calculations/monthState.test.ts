import { toMinor } from '../models/money';
import { monthState } from './budget';

const s = (limit: number, spent: number) => ({ limitMinor: toMinor(limit), spentMinor: toMinor(spent) });

describe('monthState', () => {
  it.each([
    [4_000_000, 0, 'empty'],
    [4_000_000, 2_076_000, 'healthy'],
    [4_000_000, 3_199_999, 'healthy'],
    [4_000_000, 3_200_000, 'warning'], // exactly 80 %
    [4_000_000, 3_999_999, 'warning'],
    [4_000_000, 4_000_000, 'exact'],
    [4_000_000, 4_000_001, 'over'],
    [4_000_000, 4_576_000, 'over'], // 114,4 %
    [4_000_000, 7_999_999, 'over'],
    [4_000_000, 8_000_000, 'extreme'], // 200 %
    [4_000_000, 9_000_000, 'extreme'],
    [0, 100, 'extreme'], // spending with no limit at all
  ] as const)('limit %i, spent %i → %s', (limit, spent, expected) => {
    expect(monthState(s(limit, spent))).toBe(expected);
  });
});
