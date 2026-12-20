import { localDayFromDate, monthKeyOfLocalDate, type LocalDay } from '@/domain/calculations/calendar';
import { normalizeNote, validateExpense } from '@/domain/calculations/validation';
import type { CategoryId, ExpenseId, ExpenseRecord, LocalDate, MonthKey } from '@/domain/models/budget';
import { toMinor, type Minor } from '@/domain/models/money';

import type { Db, SqlExecutor } from '../db/types';

import { DataError } from './errors';

type ExpenseRow = {
  id: string;
  amount_minor: number;
  category_id: string;
  spent_on: string;
  note: string | null;
  created_at: string;
  updated_at: string;
};

const COLUMNS = 'id, amount_minor, category_id, spent_on, note, created_at, updated_at';

function toRecord(row: ExpenseRow): ExpenseRecord {
  return {
    id: row.id as ExpenseId,
    amountMinor: toMinor(row.amount_minor),
    categoryId: row.category_id as CategoryId,
    spentOn: row.spent_on as LocalDate,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type ExpenseInput = {
  amountMinor: number;
  categoryId: CategoryId;
  spentOn: LocalDate;
  note?: string | null;
};

/** Note plus its folded search key (Turkish-aware lower case; SQLite's lower() is ASCII-only). */
export function noteColumns(note: string | null | undefined): [string | null, string | null] {
  const clean = normalizeNote(note);
  return [clean, clean ? clean.toLocaleLowerCase('tr') : null];
}

function assertValid(input: ExpenseInput, today: LocalDay) {
  const error = validateExpense({ ...input, today });
  if (error) throw new DataError('invalid-expense', { reason: error });
}

async function assertCategory(tx: SqlExecutor, categoryId: CategoryId, allowArchived: boolean) {
  const row = await tx.getFirstAsync<{ archived_at: string | null }>(
    'SELECT archived_at FROM categories WHERE id = ?',
    [categoryId],
  );
  if (!row) throw new DataError('category-not-found');
  // V6: new expenses only pick active categories; an existing one may keep its archived category.
  if (row.archived_at && !allowArchived) throw new DataError('category-archived');
}

export type CreateResult = 'created' | 'duplicate';

/**
 * C2: idempotent create. `id` is the client operation id; replaying it (double tap, retry after
 * an error) inserts nothing and reports `duplicate`, which callers treat as success.
 * Spending above any limit is always allowed (never blocked on behalf of the user).
 */
export async function createExpense(
  db: Db,
  id: string,
  input: ExpenseInput,
  now = new Date(),
): Promise<CreateResult> {
  assertValid(input, localDayFromDate(now));
  return db.transaction(async (tx) => {
    const existing = await tx.getFirstAsync<{ id: string }>('SELECT id FROM expenses WHERE id = ?', [id]);
    if (existing) return 'duplicate';
    await assertCategory(tx, input.categoryId, false);
    const stamp = now.toISOString();
    const result = await tx.runAsync(
      `INSERT INTO expenses (id, amount_minor, category_id, spent_on, month_key, note, note_key, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL) ON CONFLICT(id) DO NOTHING`,
      [
        id,
        input.amountMinor,
        input.categoryId,
        input.spentOn,
        monthKeyOfLocalDate(input.spentOn),
        ...noteColumns(input.note),
        stamp,
        stamp,
      ],
    );
    return result.changes === 0 ? 'duplicate' : 'created';
  });
}

/**
 * C3: one UPDATE of amount / category / date / note. Totals are derived, so moving the expense
 * to another category or month updates both sides automatically and nothing is counted twice.
 */
export async function updateExpense(
  db: Db,
  id: ExpenseId,
  input: ExpenseInput,
  now = new Date(),
): Promise<void> {
  assertValid(input, localDayFromDate(now));
  await db.transaction(async (tx) => {
    const current = await tx.getFirstAsync<{ category_id: string }>(
      'SELECT category_id FROM expenses WHERE id = ? AND deleted_at IS NULL',
      [id],
    );
    if (!current) throw new DataError('expense-not-found');
    await assertCategory(tx, input.categoryId, input.categoryId === current.category_id);
    await tx.runAsync(
      `UPDATE expenses SET amount_minor = ?, category_id = ?, spent_on = ?, month_key = ?, note = ?, note_key = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.amountMinor,
        input.categoryId,
        input.spentOn,
        monthKeyOfLocalDate(input.spentOn),
        ...noteColumns(input.note),
        now.toISOString(),
        id,
      ],
    );
  });
}

/** C4: soft delete. Returns false if it was already deleted or never existed. */
export async function deleteExpense(db: Db, id: ExpenseId, now = new Date()): Promise<boolean> {
  const r = await db.runAsync(
    'UPDATE expenses SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
    [now.toISOString(), now.toISOString(), id],
  );
  return r.changes > 0;
}

/** Undo of a delete: clears `deleted_at`. Idempotent. */
export async function restoreExpense(db: Db, id: ExpenseId, now = new Date()): Promise<boolean> {
  const r = await db.runAsync(
    'UPDATE expenses SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL',
    [now.toISOString(), id],
  );
  return r.changes > 0;
}

export async function getExpense(db: SqlExecutor, id: ExpenseId): Promise<ExpenseRecord | null> {
  const row = await db.getFirstAsync<ExpenseRow>(
    `SELECT ${COLUMNS} FROM expenses WHERE id = ? AND deleted_at IS NULL`,
    [id],
  );
  return row ? toRecord(row) : null;
}

/** Active expenses of one month, newest first (one indexed query; no N+1). */
export async function listMonthExpenses(db: SqlExecutor, monthKey: MonthKey): Promise<ExpenseRecord[]> {
  const rows = await db.getAllAsync<ExpenseRow>(
    `SELECT ${COLUMNS} FROM expenses WHERE month_key = ? AND deleted_at IS NULL ORDER BY spent_on DESC, created_at DESC`,
    [monthKey],
  );
  return rows.map(toRecord);
}

/**
 * Active expenses with spent_on in [from, to] (inclusive local dates), oldest first. Analytics
 * reads at most two short windows (≤ 6 months), indexed by spent_on via month_key.
 */
export async function listExpensesBetween(
  db: SqlExecutor,
  from: LocalDate,
  to: LocalDate,
): Promise<ExpenseRecord[]> {
  const rows = await db.getAllAsync<ExpenseRow>(
    `SELECT ${COLUMNS} FROM expenses
     WHERE month_key BETWEEN ? AND ? AND spent_on BETWEEN ? AND ? AND deleted_at IS NULL
     ORDER BY spent_on ASC, created_at ASC`,
    [from.slice(0, 7), to.slice(0, 7), from, to],
  );
  return rows.map(toRecord);
}

/** Month spending per category via SQL SUM (C1). */
export async function monthCategoryTotals(
  db: SqlExecutor,
  monthKey: MonthKey,
): Promise<Map<CategoryId, Minor>> {
  const rows = await db.getAllAsync<{ category_id: string; total: number }>(
    `SELECT category_id, SUM(amount_minor) AS total FROM expenses
     WHERE month_key = ? AND deleted_at IS NULL GROUP BY category_id`,
    [monthKey],
  );
  return new Map(rows.map((r) => [r.category_id as CategoryId, toMinor(r.total)]));
}

export type HistoryQuery = {
  text?: string;
  /** Categories whose displayed name matches `text` (resolved by the caller, e.g. translations). */
  textCategoryIds?: readonly CategoryId[];
  categoryId?: CategoryId | null;
  from?: LocalDate | null;
  to?: LocalDate | null;
  limit?: number;
  /** Keyset cursor: continue after this (spentOn, createdAt, id). */
  after?: { spentOn: string; createdAt: string; id: string } | null;
};

/**
 * History page with filters and keyset pagination on (spent_on, created_at, id), newest first.
 * Text matches the note or the category name (case-insensitive, LIKE with escaped wildcards).
 */
export async function searchExpenses(db: SqlExecutor, q: HistoryQuery = {}): Promise<ExpenseRecord[]> {
  const { where, params } = historyWhere(q);
  if (q.after) {
    where.push('(e.spent_on, e.created_at, e.id) < (?, ?, ?)');
    params.push(q.after.spentOn, q.after.createdAt, q.after.id);
  }
  const rows = await db.getAllAsync<ExpenseRow>(
    `SELECT e.id, e.amount_minor, e.category_id, e.spent_on, e.note, e.created_at, e.updated_at
     FROM expenses e JOIN categories c ON c.id = e.category_id
     WHERE ${where.join(' AND ')}
     ORDER BY e.spent_on DESC, e.created_at DESC, e.id DESC LIMIT ?`,
    [...params, q.limit ?? 50],
  );
  return rows.map(toRecord);
}

/**
 * Count and total of ALL expenses matching the history filters (not only the loaded pages),
 * summed in SQL over integer minor units. Date bounds are inclusive local dates.
 */
export async function summarizeHistory(
  db: SqlExecutor,
  q: Omit<HistoryQuery, 'after' | 'limit'> = {},
): Promise<{ count: number; totalMinor: Minor }> {
  const { where, params } = historyWhere(q);
  const row = await db.getFirstAsync<{ count: number; total: number | null }>(
    `SELECT COUNT(*) AS count, SUM(e.amount_minor) AS total
     FROM expenses e JOIN categories c ON c.id = e.category_id
     WHERE ${where.join(' AND ')}`,
    params,
  );
  return { count: row?.count ?? 0, totalMinor: toMinor(row?.total ?? 0) };
}

function historyWhere(q: Omit<HistoryQuery, 'after' | 'limit'>): {
  where: string[];
  params: (string | number)[];
} {
  const where: string[] = ['e.deleted_at IS NULL'];
  const params: (string | number)[] = [];
  const text = q.text?.trim();
  if (text) {
    const pattern = `%${text.toLocaleLowerCase('tr').replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const ids = q.textCategoryIds ?? [];
    const byId = ids.length > 0 ? ` OR e.category_id IN (${ids.map(() => '?').join(', ')})` : '';
    where.push(`(coalesce(e.note_key, '') LIKE ? ESCAPE '\\' OR c.name_key LIKE ? ESCAPE '\\'${byId})`);
    params.push(pattern, pattern, ...ids);
  }
  if (q.categoryId) {
    where.push('e.category_id = ?');
    params.push(q.categoryId);
  }
  if (q.from) {
    where.push('e.spent_on >= ?');
    params.push(q.from);
  }
  if (q.to) {
    where.push('e.spent_on <= ?');
    params.push(q.to);
  }
  return { where, params };
}
