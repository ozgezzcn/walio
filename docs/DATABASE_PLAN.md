# Database Plan (expo-sqlite)

Rules referenced: `DOMAIN_RULES.md` (M*, C*, T*).

## Schema v1
```sql
PRAGMA foreign_keys = ON;   -- set on every connection open
PRAGMA journal_mode = WAL;

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL            -- JSON-encoded
);  -- currency, locale, theme, haptics, reducedMotion, userName, onboardingCompletedAt

CREATE TABLE categories (
  id          TEXT PRIMARY KEY,                -- UUID
  name        TEXT NOT NULL,
  icon        TEXT NOT NULL,                   -- lucide icon key
  color       TEXT NOT NULL,                   -- category palette key, not hex
  sort_order  INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT,                            -- ISO UTC, NULL = active
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE budget_months (
  month_key    TEXT PRIMARY KEY CHECK (month_key GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  limit_minor  INTEGER NOT NULL CHECK (limit_minor > 0),
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE category_budgets (
  month_key    TEXT NOT NULL REFERENCES budget_months(month_key) ON DELETE CASCADE,
  category_id  TEXT NOT NULL REFERENCES categories(id),
  limit_minor  INTEGER NOT NULL CHECK (limit_minor >= 0),
  updated_at   TEXT NOT NULL,
  PRIMARY KEY (month_key, category_id)
);

CREATE TABLE expenses (
  id           TEXT PRIMARY KEY,                -- client UUID (idempotent insert, C2)
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  category_id  TEXT NOT NULL REFERENCES categories(id),
  spent_on     TEXT NOT NULL,                   -- 'YYYY-MM-DD' local date (T2)
  month_key    TEXT NOT NULL,                   -- substr(spent_on,1,7), written by repository
  note         TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  deleted_at   TEXT                             -- soft delete (C4)
);
CREATE INDEX idx_expenses_month    ON expenses(month_key, deleted_at);
CREATE INDEX idx_expenses_month_cat ON expenses(month_key, category_id);
CREATE INDEX idx_expenses_spent_on ON expenses(spent_on DESC);
```
`month_key` is denormalized for index speed; the repository always derives it from `spent_on`
(a test asserts consistency). V4 (sum of category limits <= monthly limit) is enforced in the
domain/repository transaction, not by a trigger (clear error messages).

## Key queries
- Month totals: `SELECT category_id, SUM(amount_minor) FROM expenses WHERE month_key=? AND deleted_at IS NULL GROUP BY category_id`.
- Daily series: `... GROUP BY spent_on`.
- Recent: `ORDER BY spent_on DESC, created_at DESC LIMIT 5`.
- History page: keyset pagination on `(spent_on, created_at)`.

## Duplicate-expense protection
Rule C2 in `DOMAIN_RULES.md`. Layers, outermost first:
1. **One operation id per entry session.** The add-expense sheet generates one UUID
   (expo-crypto `randomUUID`) when it opens. Every retry of that same submit (double tap, error
   retry, re-render) reuses the **same** id; a new id is created only when a new sheet session starts.
2. **In-flight lock.** A synchronous ref flag blocks a second submit while the first is pending
   (state updates are too slow to block a double tap).
3. **Unique constraint.** `expenses.id` is the PRIMARY KEY, so a second row with the same id
   cannot exist.
4. **Idempotent insert in a transaction.**
   `INSERT INTO expenses (...) VALUES (...) ON CONFLICT(id) DO NOTHING` inside
   `withTransactionAsync`; `changes === 0` means "already saved" and is reported as success
   (not as an error) to the caller.
5. **Derived totals.** Remaining amounts are recomputed from rows (D-002), so even a replayed
   call cannot double-deduct.

Tests: same id inserted twice → one row and unchanged totals; double tap in the sheet → one
repository call; retry after a simulated failure reuses the id. The dev preview store covers the
in-memory equivalent (`previewStore.saveExpense` returns `'duplicate'`).

## Migrations
Bookkeeping table `schema_migrations(version, name, applied_at)` (not `PRAGMA user_version`:
the version row commits in the same transaction as the migration SQL). `migrate()` in
`src/data/db/migrate.ts`: each pending migration + its bookkeeping row runs in one transaction,
so a failure leaves the database at the previous version; re-running is a no-op; a database newer
than the app is refused. Append-only files `src/data/migrations/00N_name.ts` (v1 = `001_initial`).
Opened by `openAppDatabase()` (`src/data/db/client.ts`, file `paymobile.db`) at app boot from the
store, not via `SQLiteProvider`.

Schema v1 differences from the draft above: `categories.name_key` (Turkish-aware folded name)
with a partial unique index among active categories (V9); `expenses.note_key` (folded note for
search); `expenses.month_key` has a CHECK `= substr(spent_on,1,7)`; INTEGER CHECKs reject
non-integer money.

## Transactions
`createDb()` (`src/data/db/createDb.ts`) wraps the connection: every write and every explicit
`db.transaction(fn)` goes through one serialized queue (BEGIN/COMMIT/ROLLBACK on the same
connection), so concurrent saves never interleave inside another transaction. Used for onboarding
commit, plan save/copy, category create (+ plan row), reset and restore. Repositories take a
`SqlExecutor` so the same function runs inside or outside a transaction.

Tests run real SQL on Node's built-in `node:sqlite` through the same `Db` interface
(`src/data/testing`), including migration rollback and concurrent saves.

## Backup / restore
`src/data/repositories/backupRepository.ts`. File: `{ format: "walio-backup", schemaVersion,
exportedAt, appVersion, data: { settings, categories, budgetMonths, categoryBudgets, expenses } }`.
Deleted expenses are not exported (C4; `deletedAt` stays in the format, always null, so older app
versions can read new files); deleted rows in older files are skipped on restore. Export and restore
share one size limit, `MAX_BACKUP_BYTES` (10 MiB, counted in UTF-8 bytes): export refuses a file
restore could not read back, and the picker and `parseBackup` refuse larger files before parsing.
Restore: JSON parse → Zod schema (integer money, local dates, month keys) → schema version must
be ≤ the app's → integrity checks (duplicate ids/names/months, dangling references, Σ category
limits ≤ monthly limit) → preview shown to the user → one transaction deletes everything and
inserts the backup (any failure rolls back; restoring the same file twice gives the same data, no
duplicates). The file is **not encrypted**; the UI says so, and that deleted expenses are not included. CSV export: active expenses only,
RFC 4180 quoting, formula-injection guard (`'` prefix), CRLF, UTF-8 BOM added by the UI.

## Encryption
Not in MVP (decision D-009). Data lives in app sandbox. SQLCipher considered for a later release;
if adopted, verify with `PRAGMA cipher_version` (silent failure otherwise).
