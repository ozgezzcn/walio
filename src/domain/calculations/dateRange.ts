import type { LocalDate } from '../models/budget';

/** Inclusive local-date range (T-rules: plain YYYY-MM-DD, compared as strings — no time zone). */
export type DateRange = { from: LocalDate; to: LocalDate };
export type RangeDraft = { from: LocalDate | null; to: LocalDate | null };

/**
 * Calendar taps: the first tap starts a range, the second closes it (an earlier day swaps the
 * ends), a tap on a closed range starts over.
 */
export function nextRangeDraft(draft: RangeDraft, day: LocalDate): RangeDraft {
  if (draft.from === null || draft.to !== null) return { from: day, to: null };
  if (day < draft.from) return { from: day, to: draft.from };
  return { from: draft.from, to: day };
}

/** A started range with one day is that single day. */
export function completeRange(draft: RangeDraft): DateRange | null {
  if (draft.from === null) return null;
  return { from: draft.from, to: draft.to ?? draft.from };
}

export function inRange(day: LocalDate, draft: RangeDraft): boolean {
  if (draft.from === null) return false;
  return day >= draft.from && day <= (draft.to ?? draft.from);
}
