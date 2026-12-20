import { amountInputFromMinor, applyAmountKey, formatAmountInput, type AmountKey } from './amountInput';
import { moneyFormatFor } from './formatMoney';
import { parseAmount } from './parseAmount';

const type = (keys: AmountKey[], start = '') => keys.reduce((acc, k) => applyAmountKey(acc, k, 2), start);
const tr = moneyFormatFor('tr', '₺', 2);

describe('keypad amount input (D-008)', () => {
  it('builds a Turkish decimal amount and parses it exactly', () => {
    const input = type(['7', '5', '0', 'decimal', '2', '5']);
    expect(input).toBe('750.25');
    expect(formatAmountInput(input, tr)).toBe('₺750,25');
    expect(parseAmount(input, 2)).toEqual({ ok: true, value: 75_025 });
  });

  it('allows only one decimal separator and two fraction digits', () => {
    expect(type(['1', 'decimal', 'decimal', '5', '5', '5'])).toBe('1.55');
  });

  it('starts with 0 when the separator is typed first and drops leading zeros', () => {
    expect(type(['decimal', '5'])).toBe('0.5');
    expect(type(['0', '0', '7'])).toBe('7');
  });

  it('caps the major part at 9 digits (M3)', () => {
    expect(type(Array<AmountKey>(12).fill('9'))).toBe('999999999');
  });

  it('removes the last character on backspace', () => {
    expect(type(['1', '2', 'backspace'])).toBe('1');
    expect(type(['backspace'])).toBe('');
  });

  it('groups thousands while typing', () => {
    expect(formatAmountInput('1250000', tr)).toBe('₺1.250.000');
    expect(formatAmountInput('', tr)).toBe('₺0');
  });
});

describe('amountInputFromMinor', () => {
  it.each([
    [100_000, '1000'],
    [100_050, '1000.5'],
    [5, '0.05'],
    [99_999_999_999, '999999999.99'],
    [0, ''],
  ])('%i → %s', (minor, expected) => {
    expect(amountInputFromMinor(minor, 2)).toBe(expected);
  });
});
