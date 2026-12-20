import type { LocalDate } from '../models/budget';
import { MAX_AMOUNT_MINOR } from '../models/money';

import { isValidLocalDate, toLocalDate, type LocalDay } from './calendar';

/** DOMAIN_RULES §4. Pure checks; the data layer calls them again before every write. */

export const NOTE_MAX_LENGTH = 120;
export const CATEGORY_NAME_MAX_LENGTH = 24;
export const USER_NAME_MAX_LENGTH = 40;

export type PlanError =
  | { code: 'limit-not-positive' }
  | { code: 'limit-too-large' }
  | { code: 'category-negative' }
  | { code: 'allocation-exceeds'; exceedingMinor: number };

/** V2–V5: monthly limit > 0, category limits >= 0, Σ category limits <= monthly limit. */
export function validatePlan(limitMinor: number, categoryLimits: readonly number[]): PlanError | null {
  if (!Number.isSafeInteger(limitMinor) || limitMinor <= 0) return { code: 'limit-not-positive' };
  if (limitMinor > MAX_AMOUNT_MINOR) return { code: 'limit-too-large' };
  let allocated = 0;
  for (const value of categoryLimits) {
    if (!Number.isSafeInteger(value) || value < 0) return { code: 'category-negative' };
    allocated += value;
  }
  if (allocated > limitMinor) return { code: 'allocation-exceeds', exceedingMinor: allocated - limitMinor };
  return null;
}

export type ExpenseError =
  'amount-not-positive' | 'amount-too-large' | 'invalid-date' | 'future-date' | 'note-too-long';

/** V1, V7, V8. `today` decides what "future" means (local calendar, T1). */
export function validateExpense(input: {
  amountMinor: number;
  spentOn: string;
  note?: string | null;
  today: LocalDay;
}): ExpenseError | null {
  const { amountMinor, spentOn, note, today } = input;
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return 'amount-not-positive';
  if (amountMinor > MAX_AMOUNT_MINOR) return 'amount-too-large';
  if (!isValidLocalDate(spentOn)) return 'invalid-date';
  if (spentOn > toLocalDate(today)) return 'future-date';
  if (note && note.trim().length > NOTE_MAX_LENGTH) return 'note-too-long';
  return null;
}

/** Trimmed note or null (V8). */
export function normalizeNote(note: string | null | undefined): string | null {
  const trimmed = note?.trim() ?? '';
  return trimmed.length === 0 ? null : trimmed;
}

export type CategoryNameError = 'empty' | 'too-long' | 'duplicate';

/** Comparable form of a category name (Turkish-aware case folding, collapsed spaces). */
export function categoryNameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');
}

/** V9: 1–24 chars, unique among active categories (case-insensitive). */
export function validateCategoryName(name: string, activeNames: readonly string[]): CategoryNameError | null {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (clean.length === 0) return 'empty';
  if ([...clean].length > CATEGORY_NAME_MAX_LENGTH) return 'too-long';
  const key = categoryNameKey(clean);
  if (activeNames.some((n) => categoryNameKey(n) === key)) return 'duplicate';
  return null;
}

export type { LocalDate };
