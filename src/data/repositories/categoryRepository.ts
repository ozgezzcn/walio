import { categoryNameKey, validateCategoryName } from '@/domain/calculations/validation';
import type { Category, CategoryId } from '@/domain/models/budget';

import type { SqlExecutor } from '../db/types';

import { DataError } from './errors';

type CategoryRow = {
  id: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  archived_at: string | null;
};

const COLUMNS = 'id, name, icon, color, sort_order, archived_at';

function toCategory(row: CategoryRow): Category {
  return {
    id: row.id as CategoryId,
    name: row.name,
    icon: row.icon,
    color: row.color,
    sortOrder: row.sort_order,
    archivedAt: row.archived_at,
  };
}

export type NewCategory = { id: string; name: string; icon: string; color: string; sortOrder?: number };

export async function listCategories(db: SqlExecutor, options: { includeArchived?: boolean } = {}) {
  const rows = await db.getAllAsync<CategoryRow>(
    `SELECT ${COLUMNS} FROM categories ${options.includeArchived ? '' : 'WHERE archived_at IS NULL'}
     ORDER BY archived_at IS NOT NULL, sort_order, name`,
    [],
  );
  return rows.map(toCategory);
}

export async function getCategory(db: SqlExecutor, id: CategoryId): Promise<Category | null> {
  const row = await db.getFirstAsync<CategoryRow>(`SELECT ${COLUMNS} FROM categories WHERE id = ?`, [id]);
  return row ? toCategory(row) : null;
}

async function activeNames(db: SqlExecutor, exceptId?: string): Promise<string[]> {
  const rows = await db.getAllAsync<{ name: string }>(
    'SELECT name FROM categories WHERE archived_at IS NULL AND id <> ?',
    [exceptId ?? ''],
  );
  return rows.map((r) => r.name);
}

function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Creates an active category (V9). Re-sending the same id is a no-op (idempotent). */
export async function insertCategory(
  db: SqlExecutor,
  input: NewCategory,
  now = new Date(),
): Promise<CategoryId> {
  const existing = await getCategory(db, input.id as CategoryId);
  if (existing) return existing.id;
  const nameError = validateCategoryName(input.name, await activeNames(db));
  if (nameError) throw new DataError('category-name', { reason: nameError });
  const order =
    input.sortOrder ??
    ((await db.getFirstAsync<{ n: number | null }>('SELECT MAX(sort_order) AS n FROM categories', []))?.n ??
      -1) + 1;
  const stamp = now.toISOString();
  await db.runAsync(
    `INSERT INTO categories (id, name, name_key, icon, color, sort_order, archived_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    [
      input.id,
      cleanName(input.name),
      categoryNameKey(input.name),
      input.icon,
      input.color,
      order,
      stamp,
      stamp,
    ],
  );
  return input.id as CategoryId;
}

export async function updateCategory(
  db: SqlExecutor,
  id: CategoryId,
  patch: { name?: string; icon?: string; color?: string },
  now = new Date(),
): Promise<void> {
  const current = await getCategory(db, id);
  if (!current) throw new DataError('category-not-found');
  const name = patch.name ?? current.name;
  if (patch.name !== undefined) {
    const nameError = validateCategoryName(name, current.archivedAt ? [] : await activeNames(db, id));
    if (nameError) throw new DataError('category-name', { reason: nameError });
  }
  await db.runAsync(
    'UPDATE categories SET name = ?, name_key = ?, icon = ?, color = ?, updated_at = ? WHERE id = ?',
    [
      cleanName(name),
      categoryNameKey(name),
      patch.icon ?? current.icon,
      patch.color ?? current.color,
      now.toISOString(),
      id,
    ],
  );
}

/**
 * C5: a category that was ever used is archived, never deleted: its history stays readable.
 * Archiving removes it from pickers and from plans of the current and future months only;
 * past plans keep their rows (past months are never rewritten, rule 7).
 */
export async function archiveCategory(
  db: SqlExecutor,
  id: CategoryId,
  fromMonthKey: string,
  now = new Date(),
) {
  const current = await getCategory(db, id);
  if (!current) throw new DataError('category-not-found');
  if (current.archivedAt) return;
  await db.runAsync('UPDATE categories SET archived_at = ?, updated_at = ? WHERE id = ?', [
    now.toISOString(),
    now.toISOString(),
    id,
  ]);
  await db.runAsync('DELETE FROM category_budgets WHERE category_id = ? AND month_key >= ?', [
    id,
    fromMonthKey,
  ]);
}

/** Restores an archived category if its name is still free among active ones. */
export async function unarchiveCategory(db: SqlExecutor, id: CategoryId, now = new Date()) {
  const current = await getCategory(db, id);
  if (!current) throw new DataError('category-not-found');
  if (!current.archivedAt) return;
  const nameError = validateCategoryName(current.name, await activeNames(db, id));
  if (nameError) throw new DataError('category-name', { reason: nameError });
  await db.runAsync('UPDATE categories SET archived_at = NULL, updated_at = ? WHERE id = ?', [
    now.toISOString(),
    id,
  ]);
}

/** Expenses (including soft-deleted ones) that reference the category (C5). */
export async function categoryUsage(db: SqlExecutor, id: CategoryId): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM expenses WHERE category_id = ?',
    [id],
  );
  return row?.n ?? 0;
}

/** True when a plan of a month before `monthKey` gives the category a budget row (C7: history). */
export async function hasBudgetBefore(db: SqlExecutor, id: CategoryId, monthKey: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM category_budgets WHERE category_id = ? AND month_key < ?',
    [id, monthKey],
  );
  return (row?.n ?? 0) > 0;
}

/**
 * Hard delete only when nothing references it: no expense and no past plan row (past months are
 * never rewritten). Otherwise the caller archives. Run inside a transaction.
 */
export async function deleteUnusedCategory(
  db: SqlExecutor,
  id: CategoryId,
  currentMonthKey: string,
): Promise<void> {
  if ((await categoryUsage(db, id)) > 0) throw new DataError('category-in-use');
  if (await hasBudgetBefore(db, id, currentMonthKey)) throw new DataError('category-in-use');
  await db.runAsync('DELETE FROM category_budgets WHERE category_id = ?', [id]);
  await db.runAsync('DELETE FROM categories WHERE id = ?', [id]);
}
