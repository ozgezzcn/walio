import { validateCategoryName, validateExpense, validatePlan } from './validation';

const today = { year: 2026, month: 12, day: 15 };

describe('validatePlan (V2–V5)', () => {
  it.each([
    [4_000_000, [800_000, 600_000, 300_000, 1_500_000, 400_000], null],
    [4_000_000, [4_000_000], null], // fully allocated
    [0, [], { code: 'limit-not-positive' }],
    [-1, [], { code: 'limit-not-positive' }],
    [100, [-1], { code: 'category-negative' }],
    [100, [60, 41], { code: 'allocation-exceeds', exceedingMinor: 1 }],
    [100, [0, 0], null], // zero category limits are allowed (V3)
  ] as const)('limit %i, categories %j → %j', (limit, categories, expected) => {
    expect(validatePlan(limit, categories)).toEqual(expected);
  });
});

describe('validateExpense (V1, V7, V8)', () => {
  it.each([
    [{ amountMinor: 75_000, spentOn: '2026-12-15' }, null],
    [{ amountMinor: 0, spentOn: '2026-12-15' }, 'amount-not-positive'],
    [{ amountMinor: 1.5, spentOn: '2026-12-15' }, 'amount-not-positive'],
    [{ amountMinor: 1, spentOn: '2026-12-16' }, 'future-date'],
    [{ amountMinor: 1, spentOn: '2026-02-30' }, 'invalid-date'],
    [{ amountMinor: 1, spentOn: '2026-12-15', note: 'x'.repeat(121) }, 'note-too-long'],
  ] as const)('%j → %s', (input, expected) => {
    expect(validateExpense({ ...input, today })).toBe(expected);
  });
});

describe('validateCategoryName (V9)', () => {
  it('rejects empty, too long and duplicates (Turkish case folding)', () => {
    expect(validateCategoryName('  ', [])).toBe('empty');
    expect(validateCategoryName('x'.repeat(25), [])).toBe('too-long');
    expect(validateCategoryName('İÇECEK', ['içecek'])).toBe('duplicate');
    expect(validateCategoryName('Kira', ['Market'])).toBeNull();
  });
});
