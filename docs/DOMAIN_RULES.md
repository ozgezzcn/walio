# Domain Rules — Single Source of Truth

Every financial behavior in Walio is defined here. Code and tests refer to
this file instead of restating it. Changing a rule here requires an entry in `DECISIONS.md`.

## 1. Glossary

| Term | Meaning |
|---|---|
| `amountMinor` | Integer amount in the currency's minor unit (TRY → kuruş). `75000` = 750,00 TL |
| Month key | Local calendar month `YYYY-MM` (e.g. `2026-12`) |
| Local date | Local calendar date `YYYY-MM-DD`, the date the user says the expense happened |
| Budget plan | Monthly limit + category limits for one month key |
| Category | Global entity (name, icon, color). Can be active or archived |
| Category budget | A category's limit inside one month's plan |
| Unallocated | Part of the monthly limit not assigned to any category |

## 2. Money representation

- **M1** All persisted and computed money values are integers in minor units. Type alias
  `type Minor = number` with a branded helper; every constructor asserts `Number.isSafeInteger`.
- **M2** No floating point arithmetic on money. `+ - *` on integers only; division only through
  the named helpers in §6 which specify rounding.
- **M3** Max accepted single amount: `99_999_999_999` minor (999.999.999,99). Rejects larger input.
- **M4** Currency minor-unit exponent comes from a table, not hard-coded `100`. MVP currencies:
  TRY, USD, EUR, GBP (all exponent 2). The table supports exponent 0 (e.g. JPY) for later.
- **M5** One currency per installation (chosen in onboarding). Once any financial data exists
  (a monthly plan or an expense) the currency is **locked**: it is shown read-only and can be
  changed only by resetting all data. No relabelling and no FX conversion in MVP (D-022,
  supersedes D-012). Multi-currency is P2.
- **M6** Visual-only ratios (progress 0..1, chart geometry) may be floats. They are never
  persisted and never fed back into money arithmetic.

## 3. Parsing and formatting

- **P1** Input is a string. Never `parseFloat`/`Number()` a user money string.
- **P2** The custom keypad emits canonical tokens (digits + one decimal separator), so keypad
  input is unambiguous. Text-field input (if any) accepts the locale decimal separator and
  also `.`/`,` when unambiguous; grouping separators are stripped only per locale.
- **P3** At most `exponent` fraction digits. `"12,5"` → `1250`; `"12,505"` → rejected.
- **P4** Reject (after trimming outer whitespace): empty, only separator, multiple separators,
  signs, letters, exponent notation, internal whitespace, values > M3.
- **P5** Formatting uses `Intl.NumberFormat(locale, { style: 'currency', currency })` on the
  integer split into major/minor via integer ops — the formatter receives an exact decimal string
  or integer division result, never a float produced by money arithmetic.
- **P6** Display rounding never changes stored values. Percentages for display use per-mille
  `floor(spent * 1000 / limit)` shown with one decimal (TR `%51,9`, EN `51.9%`). Floor means a
  boundary is never reached early (99,96 % shows `%99,9`). Overspent shows the true value
  (`%103,2`) together with the over state. Spending > 0 but < 0,1 % shows `<%0,1`. Visual progress
  (ring, bars) uses the same per-mille value / 1000 (M6). Integer `floor(spent * 100 / limit)`
  remains for status thresholds and accessibility values.
- **P6a** Over-limit share (D-056): `floor((spent − limit) × 1000 / limit)` per-mille, shown as
  "aşıldı" (10.450 of 10.000 → `%4,5 aşıldı`). Used share and over share are different numbers and
  never swapped; 0 without a limit; an over amount below 0,1 % reads `<%0,1`.

## 4. Validation rules

| ID | Rule | Error behavior |
|---|---|---|
| V1 | Expense `amountMinor > 0` | Submit disabled; inline message |
| V2 | Monthly limit `> 0` | Inline message |
| V3 | Category limit `>= 0` (0 = tracked without budget) | Inline message |
| V4 | `Sum(category limits) <= monthly limit` | Block save; show exceeding amount |
| V5 | Lowering monthly limit below `Sum(category limits)` | Block; suggest reducing categories |
| V6 | Expense must reference an existing category (active, or archived for already-saved expenses) | New expenses only pick active categories |
| V7 | Expense date `<= today` (local). Future dates rejected in MVP | Date picker max = today |
| V8 | Note optional, trimmed, max 120 chars | Counter |
| V9 | Category name 1–24 chars, unique among active categories (case-insensitive) | Inline |

Spending is **never** blocked by limits: expenses may exceed a category or the monthly limit.

## 5. Core formulas

For a month key `m`, with `E(m)` = non-deleted expenses whose local date is in `m`:

```
MonthlySpent(m)        = Σ amountMinor over E(m)
MonthlyRemaining(m)    = MonthlyLimit(m) − MonthlySpent(m)                 // may be negative
CategorySpent(m,c)     = Σ amountMinor over E(m) where category = c
CategoryRemaining(m,c) = CategoryLimit(m,c) − CategorySpent(m,c)           // may be negative
Unallocated(m)         = MonthlyLimit(m) − Σ CategoryLimit(m,·)            // >= 0 by V4
```

Example (spec): limit 4.000.000, market limit 800.000, market expense 75.000 →
monthly remaining 3.925.000 (39.250 TL), market remaining 725.000 (7.250 TL).

**Expenses in a category without a budget row in month m** (e.g. category created after the
plan): counted in `MonthlySpent`, shown under the category with limit 0 (overspent state).

## 6. Derived metrics and rounding

All divisions are integer divisions with explicit rounding. `floor` on non-negative values.

```
DaysInMonth(m)            from calendar arithmetic (leap-year aware)
RemainingDaysInclToday    current month: DaysInMonth − today.day + 1   (>= 1, never 0)
DailyAvailable(m)         current month only:
                          floor( max(0, MonthlyRemaining) / RemainingDaysInclToday )
ElapsedDays(m)            current month: today.day ; past month: DaysInMonth ; future: 0
AverageDailyExpense(m)    floor( MonthlySpent / ElapsedDays )      only if ElapsedDays > 0
ExpenseForecast(m)        floor( MonthlySpent * DaysInMonth / ElapsedDays )
```

- **R1** `DailyAvailable` is shown only for the current month. Past months show final result;
  future months show `floor(MonthlyLimit / DaysInMonth)` labelled "planned per day".
- **R2** Forecast multiplies before dividing (more precise than `Average * Days`; equal when
  divisible). It is shown only when `ElapsedDays >= 3` **and** at least one expense exists;
  otherwise "not enough data yet". Past months show actual total, not a forecast.
- **R3** Overflow guard: `MonthlySpent * DaysInMonth` must stay safe-integer; with M3 limits and
  realistic counts it does, but the helper asserts it.
- **R4** Category share of spending (analytics): integer percent `floor(c * 100 / total)`; the
  chart may use float ratios (M6). Remainder from flooring is not redistributed in labels; the
  legend shows amounts, which are exact.
- **R5** Division by zero is impossible by construction (guards above); helpers still assert.
- **R6** First budget month (D-054): the amount entered in onboarding is the budget
  for today and the rest of that month — **no proration**; `DailyAvailable` already divides by
  `RemainingDaysInclToday` (16 Dec, 40.000 → 16 days → 2.500). The start day is stored as
  `firstPlanStartedOn`. In that month `FirstDay = min(day(firstPlanStartedOn), day of the
  earliest expense in the month)` (1 for every other month and for installs without the
  setting), `TrackedElapsed = ElapsedDays − (FirstDay − 1)`; `AverageDaily = floor(Spent /
  TrackedElapsed)`; `Forecast = floor(Spent × (DaysInMonth − FirstDay + 1) / TrackedElapsed)`,
  shown when `TrackedElapsed >= 3` (R2). Plans of earlier months are never rewritten.
- **R7** Pace statement (current month only, `budgetPace`): over (`Spent > Limit`, with the
  amount) → exact → near the limit (`Spent × 100 >= Limit × 80`, §10) are facts and always
  stated. Otherwise, only with ≥ 1 expense and `TrackedElapsed >= 3`: `Planned =
  floor(Limit × TrackedElapsed / TrackedDays)`; "ahead" when `Spent × TrackedDays × 100 >
  Limit × TrackedElapsed × 110` (more than 10 % above the even plan), else "on track". Nothing is
  said for past/future months or without a limit. Integer comparisons only.
- **R8** Period analytics (D-057, `period.ts`). Periods: this month (span = whole month, observed
  up to today), last month (full), last 3 months (1st of month−2 … today, weekly Monday-first
  buckets). Observed days start at the R6 tracking start (start date, or an earlier expense of that
  month). Average = `floor(Total / ObservedDays)`. Comparison window = the observed days shifted
  1 (or 3) months, same day numbers clamped to month length, a month end stays a month end
  (1–15 Dec ↔ 1–15 Nov; never a running month vs a full one). It is shown only when that window
  was fully tracked and its total > 0; change = integer percent (`changePercent`). Future and
  untracked days are not zero-spending days (no bar, not selectable). Category split = real
  spending incl. archived categories, share per-mille floor (P6). Insights (max 3): category
  ≥ 80 % of its limit (running month), biggest category change vs the comparable window, peak
  day/week (only with ≥ 2 spending buckets). Forecast only for the running month (R2/R6).
  Chart default range (`chartRange`): first to last observed bucket, widened to ≥ 7 slots (forward,
  or backward at the span end); the extra slots stay future/untracked, never zero spending.

## 7. Calendar and time

- **T1** Month boundaries follow the **device local calendar** (Gregorian in MVP). Month key and
  local date are computed from local components, never from UTC ISO strings.
- **T2** `spentOn` is stored as `YYYY-MM-DD` text. `createdAt/updatedAt` are UTC ISO for ordering
  and audit only.
- **T3** Timezone change or travel does not move existing expenses between days or months.
- **T4** "Today" is re-evaluated when the app returns to foreground (midnight / month rollover).
- **T5** Tests must cover: Jan 31, Feb 28 (2026, 2027), Feb 29 (2028), Apr 30, Dec 31 → Jan 1,
  last day of month at 23:59 local, first day of month.

## 8. Consistency rules

- **C1** Remaining values are derived on read (SQL `SUM`), never stored or incremented.
  Therefore an expense can't be "deducted twice": there is nothing to deduct.
- **C2** Idempotent create: the client generates the expense UUID before submit; insert of an
  existing id is a no-op. The submit button locks while a save is in flight (double-submit guard).
- **C3** Edit = single `UPDATE` of amount/category/date/note in a transaction. Because totals are
  derived, editing the amount, moving category, or moving the date to another month
  automatically updates both the old and the new month/category.
  The pre-save preview (`previewExpenseChange`) summarizes the month before and after the write
  with the same `summarizeMonth`: an edit replaces the old expense (new remaining = current
  remaining + old − new, never subtracted twice); a category move restores the old category; a
  date leaving the month gives the month its money back. Limits never block a save (§10).
- **C4** Delete = soft delete (`deletedAt` set), confirmed by a second tap in the expense sheet.
  Undo (5 s snackbar) clears `deletedAt`. Deleting an already deleted expense changes nothing.
  Soft-deleted rows are excluded everywhere and may be purged after 30 days (P2).
- **C5** Categories with any expense (including soft-deleted) are archived, not deleted. Archived
  categories: hidden from pickers and new plans; still shown in history and in past months.
  A category with zero expenses may be hard-deleted.
- **C6** Past-month plans are editable only by explicit user action; copying a plan never
  overwrites an existing plan.
- **C7** Multi-row writes (onboarding plan, plan copy, plan edit) run in one transaction.

## 9. Monthly plans

- **B1** A plan exists per month key. Months without a plan show spending, no limits, and a CTA:
  "Copy last month's plan" (one tap) or "Create plan".
- **B2** Copy = monthly limit + limits of categories still active. Archived categories are skipped.
- **B3** Onboarding creates the plan for the current month.

## 10. Status thresholds (UI semantics)

| State | Condition (per month or category) |
|---|---|
| Healthy | spent < 80% of limit |
| Warning | 80% <= spent <= 100% |
| Over | spent > limit (remaining < 0) |
| Unbudgeted | limit = 0 and spent > 0 |

Percent compare uses integers: `spent * 100 >= limit * 80`.

## 11. Regression scenarios (must stay green)

1. Spec example 40.000 / 8.000 / 750 produces 39.250 / 7.250.
2. Edit 750 → 1.000 TL: monthly remaining 39.000, market 7.000.
3. Move expense Market → Transport: market back to 8.000, transport reduced.
4. Move expense date Dec 31 → Jan 1: December total down, January up.
5. Delete then undo: totals identical to before delete.
6. Double tap save: exactly one row.
7. Overspend category by 1 kuruş: remaining `-1`, state Over, monthly still correct.
8. `0,1 + 0,2` entered as two expenses equals exactly `30` minor.
9. Daily available on last day of month = max(0, remaining).
10. Forecast hidden on day 1–2; correct on day 3.
