# Security & Privacy

## Principles
- **Local only.** No network requests in MVP (NF-1). No analytics, crash reporting, or ads SDKs.
- **No account, no PII required.** Name is optional and stays on device.
- **Data minimization.** Only amounts, categories, dates, notes, settings.

## Controls
| Area | Control |
|---|---|
| Storage | SQLite in app sandbox. Excluded from logs. Encryption at rest = OS-level only in MVP (D-009) |
| Logs | Never log amounts, notes or names. `console.*` stripped/forbidden in release |
| Backup (P2) | Export is user-initiated via share sheet; file contains plain JSON — warn the user |
| Restore | Validate file with Zod schema + schemaVersion before replacing data; transaction |
| Reset | Double confirmation; drops all rows and settings; returns to Welcome |
| Secrets | None exist. Never add API keys or `.env` secrets; `.env*` files are git-ignored |
| Dependencies | Only libraries in `TECHNOLOGY_STACK.md`; new ones need a `DECISIONS.md` entry |
| Permissions (OS) | None required in MVP (no camera, location, contacts, notifications) |
| Store privacy labels | "Data not collected" |
| Web app storage | SQLite (WebAssembly) in the origin private file system; never in the service worker cache or `localStorage` (only the "install hint dismissed" flag is). One tab owns the database (Web Locks) |
| Web app headers | `public/_headers`: COOP/COEP (cross-origin isolation for SQLite), CSP `default-src 'self'` (+ `wasm-unsafe-eval`), `frame-ancestors 'none'`, `nosniff`, `no-referrer`, Permissions-Policy denying camera/mic/location/payment |
| Web app network | Only the app's own static files are requested; no third-party fonts, scripts or analytics. The host may log standard access data (IP, user agent) for those requests — stated in Settings and the privacy text |
| Web app data loss | Browsers can clear site data; Walio requests persistent storage and tells the user to keep JSON backups. A database that cannot open shows an error and is never reset automatically |

## Threats considered
Device loss (OS lock + sandbox; app lock is backlog), shoulder surfing (backlog: hide amounts
toggle), malicious backup file (schema validation, size limit 10 MiB in UTF-8 bytes, shared with export),
deleted expenses leaking through exported files (left out of JSON backups and CSV), injection (parameterized
SQL only — never string-concatenate values).
