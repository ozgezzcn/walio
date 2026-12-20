import { createDb } from '../db/createDb';
import { migrate } from '../db/migrate';
import type { Db } from '../db/types';

import { openNodeDatabase } from './nodeSqlite';

/** Fresh, isolated in-memory database at the latest schema (tests only). */
export async function openTestDb(path = ':memory:'): Promise<Db & { close(): void }> {
  const raw = openNodeDatabase(path);
  await raw.execAsync('PRAGMA foreign_keys = ON;');
  const db = createDb(raw);
  await migrate(db);
  return Object.assign(db, { close: raw.close });
}
