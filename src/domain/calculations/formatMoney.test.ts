import { formatMoney, formatMoneyParts, moneyFormatFor } from './formatMoney';

const tr = moneyFormatFor('tr', '₺', 2);
const en = moneyFormatFor('en', '$', 2);

describe('formatMoney (DOMAIN_RULES P5)', () => {
  it.each([
    [4_000_000, '₺40.000,00'],
    [1_924_000, '₺19.240,00'],
    [75_000, '₺750,00'],
    [5, '₺0,05'],
    [0, '₺0,00'],
    [-25_050, '-₺250,50'],
    [99_999_999_999, '₺999.999.999,99'],
  ])('formats %p minor units in Turkish as %p', (minor, expected) => {
    expect(formatMoney(minor, tr)).toBe(expected);
  });

  it('uses English separators for the English locale', () => {
    expect(formatMoney(123_456_789, en)).toBe('$1,234,567.89');
  });

  it('splits major and fraction parts for the hero display', () => {
    expect(formatMoneyParts(1_849_000, tr)).toEqual({
      sign: '',
      symbol: '₺',
      major: '18.490',
      fraction: ',00',
    });
  });

  it('supports zero-exponent currencies', () => {
    expect(formatMoney(1500, moneyFormatFor('en', '¥', 0))).toBe('¥1,500');
  });
});
