<p align="center">
  <img src="assets/brand/walio-mark-aurora.svg" width="88" alt="Walio logo" />
</p>

<h1 align="center">walio</h1>

<p align="center"><em>Your money, in sync.</em> · <em>Paranın ritmi sende.</em></p>

<p align="center">A local-first monthly budget app for iOS, Android and the web.</p>

<p align="center">
  <a href="https://walio.kesfiyat.workers.dev"><strong>Live demo</strong></a> ·
  installable web app; data stays in your browser and it works offline after the first visit
</p>

Walio lets you set a monthly spending limit, split it into category budgets, log an expense in a
few seconds and always see what is left: for the month, for each category and for today. There
is no account and no backend. Data lives in SQLite on the device and the app works offline.

<p align="center">
  <img src="docs/media/dashboard-light.png" width="200" alt="Dashboard, Aurora (light) theme" />
  <img src="docs/media/expense-sheet-light.png" width="200" alt="Add expense sheet with the before/after preview" />
  <img src="docs/media/analysis-light.png" width="200" alt="Analysis tab" />
  <img src="docs/media/dashboard-dark.png" width="200" alt="Dashboard, Midnight (dark) theme" />
</p>

Demo video (27 s, recorded from the web build with test data):
[`docs/media/walio-motion.mp4`](docs/media/walio-motion.mp4)

## Brand

- **Name:** Walio, written as the lowercase wordmark "walio".
- **Tagline:** "Your money, in sync." (English) / "Paranın ritmi sende." (Turkish).
- **Mark:** a rounded gradient tile with an open ring (`assets/brand/`). The app icon, splash and
  web icons are generated from it by `assets/brand/generate.mjs`.
- **Themes:** **Aurora** (light, violet) and **Midnight** (dark, electric blue / cyan). They share
  one layout and component system; only design tokens differ.

## Why

Most budget apps either ask for bank access and an account, or turn into spreadsheets. The
question people ask during the month is simpler: *how much can I still spend?* Walio answers that
first, and keeps logging an expense fast enough to do it at the checkout.

## Features

- **Onboarding:** optional name and currency (TRY, USD, EUR, GBP), monthly limit, categories,
  allocation with a suggested split. The draft survives restarts.
- **Dashboard:** remaining amount for the month, daily available amount, pace against the month,
  categories that need attention first, recent expenses, month navigation.
- **Expenses:** amount keypad with exact kuruş/cent entry, category, date, note, a preview of the
  month and category after saving; edit, move to another day or month, swipe to delete with undo.
- **Budget:** monthly limit and category limits, unallocated amount, custom categories with icon
  and colour, archive / restore, copy the previous month's plan.
- **Analysis:** this month / last month / last three months; daily or weekly bars with touch
  scrubbing, category distribution, comparison with the same days of the previous period,
  month-end estimate.
- **History:** search in notes and category names, category filter, date range.
- **Settings:** theme (system / Aurora / Midnight), language (system / Turkish / English), reduced
  motion, haptics, JSON backup and restore, CSV export, reset with double confirmation.
- **Web app:** the same code as an installable, offline-capable progressive web app.

## Tech stack

| Area | Choice |
|---|---|
| Runtime | Expo SDK 58 (managed, Expo Go compatible), React Native 0.88 (New Architecture), React 19 |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Navigation | Expo Router |
| Storage | expo-sqlite (native; WebAssembly + Origin Private File System on the web) |
| State | Zustand |
| Validation | Zod (database rows, backups, drafts) |
| Motion | Reanimated 4, react-native-worklets, Gesture Handler 3, react-native-svg |
| i18n | i18next + react-i18next + expo-localization |
| Tests | Jest + React Native Testing Library, Playwright (web build, local Chrome) |

Exact versions: [`docs/TECHNOLOGY_STACK.md`](docs/TECHNOLOGY_STACK.md).

## Architecture

```
src/app/        Expo Router routes (thin)
src/features/   app-shell, onboarding, dashboard, budget, expenses, analytics, categories,
                settings, pwa, dev-preview (development only)
src/ui/         presentational components, charts, typography, animations, layout
src/theme/      design tokens and the Aurora / Midnight themes
src/store/      Zustand stores: session/UI state and orchestration of repositories
src/data/       SQLite client, migrations, repositories (the only code that runs SQL)
src/domain/     pure TypeScript: money, calendar, budget and analytics calculations
public/         web-only files: HTML template, manifest, icons, fonts, host headers
scripts/        production web build, local web host, service worker
e2e/            Playwright suites and visual baselines
```

Dependencies point one way, `app → features → ui / store → data → domain`, enforced with ESLint.
`src/domain` imports nothing from React, Expo or SQLite, so every formula is unit-tested in
isolation. More: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md); decisions are recorded in
[`docs/DECISIONS.md`](docs/DECISIONS.md).

### Money and calculations

- Amounts are **integer minor units** (kuruş / cents) with `Number.isSafeInteger` checks; user
  input is parsed from strings, never with `parseFloat`.
- Remaining amounts, daily allowance, pace and forecasts are **derived from expenses on read**
  and never stored.
- Expenses belong to a local calendar day (`YYYY-MM-DD`), so month and year boundaries, February
  and leap years behave predictably.
- All formulas and rounding rules live in one document,
  [`docs/DOMAIN_RULES.md`](docs/DOMAIN_RULES.md), with regression scenarios that the tests follow.

### Offline-first data

- One SQLite database with versioned migrations; every statement goes through one serialized
  queue, and multi-row writes run in transactions.
- Expense creation is idempotent (client-generated id, `ON CONFLICT DO NOTHING`): a double tap or
  a retry never records an expense twice.
- Deletes are soft (undo); categories that were used are archived, never removed.
- Startup is guarded: a database that does not open ends in an error screen with retry (data
  untouched), and an existing user is never sent back to onboarding.
- SQLite is the source of truth. Zustand keeps the loaded month, categories and settings as a
  cache; screens subscribe with narrow selectors.

### Motion and accessibility

Animations run on the UI thread with shared duration and spring tokens: counting amounts, ring
and bar growth, sheet springs, list enter/exit. They are interruptible, never change the displayed
financial value and switch off with reduced motion (system or in-app setting). Every control has
a role and label; amounts are announced as text; text scales up to 2.0 without clipped amounts.

## Getting started

Requirements:

- **Node.js 22.13 or newer** (the Jest suite uses `node:sqlite`; checked with Node 24.11) and npm.
- For the phone: the **Expo Go** app with SDK 58 support, on the same network as the computer.
- For the end-to-end tests: **Google Chrome** installed (Playwright uses it through
  `channel: 'chrome'`; no browser download is needed).

No environment variables, accounts or keys are required.

```bash
git clone <repository-url> walio
cd walio
npm ci
```

### Run on a phone with Expo Go

```bash
npx expo start --go
```

Scan the QR code with Expo Go (Android) or the Camera app (iOS). If the phone cannot reach the
computer on the local network, use `npx expo start --go --tunnel` (Expo CLI may offer to install
its tunnel helper the first time).

Expo Go keeps each project's data under a key made of the project slug and an anonymous id of the
computer that serves it (`~/.expo/state.json`). Data entered while the app was served by one
computer is therefore not visible when another computer serves it. To move data, use
*Settings → Create JSON backup* and restore the file in the other session.

### Run in a browser (development)

```bash
npm run web
```

### Production web build (PWA)

```bash
npm run build:web     # production build → dist/ (+ sw.js with the precache list)
npm run serve:web     # serves dist/ locally like the host (headers, SPA fallback) on :8090
npm run test:pwa      # Playwright on the production build (needs serve:web running)
```

`dist/` can be served by any static host that can send custom response headers.
`public/_headers` (Cloudflare Pages format, copied into `dist/`) sets a strict
Content-Security-Policy and cross-origin isolation. Assets that come from packages (the SQLite
WebAssembly file, Expo Router images) are written to `assets/vendor/`, never to a `node_modules`
folder, which some hosts (Cloudflare's Wrangler upload) skip; the build fails if such a path
remains.

The [live demo](https://walio.kesfiyat.workers.dev) is the same production build served by
Cloudflare Workers Static Assets: static files only, no Worker script, no backend
([`wrangler.jsonc`](wrangler.jsonc)). To publish a build to your own Cloudflare account:

```bash
npm run build:web
npx wrangler@4 deploy   # uploads dist/ as the Worker "walio"
```

How the web app behaves:

- **Install:** Chromium browsers use their own install prompt (offered after real use, from a
  dismissible notice and from Settings). On iPhone and iPad, Walio shows the Safari steps:
  Share → Add to Home Screen.
- **Offline:** a small service worker precaches every file of a build. After the first online
  visit the app opens and works without a network.
- **Updates:** a new version downloads in the background and waits; Walio shows "A new version is
  ready" and reloads once when the user taps *Update*. A failed download keeps the working version.
- **Data:** SQLite (WebAssembly) in the browser's Origin Private File System, with the same
  repositories and migrations as native. One tab owns the database at a time. Walio asks for
  persistent storage, but browsers may still clear site data, so Settings recommends regular
  JSON backups.

## Testing

| Task | Command |
|---|---|
| Type check / lint / format | `npm run typecheck` · `npm run lint` · `npm run format:check` |
| Unit and integration tests (Jest) | `npm test` (`npm run test:coverage` for coverage) |
| E2E, layout audits (dev web server, starts on :8081 if none runs) | `npm run test:e2e` |
| Visual regression | `npm run test:visual` |
| Web app on the production build | `npm run build:web`, then `npm run serve:web` and `npm run test:pwa` |
| Project health | `npm run doctor` |

- **Jest:** domain formulas with edge cases (zero, overspend, kuruş precision, month/year ends,
  leap years), repositories against a real SQLite engine (`node:sqlite`, a fresh in-memory
  database per test), migrations, backup validation, store flows and screen tests.
- **Playwright:** onboarding, budget and category management, expense flows, history filters,
  analysis, backup/restore and corrupt backups, reset; layout audits (clipping, ellipsis on
  amounts, broken words, overlap, touch targets) on 8 phone viewports × light/dark and text scale
  up to 2.0; visual baselines; offline, update, second-tab and storage-error tests on the
  production web build. Run Playwright with one worker at a time on slower machines
  (`--workers=1`). Details: [`docs/VISUAL_TESTING.md`](docs/VISUAL_TESTING.md).

Latest local results (web builds in Chrome; native behaviour is not covered by these numbers):

| Check | Result |
|---|---|
| TypeScript, ESLint, Prettier | clean |
| Jest | 448 / 448 passed |
| Playwright: layout audits, edge cases and real-app screen audit (8 viewports × 2 themes) | 322 passed |
| Playwright: user flows, acceptance and exploratory scenarios (production build) | 32 / 32 passed |
| Playwright: visual regression | 32 / 32 passed |
| Playwright: web app (PWA) on the production build | 13 / 13 passed |
| Lighthouse (production build, local server with gzip, median of 3) | accessibility 100, best practices 100, CLS 0; performance 91 desktop / 55 mobile (first visit, simulated slow 4G) |
| `expo-doctor` | 20 / 20 checks passed |

## Data and privacy

- No account, no network requests for user data, no analytics, advertising or crash-reporting
  SDKs, no runtime permission prompts.
- Everything stays in the local database. Backups (JSON) and exports (CSV) are created only when
  the user asks: on phones they go to the system share sheet, in the web app they are downloaded.
  They are not encrypted (the app says so) and never contain expenses the user deleted.
- Restores are validated; invalid, foreign, newer-format or oversized files (over 10 MiB, the
  same limit the export enforces) are refused and existing data is kept. CSV cells that could run as spreadsheet formulas are neutralised.
- The web app downloads only its own files; the host may keep standard access logs (IP address,
  browser details), as any website host does.

More: [`docs/SECURITY_PRIVACY.md`](docs/SECURITY_PRIVACY.md).

## Known limitations

- Tested on the web build and in Expo Go; no native release build has been made yet. Launcher
  icon, splash screen, haptics, frame rate and screen readers are not verified on a physical
  device.
- The web app is tested in Chrome. Safari / iOS Home Screen behaviour (storage, install, safe
  areas) still needs a check on a real iPhone; Playwright's WebKit on Windows cannot open the
  database, so it is no substitute. Safari / iOS 16.4 or later is required; private browsing in
  Safari has no persistent storage (Walio then shows that data cannot be stored).
- On Cloudflare, file names containing `[`, `]` or `@` (one route chunk and some Expo Router
  images) are answered with a redirect to their percent-encoded URL. Browsers and the service
  worker follow it; it costs one extra round trip for those files when online.
- First-visit mobile Lighthouse performance is about 55 (simulated slow 4G); the React Native Web
  framework code dominates. Later visits load from the service worker cache.
- No sync between devices, no recurring expenses, no income tracking.
- One currency per installation (chosen during onboarding). Turkish and English only.
- Some internal identifiers keep the working name `paymobile`: the Expo slug, the database file
  and the native bundle identifier. Renaming them would hide data of existing installs
  ([D-065](docs/DECISIONS.md)).

## Documentation

| Document | Content |
|---|---|
| [`PRODUCT_VISION.md`](docs/PRODUCT_VISION.md) · [`PRODUCT_REQUIREMENTS.md`](docs/PRODUCT_REQUIREMENTS.md) | Goals, principles, requirements with status |
| [`DOMAIN_RULES.md`](docs/DOMAIN_RULES.md) | Every financial formula and rounding rule |
| [`ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`DATABASE_PLAN.md`](docs/DATABASE_PLAN.md) | Layers, data model, migrations, backup format |
| [`DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) · [`MOTION_GUIDELINES.md`](docs/MOTION_GUIDELINES.md) · [`ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) | Tokens, components, motion, accessibility |
| [`TEST_STRATEGY.md`](docs/TEST_STRATEGY.md) · [`VISUAL_TESTING.md`](docs/VISUAL_TESTING.md) | How the app is tested |
| [`SECURITY_PRIVACY.md`](docs/SECURITY_PRIVACY.md) · [`STORE_PREPARATION.md`](docs/STORE_PREPARATION.md) | Privacy, store listing preparation |
| [`DECISIONS.md`](docs/DECISIONS.md) | Decision log |

## License

No license has been chosen yet; all rights reserved until one is added. Third-party components
keep their own licenses: npm packages as listed in `package-lock.json`, the Inter typeface under
the SIL Open Font License (`public/fonts/OFL.txt`).
