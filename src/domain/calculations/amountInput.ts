import type { MoneyFormat } from './formatMoney';

/** Keys emitted by the custom keypad (D-008). */
export type AmountKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'decimal' | 'backspace';

/** M3 allows at most 9 major digits (999.999.999). */
const MAX_MAJOR_DIGITS = 9;

/**
 * Applies a keypad key to the canonical input string (digits + optional '.').
 * Invalid keys are ignored, so the result always parses with `parseAmount` (P2–P4).
 */
export function applyAmountKey(input: string, key: AmountKey, exponent: number): string {
  if (key === 'backspace') return input.slice(0, -1);

  const dot = input.indexOf('.');
  if (key === 'decimal') {
    if (exponent === 0 || dot !== -1) return input;
    return input.length === 0 ? '0.' : `${input}.`;
  }

  if (dot !== -1) {
    const fractionLength = input.length - dot - 1;
    return fractionLength >= exponent ? input : input + key;
  }
  if (input === '0') return key; // no leading zeros
  if (input.length >= MAX_MAJOR_DIGITS) return input;
  return input + key;
}

/** Live display of the canonical input with locale separators, e.g. "1.250,5". */
export function formatAmountInput(input: string, format: MoneyFormat): string {
  const [major = '', fraction] = input.split('.');
  const majorDigits = major.length === 0 ? '0' : major;
  let grouped = '';
  for (let i = 0; i < majorDigits.length; i += 1) {
    const fromEnd = majorDigits.length - i;
    grouped += majorDigits.charAt(i);
    if (fromEnd > 1 && (fromEnd - 1) % 3 === 0) grouped += format.groupSeparator;
  }
  const body = fraction === undefined ? grouped : `${grouped}${format.decimalSeparator}${fraction}`;
  return format.symbolPosition === 'prefix' ? `${format.symbol}${body}` : `${body} ${format.symbol}`;
}

/**
 * Canonical keypad input for an existing amount (editing): 100050 → "1000.5", 100000 → "1000".
 * Integer string math only; trailing fraction zeros are dropped like a user would type.
 */
export function amountInputFromMinor(amountMinor: number, exponent: number): string {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return '';
  if (exponent === 0) return String(amountMinor);
  const digits = String(amountMinor).padStart(exponent + 1, '0');
  const major = digits.slice(0, -exponent);
  const fraction = digits.slice(-exponent).replace(/0+$/, '');
  return fraction.length > 0 ? `${major}.${fraction}` : major;
}
