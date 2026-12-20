import { MAX_AMOUNT_MINOR, minorFactor, toMinor, type Minor } from '../models/money';

export type ParseAmountError =
  'empty' | 'invalid_characters' | 'multiple_separators' | 'too_many_fraction_digits' | 'too_large';

export type ParseAmountResult = { ok: true; value: Minor } | { ok: false; error: ParseAmountError };

/**
 * Parses a user-entered amount string into minor units without floating point
 * (DOMAIN_RULES P1–P4). Accepts `,` or `.` as the single decimal separator; grouping
 * separators are not accepted here — the keypad never produces them.
 * A zero amount parses successfully; "must be > 0" is a validation rule (V1).
 */
export function parseAmount(input: string, exponent: number): ParseAmountResult {
  const text = input.trim();
  if (text.length === 0) return { ok: false, error: 'empty' };
  if (!/^[0-9.,]+$/.test(text)) return { ok: false, error: 'invalid_characters' };

  const separators = text.match(/[.,]/g)?.length ?? 0;
  if (separators > 1) return { ok: false, error: 'multiple_separators' };

  const [majorPart = '', fractionPart = ''] = text.split(/[.,]/);
  if (majorPart.length === 0 && fractionPart.length === 0) return { ok: false, error: 'empty' };
  if (fractionPart.length > exponent) return { ok: false, error: 'too_many_fraction_digits' };

  // Integer-only composition: major * 10^exp + fraction padded to exp digits.
  const majorDigits = majorPart.replace(/^0+(?=\d)/, '');
  if (majorDigits.length > 15) return { ok: false, error: 'too_large' };
  const major = majorDigits.length === 0 ? 0 : Number(majorDigits);
  const fraction = fractionPart.length === 0 ? 0 : Number(fractionPart.padEnd(exponent, '0'));
  const value = major * minorFactor(exponent) + fraction;

  if (!Number.isSafeInteger(value) || value > MAX_AMOUNT_MINOR) {
    return { ok: false, error: 'too_large' };
  }
  return { ok: true, value: toMinor(value) };
}
