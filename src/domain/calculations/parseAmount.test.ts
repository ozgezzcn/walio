import { parseAmount } from './parseAmount';

describe('parseAmount (DOMAIN_RULES P1–P4)', () => {
  it.each([
    ['750', 75_000], // 750,00 TL
    ['12,5', 1_250], // Turkish decimal comma
    ['12.5', 1_250], // dot accepted as the single separator
    ['0,10', 10],
    ['  750  ', 75_000],
    ['007', 700],
    ['999999999,99', 99_999_999_999], // M3 maximum
    ['0', 0],
  ])('parses %p to %p minor units', (input, expected) => {
    expect(parseAmount(input, 2)).toEqual({ ok: true, value: expected });
  });

  it.each([
    ['', 'empty'],
    [',', 'empty'],
    ['1,2,3', 'multiple_separators'],
    ['1.000,50', 'multiple_separators'],
    ['12,505', 'too_many_fraction_digits'],
    ['-5', 'invalid_characters'],
    ['1e3', 'invalid_characters'],
    ['7 50', 'invalid_characters'],
    ['abc', 'invalid_characters'],
    ['1000000000', 'too_large'],
    ['9999999999999999', 'too_large'],
  ])('rejects %p with %p', (input, error) => {
    expect(parseAmount(input, 2)).toEqual({ ok: false, error });
  });

  it('adds decimal parts exactly without floating point drift', () => {
    const a = parseAmount('0,1', 2);
    const b = parseAmount('0,2', 2);
    if (!a.ok || !b.ok) throw new Error('parse failed');
    expect(a.value + b.value).toBe(30); // 0,30 TL — never 0.30000000000000004
  });
});
