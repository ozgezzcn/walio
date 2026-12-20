# Test Strategy

## Pyramid
| Level | Tool | Scope | Target |
|---|---|---|---|
| Unit (domain) | Jest | money, parse, format, budget, calendar, schemas | 100% of formula branches; test-first |
| Integration (data) | Jest + real SQLite (`node:sqlite`, a fresh in-memory database per test, `src/data/testing`) | repositories, migrations, transactions, backup | All C* rules |
| Component | RNTL | keypad, amount input, add-expense form, category progress | Critical flows |
| Web E2E | Playwright (local Chrome) | real app on the dev web build (`test:e2e`) and the production PWA build (`test:pwa`) | Critical flows, layout, offline |
| Manual device | Expo Go / native build on Android + iOS | Motion, haptics, themes, a11y, performance | Checklist below; not yet done on a native build |

## Mandatory domain cases
From `DOMAIN_RULES.md`: parse table (valid/invalid inputs per locale), M3 max, every formula with
zero/positive/negative remaining, status thresholds at 79/80/100/101 %, calendar cases T5,
forecast gating R2, all regression scenarios §11.

## Conventions
- Files: `*.test.ts` next to source. Name tests by behavior: `it('keeps remaining negative when overspent')`.
- Money literals in tests written in minor units with comment: `75_000 // 750,00 TL`.
- No snapshot tests for screens (brittle). Snapshots allowed for pure formatters only if stable.
- Fake time with `jest.useFakeTimers().setSystemTime(...)` for "today" logic; inject `today` into
  domain functions instead of calling `new Date()` inside them.

## Commands
`npm test`, `npm run typecheck`, `npm run lint`, `npm run test:e2e`, `npm run test:pwa` (see `VISUAL_TESTING.md`).

## Manual QA checklist (per UI change)
Both themes · font scale 1.3x · screen reader pass of new screen · reduced motion on · airplane
mode · small (360 pt) and large (430 pt) widths · Android back button.
