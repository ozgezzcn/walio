import { validatePlan } from '@/domain/calculations/validation';
import type { CategoryBudget, CategoryId, MonthKey, MonthlyPlan } from '@/domain/models/budget';
import { toMinor, type CurrencyCode } from '@/domain/models/money';

import type { Db, SqlExecutor } from '../db/types';

import { DataError } from './errors';

export type StoredPlan = MonthlyPlan & { currency: CurrencyCode };

export async function getPlan(db: SqlExecutor, monthKey: MonthKey): Promise<StoredPlan | null> {
  const month = await db.getFirstAsync<{ limit_minor: number; currency: CurrencyCode }>(
    'SELECT limit_minor, currency FROM budget_months WHERE month_key = ?',
    [monthKey],
  );
  if (!month) return null;
  const rows = await db.getAllAsync<{ category_id: string; limit_minor: number }>(
    `SELECT cb.category_id, cb.limit_minor FROM category_budgets cb
     JOIN categories c ON c.id = cb.category_id
     WHERE cb.month_key = ? ORDER BY c.sort_order, c.name`,
    [monthKey],
  );
  return {
    monthKey,
    limitMinor: toMinor(month.limit_minor),
    currency: month.currency,
    categoryBudgets: rows.map((r) => ({
      categoryId: r.category_id as CategoryId,
      limitMinor: toMinor(r.limit_minor),
    })),
  };
}

/** Latest plan strictly before `monthKey` (source for "copy last month's plan", B1). */
export async function latestPlanBefore(db: SqlExecutor, monthKey: MonthKey): Promise<MonthKey | null> {
  const row = await db.getFirstAsync<{ month_key: string }>(
    'SELECT month_key FROM budget_months WHERE month_key < ? ORDER BY month_key DESC LIMIT 1',
    [monthKey],
  );
  return (row?.month_key as MonthKey | undefined) ?? null;
}

function assertValid(limitMinor: number, budgets: readonly CategoryBudget[]) {
  const error = validatePlan(
    limitMinor,
    budgets.map((b) => b.limitMinor),
  );
  if (!error) return;
  if (error.code === 'allocation-exceeds')
    throw new DataError('allocation-exceeds', { exceedingMinor: error.exceedingMinor });
  throw new DataError('invalid-plan', { reason: error.code });
}

/** Writes a full plan inside an open transaction (upsert month, replace its category rows). */
export async function writePlanInTx(tx: SqlExecutor, plan: StoredPlan, now = new Date()): Promise<void> {
  assertValid(plan.limitMinor, plan.categoryBudgets);
  const ids = new Set<string>();
  for (const b of plan.categoryBudgets) {
    if (ids.has(b.categoryId)) throw new DataError('invalid-plan', { reason: 'duplicate-category' });
    ids.add(b.categoryId);
  }
  const stamp = now.toISOString();
  await tx.runAsync(
    `INSERT INTO budget_months (month_key, limit_minor, currency, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(month_key) DO UPDATE SET limit_minor = excluded.limit_minor, updated_at = excluded.updated_at`,
    [plan.monthKey, plan.limitMinor, plan.currency, stamp, stamp],
  );
  await tx.runAsync('DELETE FROM category_budgets WHERE month_key = ?', [plan.monthKey]);
  for (const b of plan.categoryBudgets) {
    await tx.runAsync(
      'INSERT INTO category_budgets (month_key, category_id, limit_minor, updated_at) VALUES (?, ?, ?, ?)',
      [plan.monthKey, b.categoryId, b.limitMinor, stamp],
    );
  }
}

/** Creates or replaces one month's plan atomically (C7). Validation: V2–V5. */
export function savePlan(db: Db, plan: StoredPlan, now = new Date()): Promise<void> {
  return db.transaction((tx) => writePlanInTx(tx, plan, now));
}

/** Changes only the monthly limit; refused below the allocated sum (V5). */
export async function setMonthlyLimit(db: Db, monthKey: MonthKey, limitMinor: number, now = new Date()) {
  await db.transaction(async (tx) => {
    const plan = await getPlan(tx, monthKey);
    if (!plan) throw new DataError('invalid-plan', { reason: 'no-plan' });
    await writePlanInTx(tx, { ...plan, limitMinor: toMinor(limitMinor) }, now);
  });
}

/** Sets one category's limit in a month (0 allowed = tracked without budget, V3). */
export async function setCategoryLimit(
  db: Db,
  monthKey: MonthKey,
  categoryId: CategoryId,
  limitMinor: number,
  now = new Date(),
) {
  await db.transaction(async (tx) => {
    const plan = await getPlan(tx, monthKey);
    if (!plan) throw new DataError('invalid-plan', { reason: 'no-plan' });
    const others = plan.categoryBudgets.filter((b) => b.categoryId !== categoryId);
    await writePlanInTx(
      tx,
      { ...plan, categoryBudgets: [...others, { categoryId, limitMinor: toMinor(limitMinor) }] },
      now,
    );
  });
}

/**
 * B2 / C6: copies the monthly limit and the limits of still-active categories into a month
 * that has no plan yet. Never overwrites, never copies expenses.
 */
export async function copyPlan(
  db: Db,
  fromMonth: MonthKey,
  toMonth: MonthKey,
  now = new Date(),
): Promise<StoredPlan> {
  return db.transaction(async (tx) => {
    if (await getPlan(tx, toMonth)) throw new DataError('plan-exists');
    const source = await getPlan(tx, fromMonth);
    if (!source) throw new DataError('no-source-plan');
    const active = await tx.getAllAsync<{ id: string }>(
      'SELECT id FROM categories WHERE archived_at IS NULL',
      [],
    );
    const activeIds = new Set(active.map((r) => r.id));
    const plan: StoredPlan = {
      ...source,
      monthKey: toMonth,
      categoryBudgets: source.categoryBudgets.filter((b) => activeIds.has(b.categoryId)),
    };
    await writePlanInTx(tx, plan, now);
    return plan;
  });
}
