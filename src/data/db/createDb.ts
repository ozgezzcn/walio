import type { Db, RawDatabase, SqlExecutor } from './types';

/**
 * Wraps a raw connection with one serialized queue and explicit transactions.
 * Every statement (reads included) waits for the previous one to finish: the app shares a single
 * connection, so a read running while a transaction is open would see its uncommitted, partial
 * rows (e.g. a plan between "delete budgets" and "insert budgets"). Statements inside a
 * transaction use the raw executor and are not queued again.
 */
export function createDb(raw: RawDatabase): Db {
  let queue: Promise<unknown> = Promise.resolve();

  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    // Keep the chain alive after failures; callers still receive the rejection.
    queue = run.catch(() => undefined);
    return run;
  };

  const executor: SqlExecutor = {
    runAsync: (sql, params) => raw.runAsync(sql, params),
    getAllAsync: (sql, params) => raw.getAllAsync(sql, params),
    getFirstAsync: (sql, params) => raw.getFirstAsync(sql, params),
  };

  return {
    getAllAsync: (sql, params) => enqueue(() => raw.getAllAsync(sql, params)),
    getFirstAsync: (sql, params) => enqueue(() => raw.getFirstAsync(sql, params)),
    runAsync: (sql, params) => enqueue(() => raw.runAsync(sql, params)),
    execAsync: (sql) => enqueue(() => raw.execAsync(sql)),
    transaction: (work) =>
      enqueue(async () => {
        await raw.execAsync('BEGIN');
        try {
          const result = await work(executor);
          await raw.execAsync('COMMIT');
          return result;
        } catch (error) {
          // Keep the original error even if ROLLBACK itself fails.
          await raw.execAsync('ROLLBACK').catch(() => undefined);
          throw error;
        }
      }),
  };
}
