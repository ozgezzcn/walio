import type { Category, CategoryId, ExpenseRecord } from '@/domain/models/budget';

/**
 * EX-3: categories ordered by their most recent expense (newest first); never-used categories
 * keep their original order after them. Ties and missing timestamps fall back to that order.
 */
export function orderByRecentUse<C extends Pick<Category, 'id'>>(
  categories: readonly C[],
  expenses: readonly Pick<ExpenseRecord, 'categoryId' | 'createdAt'>[],
): C[] {
  const latest = new Map<CategoryId, string>();
  for (const e of expenses) {
    const seen = latest.get(e.categoryId);
    if (seen === undefined || e.createdAt > seen) latest.set(e.categoryId, e.createdAt);
  }
  return categories
    .map((category, index) => ({ category, index, at: latest.get(category.id) ?? '' }))
    .sort((a, b) => (a.at === b.at ? a.index - b.index : a.at < b.at ? 1 : -1))
    .map((entry) => entry.category);
}

/** The category of the newest expense among `expenses`, if it is still pickable. */
export function lastUsedCategory(
  categories: readonly Pick<Category, 'id'>[],
  expenses: readonly Pick<ExpenseRecord, 'categoryId' | 'createdAt'>[],
): CategoryId | null {
  const [first] = orderByRecentUse(categories, expenses);
  if (!first) return null;
  return expenses.some((e) => e.categoryId === first.id) ? first.id : null;
}
