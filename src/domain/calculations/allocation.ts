import { divFloor, MAX_AMOUNT_MINOR, minorFactor, toMinor, type Minor } from '../models/money';

/** Weights are whole percents; a set summing below 100 leaves the rest unallocated. */
export const ALLOCATION_WEIGHT_TOTAL = 100;

/**
 * Rounding step for suggested category limits, in minor units: a "round" number relative to the
 * limit (1/100 of it, down to a power of ten, at least one whole currency unit). 40.000 ₺ → 100 ₺.
 */
export function suggestionStepMinor(limitMinor: Minor, exponent: number): Minor {
  const unit = minorFactor(exponent);
  const majorPerHundredth = divFloor(divFloor(limitMinor, unit), ALLOCATION_WEIGHT_TOTAL);
  let step = 1;
  while (step * 10 <= majorPerHundredth) step *= 10;
  return toMinor(step * unit);
}

/**
 * Suggested split of a monthly limit (onboarding "Önerilen dağılım", D-046). Each category gets
 * floor(limit × weight / max(100, Σweights)), rounded down to `stepMinor`. Integer-only and
 * floor-only, so Σ result <= limit always holds (V4); any remainder stays unallocated.
 */
export function suggestAllocation(limitMinor: Minor, weights: readonly number[], stepMinor: Minor): Minor[] {
  if (limitMinor <= 0 || limitMinor > MAX_AMOUNT_MINOR) return weights.map(() => toMinor(0));
  if (stepMinor <= 0) throw new RangeError('stepMinor must be > 0');
  const total = Math.max(
    ALLOCATION_WEIGHT_TOTAL,
    weights.reduce((sum, w) => sum + Math.max(0, Math.trunc(w)), 0),
  );
  return weights.map((w) => {
    const weight = Math.max(0, Math.trunc(w));
    const share = divFloor(limitMinor * weight, total);
    return toMinor(divFloor(share, stepMinor) * stepMinor);
  });
}

/**
 * Which suggestion the onboarding offers. A suggestion never silently overwrites
 * amounts the user typed:
 * - nothing allocated yet      → fill every category (`all`)
 * - some categories still at 0 → fill only those, within what is still unallocated (`empty`)
 * - every category has amount  → an explicit "replace all" (`replace`)
 */
export type SuggestionMode = 'all' | 'empty' | 'replace';

export function suggestionMode(currentMinor: readonly number[]): SuggestionMode {
  const filled = currentMinor.filter((v) => v > 0).length;
  if (filled === 0) return 'all';
  return filled < currentMinor.length ? 'empty' : 'replace';
}

/**
 * Fills only the categories still at 0. Each gets its weighted share of the full limit; when
 * those shares exceed what is unallocated they are scaled down proportionally (BigInt product,
 * exact near MAX_AMOUNT_MINOR) and floored to `stepMinor`. Typed amounts are kept, so the total
 * never exceeds the limit when it did not before (V4).
 */
export function fillEmptyAllocation(
  limitMinor: Minor,
  currentMinor: readonly number[],
  weights: readonly number[],
  stepMinor: Minor,
): Minor[] {
  const allocated = currentMinor.reduce((sum, v) => sum + v, 0);
  const unallocated = limitMinor - allocated;
  const emptyIdx = currentMinor.flatMap((v, i) => (v === 0 ? [i] : []));
  const kept = currentMinor.map((v) => toMinor(v));
  if (unallocated <= 0 || emptyIdx.length === 0) return kept;
  const raw = suggestAllocation(
    limitMinor,
    emptyIdx.map((i) => weights[i] ?? 0),
    stepMinor,
  );
  const rawTotal = raw.reduce((sum, v) => sum + v, 0);
  const fitted =
    rawTotal <= unallocated
      ? raw
      : raw.map((v) => {
          const scaled = Number((BigInt(v) * BigInt(unallocated)) / BigInt(rawTotal));
          return toMinor(divFloor(scaled, stepMinor) * stepMinor);
        });
  emptyIdx.forEach((index, k) => {
    kept[index] = fitted[k] ?? toMinor(0);
  });
  return kept;
}

/** The suggestion for `mode`: every category from its weight, or only the empty ones. */
export function suggestionFor(
  limitMinor: Minor,
  currentMinor: readonly number[],
  weights: readonly number[],
  stepMinor: Minor,
): Minor[] {
  return suggestionMode(currentMinor) === 'empty'
    ? fillEmptyAllocation(limitMinor, currentMinor, weights, stepMinor)
    : suggestAllocation(limitMinor, weights, stepMinor);
}

export type SuggestionChange = { index: number; fromMinor: number; toMinor: number; deltaMinor: number };
export type SuggestionDiff = {
  changes: SuggestionChange[];
  /** Allocated total before and after applying, both shown before the user decides. */
  allocatedBefore: number;
  allocatedAfter: number;
};

/** What applying `proposed` would change, row by row (same order as `current`). Applies nothing. */
export function suggestionDiff(current: readonly number[], proposed: readonly number[]): SuggestionDiff {
  const changes: SuggestionChange[] = [];
  let allocatedBefore = 0;
  let allocatedAfter = 0;
  current.forEach((from, index) => {
    const to = proposed[index] ?? from;
    allocatedBefore += from;
    allocatedAfter += to;
    if (to !== from) changes.push({ index, fromMinor: from, toMinor: to, deltaMinor: to - from });
  });
  return { changes, allocatedBefore, allocatedAfter };
}
