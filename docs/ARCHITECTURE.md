# Architecture

Pragmatic Clean Architecture sized for a small local-first app: strict separation where bugs are expensive
(money math, persistence), minimal ceremony elsewhere. No DI container, no use-case class per
action, no repository interfaces unless a second implementation exists (cloud sync later).

## 1. Layers
Folders are created only when code needs them — no empty folders (D-026).
```
src/
  app/                        Expo Router routes. Thin: compose feature screens.
    _layout.tsx               Providers: GestureHandlerRoot → SafeArea → Theme; fonts, splash, ErrorBoundary
    index.tsx, settings.tsx, category/[id].tsx   The real app (AppRoot, settings, category detail)
    preview.tsx, gallery.tsx  DEV-ONLY mock-data preview and component gallery (redirect in production)
  domain/                     PURE TypeScript. No React, RN, Expo, SQLite, Zustand imports.
    models/                   money.ts (Minor, toMinor, divFloor, currencies), budget.ts (types, branded ids)
    calculations/             parseAmount, formatMoney, budget, calendar, period analytics, allocation …
  data/                       Only layer that talks to SQLite: db/ (client, queue, migrate, tabLock),
                              migrations/, repositories/
  store/                      Zustand: appStore (cache + orchestration), settingsStore, pwaStore (web)
  features/<feature>/         Screens + feature components/hooks
    app-shell/  onboarding/  dashboard/  budget/  expenses/  analytics/  categories/  settings/
    pwa/                      Web app only (D-063): service worker, install/update notices; native stubs
    dev-preview/              DEV-ONLY preview + mock data (used by the layout/visual suites)
  ui/                         Presentational design system (no store/data access)
    components/  typography/  charts/  animations/  feedback/  layout/
  theme/                      tokens/, themes/ (Aurora, Midnight), providers/ (ThemeProvider, useAppViewport)
  hooks/                      Cross-feature hooks (useCategories, useMoneyFormat, useReducedMotionPreference …)
  utils/                      fileTransfer.ts, haptics.ts, ids.ts (platform helpers)
  i18n/                       i18next setup + locales/{tr,en}.json
public/                       Web only: HTML template, manifest, icons, fonts (WOFF2), _headers (copied into the build)
scripts/                      build-web.mjs (production web build + sw.js), serve-web.mjs (local host), sw.js,
                              metro/ (Metro resolver stand-ins; web-export asset path plugin, D-067)
assets/                       brand/ (SVG sources + generate.mjs), images/ (icons, splash)
```

## 2. Dependency rule
`app → features → (ui, theme, store, hooks) → data → domain`. Allowed: `features → domain` (pure helpers); `ui → theme`.
Forbidden: `domain → anything`, `ui → store/data` (UI primitives are presentational),
`data → store/features/ui/theme`. Enforced by ESLint `no-restricted-imports` per folder (`eslint.config.js`).

Platform-specific modules use Metro's `.web.ts(x)` suffix with a native stub of the same name, so
web-only code (service worker, install prompt, browser storage APIs) never enters the native bundle.

## 3. Data flow
1. Screen hook (e.g. `useDashboard(month)`) asks a store/selector for data.
2. Store action calls repository → SQL aggregates (`SUM ... GROUP BY category`) → domain mapper.
3. Domain functions compute derived metrics (daily available, status, forecast) — pure + tested.
4. After a write, the store invalidates affected month keys and re-queries (cheap: one month of
   rows). No optimistic money math in the UI; preview in the add sheet uses domain functions on
   already-loaded aggregates and is labelled as a preview.

## 4. State ownership
| State | Owner |
|---|---|
| Persistent business data | SQLite (source of truth) |
| Loaded month aggregates, selected month | Zustand `budgetStore` (cache, re-derivable) |
| Settings (theme, haptics, motion, language) | SQLite `settings` table, mirrored in `settingsStore` |
| Form state | React Hook Form + Zod resolver (local to form) |
| Onboarding draft | `onboardingStore` (memory only until Finish) |
| Animation state | Reanimated shared values (never in Zustand) |

## 5. Error handling
Repositories throw typed `DataError`; stores catch, keep last good data, expose `error` for a
non-blocking banner. Domain functions throw `DomainError` only for programmer errors (invariant
violations); user input errors are Zod/parse results, not exceptions.

## 6. Navigation
Expo Router: root `_layout` decides onboarding vs tabs from `settings.onboardingCompletedAt`.
Tabs: home, history, insights, budget. Add/Edit expense uses the custom Reanimated bottom sheet
(`src/ui/layout/BottomSheet.tsx`, D-019).

## 7. Future: cloud sync
UUID primary keys, `updatedAt` on every row and soft deletes
make a later ASP.NET Core Web API sync possible (last-write-wins per row). Nothing
sync-related is built in MVP.
