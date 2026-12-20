import type { CurrencyCode } from '../models/money';
import { divFloor, minorFactor } from '../models/money';
import { daysInMonth, type LocalDay } from './calendar';

/**
 * Onboarding helpers. Pure; money in integer minor units.
 * The first budget covers today and the rest of the current month (no proration, DOMAIN_RULES
 * §6 R6): the day strip and the daily figure both start at today.
 */

export type DayKind = 'past' | 'today' | 'left';

/** One mark per calendar day of the current month (28–31); amounts never change the count. */
export function dayStrip(today: LocalDay): DayKind[] {
  const total = daysInMonth(today.year, today.month);
  return Array.from({ length: total }, (_, i) => {
    const day = i + 1;
    if (day < today.day) return 'past';
    return day === today.day ? 'today' : 'left';
  });
}

/**
 * Round entry shortcuts per currency, in minor units. Each set sits in that currency's own
 * everyday range and is presented as a shortcut, never as a recommendation.
 */
export const QUICK_PICKS: Record<CurrencyCode, readonly number[]> = {
  TRY: [1_000_000, 2_000_000, 3_000_000, 5_000_000],
  USD: [150_000, 250_000, 400_000, 600_000],
  EUR: [120_000, 200_000, 300_000, 500_000],
  GBP: [100_000, 180_000, 250_000, 400_000],
};

/** Whole currency units of a round amount ("₺10.000" instead of "₺10.000,00"). */
export function wholeUnits(amountMinor: number, exponent: number): number {
  return divFloor(amountMinor, minorFactor(exponent));
}

/** True when the amount has no minor part (shown without ",00" on summaries). */
export function isWholeAmount(amountMinor: number, exponent: number): boolean {
  return amountMinor % minorFactor(exponent) === 0;
}
