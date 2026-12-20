/** Values bound to `?` placeholders. Only primitives: every query is parameterized. */
export type SqlValue = string | number | null;

export type RunResult = { changes: number; lastInsertRowId: number };

/**
 * The subset of expo-sqlite's `SQLiteDatabase` the data layer uses. Keeping it this small lets
 * Jest run the real repositories and migrations on Node's built-in SQLite (`node:sqlite`).
 */
export type RawDatabase = {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: SqlValue[]): Promise<RunResult>;
  getAllAsync<T>(source: string, params: SqlValue[]): Promise<T[]>;
  getFirstAsync<T>(source: string, params: SqlValue[]): Promise<T | null>;
};

/** Executor handed to repositories: plain queries, or the same calls inside a transaction. */
export type SqlExecutor = Pick<RawDatabase, 'runAsync' | 'getAllAsync' | 'getFirstAsync'>;

export type Db = SqlExecutor & {
  /**
   * Runs `work` in one BEGIN … COMMIT, rolling back on any error. Writes are serialized through
   * one queue, so two concurrent saves can never interleave inside each other's transaction
   * (expo-sqlite's `withTransactionAsync` does not guarantee that on a shared connection).
   */
  transaction<T>(work: (tx: SqlExecutor) => Promise<T>): Promise<T>;
  /** Raw multi-statement SQL (migrations only). */
  execAsync(source: string): Promise<void>;
};
