/* Test-only adapter: real SQLite (Node's built-in `node:sqlite`) behind the RawDatabase API. */
import type { RawDatabase, SqlValue } from '../db/types';

type StatementSync = {
  run(...params: SqlValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  all(...params: SqlValue[]): unknown[];
  get(...params: SqlValue[]): unknown;
};
type DatabaseSync = { exec(sql: string): void; prepare(sql: string): StatementSync; close(): void };

/** Opens an in-memory (default) or file database. Used by Jest only, never bundled. */
export function openNodeDatabase(path = ':memory:'): RawDatabase & { close(): void } {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Node built-in, tests only
  const { DatabaseSync: Ctor } = require('node:sqlite') as { DatabaseSync: new (p: string) => DatabaseSync };
  const db = new Ctor(path);
  return {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, params) => {
      const r = db.prepare(sql).run(...params);
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    getAllAsync: async <T>(sql: string, params: SqlValue[]) => db.prepare(sql).all(...params) as T[],
    getFirstAsync: async <T>(sql: string, params: SqlValue[]) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
    close: () => db.close(),
  };
}
