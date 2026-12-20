import { MIGRATIONS } from '../migrations';
import type { Migration } from '../migrations/types';

import type { Db } from './types';

export class MigrationError extends Error {
  constructor(
    readonly version: number,
    cause: unknown,
  ) {
    super(`Migration ${version} failed: ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = 'MigrationError';
  }
}

const BOOKKEEPING = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version    INTEGER PRIMARY KEY NOT NULL,
  name       TEXT NOT NULL,
  applied_at TEXT NOT NULL
);`;

export async function currentSchemaVersion(db: Db): Promise<number> {
  const row = await db.getFirstAsync<{ v: number | null }>(
    'SELECT MAX(version) AS v FROM schema_migrations',
    [],
  );
  return row?.v ?? 0;
}

/**
 * Applies pending migrations in order. Each one runs in its own transaction together with its
 * bookkeeping row, so a failure rolls that migration back completely and leaves the database at
 * the previous version (never half-migrated). Running again is a no-op (idempotent init).
 * A database newer than the app (downgrade) is refused instead of being touched.
 */
export async function migrate(db: Db, migrations: readonly Migration[] = MIGRATIONS): Promise<number> {
  await db.execAsync(BOOKKEEPING);
  const current = await currentSchemaVersion(db);
  const latest = migrations[migrations.length - 1]?.version ?? 0;
  if (current > latest) throw new MigrationError(current, 'database is newer than this app version');

  for (const migration of migrations) {
    if (migration.version <= current) continue;
    try {
      await db.transaction(async (tx) => {
        for (const statement of splitStatements(migration.sql)) await tx.runAsync(statement, []);
        await tx.runAsync('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [
          migration.version,
          migration.name,
          new Date().toISOString(),
        ]);
      });
    } catch (error) {
      throw new MigrationError(migration.version, error);
    }
  }
  return currentSchemaVersion(db);
}

/** Splits migration SQL on top-level semicolons (no triggers/strings with `;` in our schema). */
export function splitStatements(sql: string): string[] {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
