import { localDayFromDate, toLocalDate } from '@/domain/calculations/calendar';
import { validateCategoryName } from '@/domain/calculations/validation';
import type { CategoryId, LocalDate, MonthKey } from '@/domain/models/budget';
import { toMinor, type CurrencyCode } from '@/domain/models/money';

import type { Db } from '../db/types';

import { writePlanInTx } from './budgetRepository';
import { insertCategory } from './categoryRepository';
import { DataError } from './errors';
import { deleteDocument, readSettings, writeSetting } from './settingsRepository';

export type OnboardingCategory = {
  id: string;
  name: string;
  icon: string;
  color: string;
  limitMinor: number;
};

/** Settings-document key of the in-progress onboarding (kept across restarts, B3). */
export const ONBOARDING_DRAFT_KEY = 'onboardingDraft';

export type OnboardingInput = {
  userName: string | null;
  currency: CurrencyCode;
  monthKey: MonthKey;
  limitMinor: number;
  categories: readonly OnboardingCategory[];
  /**
   * Local day the first budget starts (R6: it covers this day and the rest of the month, no
   * proration). Defaults to the local day of `now`.
   */
  startedOn?: LocalDate;
};

/**
 * B3 / C7: onboarding creates settings, categories and the first plan in ONE transaction.
 * Any failure (validation, constraint) rolls everything back: no half-created budget.
 * A second completion is refused, so onboarding never runs twice.
 */
export async function completeOnboarding(db: Db, input: OnboardingInput, now = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    if ((await readSettings(tx)).onboardingCompletedAt) throw new DataError('already-onboarded');
    const names: string[] = [];
    for (const [index, c] of input.categories.entries()) {
      const nameError = validateCategoryName(c.name, names);
      if (nameError) throw new DataError('category-name', { reason: nameError, name: c.name });
      names.push(c.name);
      await insertCategory(
        tx,
        { id: c.id, name: c.name, icon: c.icon, color: c.color, sortOrder: index },
        now,
      );
    }
    await writePlanInTx(
      tx,
      {
        monthKey: input.monthKey,
        limitMinor: toMinor(input.limitMinor),
        currency: input.currency,
        categoryBudgets: input.categories.map((c) => ({
          categoryId: c.id as CategoryId,
          limitMinor: toMinor(c.limitMinor),
        })),
      },
      now,
    );
    const name = input.userName?.trim();
    await writeSetting(tx, 'userName', name ? name : null);
    await writeSetting(tx, 'currency', input.currency);
    await writeSetting(tx, 'firstPlanStartedOn', input.startedOn ?? toLocalDate(localDayFromDate(now)));
    await writeSetting(tx, 'onboardingCompletedAt', now.toISOString());
    await deleteDocument(tx, ONBOARDING_DRAFT_KEY);
  });
}

/**
 * Boot safety net: an install that already has a budget (categories or a monthly plan) but whose
 * "onboarded" marker is missing or corrupt is an EXISTING user, never a new one — onboarding would
 * otherwise start over on top of their data. The marker is restored (earliest category creation
 * time, else `now`). Returns whether a repair was made.
 */
export async function repairOnboardingMarker(db: Db, now = new Date()): Promise<boolean> {
  return db.transaction(async (tx) => {
    if ((await readSettings(tx)).onboardingCompletedAt) return false;
    const row = await tx.getFirstAsync<{ categories: number; plans: number; first: string | null }>(
      `SELECT (SELECT COUNT(*) FROM categories) AS categories,
              (SELECT COUNT(*) FROM budget_months) AS plans,
              (SELECT MIN(created_at) FROM categories) AS first`,
      [],
    );
    if (!row || (row.categories === 0 && row.plans === 0)) return false;
    await writeSetting(tx, 'onboardingCompletedAt', row.first ?? now.toISOString());
    return true;
  });
}

/**
 * Removes every row of user data in one transaction (settings included), returning the app to
 * a fresh-install state. Only reachable through an explicit, double-confirmed user action.
 */
export async function resetAllData(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.runAsync('DELETE FROM expenses', []);
    await tx.runAsync('DELETE FROM category_budgets', []);
    await tx.runAsync('DELETE FROM budget_months', []);
    await tx.runAsync('DELETE FROM categories', []);
    await tx.runAsync('DELETE FROM settings', []);
  });
}
