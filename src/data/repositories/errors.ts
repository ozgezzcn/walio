/** Typed data-layer failures; the UI maps codes to localized text (never shows raw SQL errors). */
export type DataErrorCode =
  | 'invalid-plan'
  | 'allocation-exceeds'
  | 'plan-exists'
  | 'no-source-plan'
  | 'invalid-expense'
  | 'category-not-found'
  | 'category-archived'
  | 'category-name'
  | 'category-in-use'
  | 'expense-not-found'
  | 'already-onboarded'
  | 'invalid-backup'
  | 'past-month';

export class DataError extends Error {
  constructor(
    readonly code: DataErrorCode,
    readonly detail?: Record<string, unknown>,
  ) {
    super(code);
    this.name = 'DataError';
  }
}
