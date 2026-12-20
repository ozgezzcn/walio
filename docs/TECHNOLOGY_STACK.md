# Technology Stack

Packages are installed with `npx expo install` (SDK-compatible pins) and locked in
`package-lock.json`. Versions below are the ones resolved by `npm ci` (December 2026).
Development machine used for the recorded checks: Node.js 24.11.1, npm 11.6.2, Windows.

## Baseline
- **Expo SDK 58** (managed workflow, no `ios/` or `android/` folders in the repository).
- React Native **0.88.2** (New Architecture, mandatory since SDK 55), React **19.3.0**,
  TypeScript **6.0.3** (`strict`, `noUncheckedIndexedAccess`).
- **Expo Go is the development runtime** (D-018): every native module used is part of Expo Go
  for SDK 58, so no development build is needed. The phone's Expo Go must support SDK 58.
- React Compiler (`experiments.reactCompiler`) and typed routes (`experiments.typedRoutes`) on.
- Web: the same code is exported as an installable offline web app (D-063, D-064).

## Runtime libraries
| Library | Version | Responsibility |
|---|---|---|
| expo / expo-router | 58.1.4 / 58.1.1 | Runtime, config (`app.config.ts`), file routes under `src/app` |
| react-native-reanimated / react-native-worklets | 4.7.1 / 0.13.3 | UI-thread animation |
| react-native-gesture-handler | 3.3.0 | Sheet and swipe gestures |
| react-native-svg | 15.16.0 | Ring, charts, Lucide icons, brand mark |
| expo-sqlite | 58.0.19 | Local database (native; WebAssembly + OPFS on the web) |
| zustand | 5.1.0 | Session / UI state, cache of the loaded month |
| zod | 4.6.7 | Validation of database rows, backups, drafts (jitless on the web, CSP) |
| i18next / react-i18next / expo-localization | 27.2.13 / 18.0.3 / 58.0.5 | Turkish / English |
| expo-font + @expo-google-fonts/inter | 58.0.12 / 0.4.3 | Inter 400/500/600/700 (SIL OFL) |
| expo-haptics | 58.0.8 | Haptic feedback (respects the setting; none on the web) |
| expo-crypto | 58.0.9 | `randomUUID()` for client-side ids |
| expo-file-system / expo-sharing / expo-document-picker | 58.0.18 / 58.0.24 / 58.0.5 | Backup and CSV export, restore |
| lucide-react-native | 1.92.0 | Icons (per-icon imports) |
| react-native-safe-area-context / react-native-screens | 5.11.1 / 4.31.0 | Safe areas, native stack |
| react-native-web / react-dom | 0.21.4 / 19.3.0 | Web build |
| expo-constants, expo-linking, expo-splash-screen, expo-status-bar, expo-system-ui | 58.x | App shell (some are required peers of Expo Router) |

## Development tools
| Tool | Version | Use |
|---|---|---|
| jest / jest-expo / @testing-library/react-native | 30.5.2 / 58.0.17 / 14.1.1 | Unit, integration and screen tests; real SQLite through `node:sqlite` |
| @playwright/test | 1.66.0 | Web E2E, layout audits, visual baselines, PWA tests; uses the installed Google Chrome (`channel: 'chrome'`) |
| eslint / eslint-config-expo / eslint-config-prettier / prettier | 9.39.5 / 58.0.4 / 10.x / 3.10.3 | Lint (layer import rules) and format |

## Not used
Redux, React Query (no server), MMKV / AsyncStorage for business data, chart libraries (charts
are drawn with react-native-svg), `@gorhom/bottom-sheet` (custom sheet, D-019), analytics or crash
SDKs, Firebase, EAS cloud builds, any paid service.

## Known issues
- `npm audit` reports moderate advisories in transitive dependencies of Expo / React Native
  tooling. `npm audit fix --force` would break the SDK pins; re-check with each Expo patch.
- Playwright's WebKit on Windows cannot run the web database (no OPFS sync access handles in
  that port); Safari has to be checked on Apple hardware (D-064).
