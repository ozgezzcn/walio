# Product Vision

## Problem
People set a monthly budget in their head (or a spreadsheet) and lose track within days.
Existing apps either push bank sync and accounts first, or bury the one number that matters —
"how much can I still spend?" — under dashboards.

## Vision
Walio answers three questions in under two seconds, offline, without an account:
1. How much do I have left this month?
2. How much is left in this category?
3. How much can I spend today?

And it lets the user log an expense in **under 5 seconds** (open → amount → category → save).

## Target user
Individuals in Türkiye first (TRY, Turkish UI), English second. Salary-based monthly budgeting,
cash and card spending entered manually. Privacy-conscious; does not want to connect a bank.

## Product principles
1. **Remaining first.** The hero of every money screen is what is left, not what was spent.
2. **Seconds, not minutes.** Quick add is reachable with one thumb from every main tab.
3. **Truthful numbers.** Integer money, derived totals, overspend shown honestly (negative is allowed).
4. **Calm premium.** Soft minimalism, few cards, strong hierarchy, purposeful motion.
5. **Private by default.** Local-only data, no tracking, no account.
6. **Offline always.** Every MVP feature works in airplane mode.

## Success criteria (MVP)
- Onboarding completed in < 60 s with defaults.
- Add expense in <= 3 taps after entering the amount.
- Dashboard renders cached values in < 500 ms on a mid-range Android device (target; not yet
  measured on a device).
- Animations hold 60 FPS on a mid-range device during dashboard entrance and chart scrubbing.
- Zero financial calculation defects in the regression suite (`DOMAIN_RULES.md` §11).

## Out of scope (future)
Cloud sync, authentication, shared/family budgets, subscriptions,
installments, receipt OCR, AI insights, voice entry, widgets, premium subscription, bank integration.

## Differentiation (original, not copied)
- "Three numbers" hero: remaining month / today / selected category, animated as one unit.
- Before-you-save preview: the add-expense sheet shows the after-state of both the month and
  the category before confirming (no competitor reviewed shows both at entry time).
- Two moods, one system: Aurora and Midnight share layout; only tokens differ.
