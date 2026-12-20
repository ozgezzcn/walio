import type { Minor } from '../models/money';
import { divFloor } from '../models/money';

/**
 * Share of a limit that is used, in per-mille (0.1 % steps), floored (DOMAIN_RULES P6).
 * The same integer drives the label and the visual progress, so they can never disagree.
 */
export function usedPermille(limitMinor: Minor, spentMinor: Minor): number {
  if (limitMinor <= 0 || spentMinor <= 0) return 0;
  return divFloor(spentMinor * 1000, limitMinor);
}

export type PercentLocale = 'tr' | 'en';

/**
 * Formats a per-mille value with at most one decimal: TR `%51,9`, EN `51.9%`; a zero tenth is
 * dropped (`%20`, not `%20,0`). Spending above zero but below 0.1 % reads as `<%0,1`, never zero.
 */
export function formatPermille(permille: number, locale: PercentLocale, hasSpending = permille > 0): string {
  if (!Number.isSafeInteger(permille) || permille < 0)
    throw new RangeError('permille must be a non-negative integer');
  const decimal = locale === 'tr' ? ',' : '.';
  if (permille === 0 && hasSpending) return locale === 'tr' ? `<%0${decimal}1` : `<0${decimal}1%`;
  const whole = Math.trunc(permille / 10);
  const tenth = permille % 10;
  const number = tenth === 0 ? `${whole}` : `${whole}${decimal}${tenth}`;
  return locale === 'tr' ? `%${number}` : `${number}%`;
}

/**
 * How far spending is ABOVE the limit, in per-mille of the limit, floored (P6a):
 * floor((spent − limit) × 1000 / limit). 0 when not over or without a limit; a positive
 * over-amount below 0.1 % reads as `<%0,1` through `formatPermille(…, true)`.
 * Used share and over share are different numbers: 10.450 / 10.000 is 104,5 % used, 4,5 % over.
 */
export function overPermille(limitMinor: Minor, spentMinor: Minor): number {
  if (limitMinor <= 0 || spentMinor <= limitMinor) return 0;
  return divFloor((spentMinor - limitMinor) * 1000, limitMinor);
}
