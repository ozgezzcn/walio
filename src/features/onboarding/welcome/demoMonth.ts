/**
 * Welcome illustration only — a clearly labelled sample month ("Örnek"), never user data and
 * never written anywhere. Internally consistent: remaining = limit − spent, every bar =
 * spent / category limit, before and after one sample expense.
 */
export const DEMO = {
  limitMinor: 2_000_000,
  expense: { categoryKey: 'market', amountMinor: 35_000 },
  categories: [
    { key: 'market', color: 'green', limitMinor: 600_000, spentMinor: 315_000 },
    { key: 'food', color: 'orange', limitMinor: 400_000, spentMinor: 180_000 },
    { key: 'transport', color: 'blue', limitMinor: 200_000, spentMinor: 90_000 },
    { key: 'fun', color: 'pink', limitMinor: 150_000, spentMinor: 60_000 },
  ],
} as const;

export type DemoRow = { key: string; limitMinor: number; spentMinor: number };

/** Demo rows and remaining amount, optionally after the sample expense. */
export function demoMonth(afterExpense: boolean): { rows: DemoRow[]; remainingMinor: number } {
  const rows = DEMO.categories.map((c) => ({
    key: c.key,
    limitMinor: c.limitMinor,
    spentMinor:
      c.spentMinor + (afterExpense && c.key === DEMO.expense.categoryKey ? DEMO.expense.amountMinor : 0),
  }));
  const spent = rows.reduce((sum, r) => sum + r.spentMinor, 0);
  return { rows, remainingMinor: DEMO.limitMinor - spent };
}
