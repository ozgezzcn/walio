/**
 * Money primitives. All amounts are integer minor units (DOMAIN_RULES M1–M4).
 * This module must stay free of React / React Native / Expo imports.
 */

declare const minorBrand: unique symbol;
/** Integer amount in the currency's minor unit (TRY → kuruş). */
export type Minor = number & { readonly [minorBrand]: true };

/** M3: largest accepted single amount (999.999.999,99). */
export const MAX_AMOUNT_MINOR = 99_999_999_999;

export class DomainError extends Error {
  override name = 'DomainError';
}

/** Creates a Minor value; throws on non-integers or unsafe integers (M1). */
export function toMinor(value: number): Minor {
  if (!Number.isSafeInteger(value)) {
    throw new DomainError(`Money must be a safe integer in minor units, got ${String(value)}`);
  }
  return value as Minor;
}

export function addMinor(a: Minor, b: Minor): Minor {
  return toMinor(a + b);
}

export function subtractMinor(a: Minor, b: Minor): Minor {
  return toMinor(a - b);
}

export function sumMinor(values: readonly Minor[]): Minor {
  let total = 0;
  for (const v of values) total += v;
  return toMinor(total);
}

/** Integer floor division for non-negative dividends (DOMAIN_RULES §6, R5). */
export function divFloor(dividend: number, divisor: number): number {
  if (!Number.isSafeInteger(dividend) || !Number.isSafeInteger(divisor)) {
    throw new DomainError('divFloor expects safe integers');
  }
  if (divisor <= 0) throw new DomainError('divFloor divisor must be > 0');
  if (dividend < 0) throw new DomainError('divFloor dividend must be >= 0');
  return Math.floor(dividend / divisor);
}

export type CurrencyCode = 'TRY' | 'USD' | 'EUR' | 'GBP';

export type CurrencyInfo = {
  code: CurrencyCode;
  symbol: string;
  /** M4: number of minor-unit digits. */
  exponent: number;
};

export const CURRENCIES: Record<CurrencyCode, CurrencyInfo> = {
  TRY: { code: 'TRY', symbol: '₺', exponent: 2 },
  USD: { code: 'USD', symbol: '$', exponent: 2 },
  EUR: { code: 'EUR', symbol: '€', exponent: 2 },
  GBP: { code: 'GBP', symbol: '£', exponent: 2 },
};

/** 10^exponent as an integer (exponent is small: 0–3). */
export function minorFactor(exponent: number): number {
  let factor = 1;
  for (let i = 0; i < exponent; i += 1) factor *= 10;
  return factor;
}
