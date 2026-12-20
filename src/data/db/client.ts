import { openDatabaseAsync } from 'expo-sqlite';

import { createDb } from './createDb';
import { migrate } from './migrate';
import type { Db, RawDatabase } from './types';

/** Kept after the Walio rename (D-059): renaming would orphan existing installs' data. */
export const DATABASE_NAME = 'paymobile.db';

/**
 * Opens the app database, enables foreign keys (per connection) and runs pending migrations.
 * Safe to call repeatedly: migrations are idempotent.
 */
export async function openAppDatabase(name = DATABASE_NAME): Promise<Db> {
  const raw = await openDatabaseAsync(name);
  await raw.execAsync('PRAGMA foreign_keys = ON;');
  try {
    await raw.execAsync('PRAGMA journal_mode = WAL;');
  } catch {
    // WAL is an optimisation; some backends (web OPFS) keep their default journal.
  }
  const db = createDb(raw as unknown as RawDatabase);
  await migrate(db);
  return db;
}
