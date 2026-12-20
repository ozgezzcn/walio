# Product Requirements

Priorities as planned for the first release: **P0** = required · **P1** = include if possible ·
**P2** = later. Status is the state of the code, checked on the web build and in Expo Go
(see `README.md` → Known limitations for what is not verified on devices). IDs are referenced
from code and tests. Financial behaviour is defined in `DOMAIN_RULES.md`; this file defines
*what*, not formulas.

## Onboarding
| ID | Requirement | P | Status |
|---|---|---|---|
| ON-1 | Welcome screen with value proposition and "Start" | P0 | Done |
| ON-2 | Optional name input (skippable) | P1 | Done |
| ON-3 | Currency selection (TRY default from locale; TRY/USD/EUR/GBP) | P0 | Done |
| ON-4 | Monthly spending limit entry via custom keypad | P0 | Done |
| ON-5 | Choose categories (eight preselected starters) | P0 | Done |
| ON-6 | Set category budgets; live unallocated amount; V4 enforced | P0 | Done (with suggested split) |
| ON-7 | Plan summary before finishing | P0 | Done (success screen) |
| ON-8 | Onboarding creates the plan for the current month in one transaction | P0 | Done |

## Dashboard
| ID | Requirement | P | Status |
|---|---|---|---|
| DA-1 | Month selector (previous/next; current month default) | P0 | Done |
| DA-2 | Monthly budget, total spent, remaining | P0 | Done |
| DA-3 | Animated budget progress | P0 | Done (progress bar and ring) |
| DA-4 | Daily available amount (current month) | P0 | Done |
| DA-5 | Category progress list, categories that need attention first | P0 | Done |
| DA-6 | Recent expenses | P0 | Done |
| DA-7 | Quick add button (thumb zone) | P0 | Done |
| DA-8 | Over-budget warnings (month and category) | P0 | Done |
| DA-9 | Empty month: copy last plan / create plan | P0 | Done |

## Budget management
| ID | Requirement | P | Status |
|---|---|---|---|
| BU-1 | Create monthly budget (onboarding / empty month) | P0 | Done |
| BU-2 | Edit monthly limit (V2, V5) | P0 | Done |
| BU-3 | Add category | P0 | Done |
| BU-4 | Edit category (name, limit) | P0 | Done |
| BU-5 | Archive category (C5) and restore | P0 | Done |
| BU-6 | Choose category color and icon (curated set) | P1 | Done |
| BU-7 | Set category limit | P0 | Done |
| BU-8 | Show unallocated budget | P0 | Done |
| BU-9 | Copy previous month's plan | P0 | Done |

## Expenses
| ID | Requirement | P | Status |
|---|---|---|---|
| EX-1 | Quick add sheet reachable from every main tab | P0 | Done |
| EX-2 | Custom numeric keypad (locale-safe, no OS keyboard jump) | P0 | Done |
| EX-3 | Category selection (chips, recently used first) | P0 | Done |
| EX-4 | Amount entry (DOMAIN_RULES §3) | P0 | Done |
| EX-5 | Date selection (default today) | P0 | Done |
| EX-6 | Optional note | P0 | Done |
| EX-7 | Pre-save preview: month and category remaining after save | P0 | Done |
| EX-8 | Edit expense (including moving it to another day or month) | P0 | Done |
| EX-9 | Delete expense | P0 | Done |
| EX-10 | Undo delete (snackbar) | P0 | Done |
| EX-11 | Success feedback (checkmark + haptic) | P1 | Done |

## History
| ID | Requirement | P | Status |
|---|---|---|---|
| HI-1 | Expenses grouped by date with daily totals | P0 | Done |
| HI-2 | Swipe actions (delete) with accessible alternatives | P0 | Done |
| HI-3 | Search by note / category | P1 | Done |
| HI-4 | Category filter | P1 | Done |
| HI-5 | Date range filter | P2 | Done |

## Analysis
| ID | Requirement | P | Status |
|---|---|---|---|
| AN-1 | Category spending distribution (donut + list, largest first) | P1 | Done |
| AN-2 | Spending chart (daily or weekly bars) | P1 | Done |
| AN-3 | Average daily expense | P1 | Done |
| AN-4 | Top category | P1 | Done (first row of the distribution) |
| AN-5 | Month-end forecast (R2 rules) | P1 | Done |
| AN-6 | Comparison with the previous period | P2 | Done |
| AN-7 | Touch / drag scrubbing on the chart | P2 | Done |

## Settings
| ID | Requirement | P | Status |
|---|---|---|---|
| SE-1 | Theme: System / Aurora (light) / Midnight (dark) | P0 | Done |
| SE-2 | Language: System / Türkçe / English | P1 | Done |
| SE-3 | Currency read-only once data exists; change only via full reset (M5, D-022) | P1 | Done |
| SE-4 | Haptics on/off | P0 | Done |
| SE-5 | Reduced motion: System / On / Off | P0 | Done |
| SE-6 | Local backup / restore (JSON) and CSV export | P2 | Done |
| SE-7 | Reset all data (double confirmation) | P0 | Done |

## Non-functional
| ID | Requirement | P | Status |
|---|---|---|---|
| NF-1 | Fully offline; no network calls for data | P0 | Done |
| NF-2 | Android + iOS; portrait phones 320–430 pt wide (web: any width) | P0 | Done on web and Expo Go; native builds not made |
| NF-3 | 60 FPS target for animations | P0 | Not measured on a device |
| NF-4 | WCAG 2.2 AA contrast; screen reader labels; 44 pt min touch targets | P0 | Automated checks pass; screen reader pass on a device open |
| NF-5 | Turkish and English strings externalized | P0 | Done |
| NF-6 | No analytics / tracking SDKs | P0 | Done |

## Not planned
Cloud sync, authentication, shared family budgets, subscription tracking, installment tracking,
receipt OCR, AI insights, voice entry, home screen widgets, premium subscription, bank integration.
