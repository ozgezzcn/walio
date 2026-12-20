import { toLocalDate, toMonthKey, type LocalDay } from '@/domain/calculations/calendar';
import type { CategoryId, Expense, ExpenseId, MonthlyPlan } from '@/domain/models/budget';
import { toMinor } from '@/domain/models/money';
import type { CategoryVisual } from '@/features/categories/categoryVisuals';

/**
 * Development-only mock data (never shown in production bundles — see env.ts).
 * Totals are derived from the expense list, never stored:
 *   limit 40.000 TL, spent 20.760 TL → remaining 19.240 TL
 *   Market: limit 8.000, spent 3.250 → remaining 4.750
 * Category limits sum to 36.000 → 4.000 TL unallocated.
 */

export const PREVIEW_CATEGORY_IDS = {
  market: 'cat-market' as CategoryId,
  food: 'cat-food' as CategoryId,
  transport: 'cat-transport' as CategoryId,
  home: 'cat-home' as CategoryId,
  fun: 'cat-fun' as CategoryId,
} as const;

export const previewCategoryVisuals: Record<CategoryId, CategoryVisual> = {
  [PREVIEW_CATEGORY_IDS.market]: { icon: 'shopping-cart', color: 'green', nameKey: 'market' },
  [PREVIEW_CATEGORY_IDS.food]: { icon: 'utensils', color: 'orange', nameKey: 'food' },
  [PREVIEW_CATEGORY_IDS.transport]: { icon: 'bus-front', color: 'blue', nameKey: 'transport' },
  [PREVIEW_CATEGORY_IDS.home]: { icon: 'house', color: 'violet', nameKey: 'home' },
  [PREVIEW_CATEGORY_IDS.fun]: { icon: 'ticket', color: 'pink', nameKey: 'fun' },
};

export function createPreviewPlan(today: LocalDay): MonthlyPlan {
  return {
    monthKey: toMonthKey(today),
    limitMinor: toMinor(4_000_000), // 40.000,00 TL
    categoryBudgets: [
      { categoryId: PREVIEW_CATEGORY_IDS.market, limitMinor: toMinor(800_000) }, // 8.000
      { categoryId: PREVIEW_CATEGORY_IDS.food, limitMinor: toMinor(600_000) }, // 6.000
      { categoryId: PREVIEW_CATEGORY_IDS.transport, limitMinor: toMinor(300_000) }, // 3.000
      { categoryId: PREVIEW_CATEGORY_IDS.home, limitMinor: toMinor(1_500_000) }, // 15.000
      { categoryId: PREVIEW_CATEGORY_IDS.fun, limitMinor: toMinor(400_000) }, // 4.000
    ],
  };
}

/** [category, amountMinor, dayOfMonth] — sums: market 3.250, food 5.380, transport 1.830, home 9.000, fun 1.300 */
const SEED: readonly (readonly [keyof typeof PREVIEW_CATEGORY_IDS, number, number])[] = [
  ['market', 125_000, 1],
  ['market', 87_500, 4],
  ['market', 112_500, 9],
  ['food', 245_000, 2],
  ['food', 168_000, 6],
  ['food', 125_000, 11],
  ['transport', 95_000, 3],
  ['transport', 88_000, 10],
  ['home', 650_000, 1],
  ['home', 250_000, 5],
  ['fun', 130_000, 7],
];

export function createSeedExpenses(today: LocalDay): Expense[] {
  return SEED.map(([category, amount, day], index) => ({
    id: `seed-${index}` as ExpenseId,
    amountMinor: toMinor(amount),
    categoryId: PREVIEW_CATEGORY_IDS[category],
    // Seed dates never exceed today (V7).
    spentOn: toLocalDate({ year: today.year, month: today.month, day: Math.min(day, today.day) }),
  }));
}

/** Demo states for visual QA (DevTools "Senaryo", or `?scenario=` on web). */
export const PREVIEW_SCENARIOS = [
  'normal',
  'empty',
  'warning',
  'exact',
  'over',
  'extreme',
  'large',
  'unbudgeted',
] as const;

export type PreviewScenario = (typeof PREVIEW_SCENARIOS)[number];

export function isPreviewScenario(value: unknown): value is PreviewScenario {
  return typeof value === 'string' && (PREVIEW_SCENARIOS as readonly string[]).includes(value);
}

type ScenarioData = { plan: MonthlyPlan; expenses: Expense[] };

function expense(
  index: number,
  category: keyof typeof PREVIEW_CATEGORY_IDS,
  amountMinor: number,
  today: LocalDay,
): Expense {
  return {
    id: `scenario-${index}` as ExpenseId,
    amountMinor: toMinor(amountMinor),
    categoryId: PREVIEW_CATEGORY_IDS[category],
    spentOn: toLocalDate(today),
  };
}

/**
 * Plan + expenses for each demo state. Totals stay derived; only the inputs change.
 * Limit 40.000 TL unless noted.
 */
export function createScenario(scenario: PreviewScenario, today: LocalDay): ScenarioData {
  const plan = createPreviewPlan(today);
  const seed = createSeedExpenses(today);
  const list = (rows: readonly [keyof typeof PREVIEW_CATEGORY_IDS, number][]) =>
    rows.map(([category, amount], i) => expense(i, category, amount, today));
  switch (scenario) {
    case 'normal':
      return { plan, expenses: seed };
    case 'empty':
      return { plan, expenses: [] };
    case 'warning': // 34.000 / 40.000 = 85 %
      return { plan, expenses: [...seed, ...list([['home', 1_324_000]])] };
    case 'exact': // exactly 40.000
      return {
        plan,
        expenses: [
          ...seed,
          ...list([
            ['home', 1_200_000],
            ['market', 476_000],
            ['fun', 200_000],
            ['transport', 48_000],
          ]),
        ],
      };
    case 'over': // 45.760 / 40.000 = 114,4 %
      return { plan, expenses: [...seed, ...list([['transport', 2_500_000]])] };
    case 'extreme': // 90.000 / 40.000 = 225 %
      return {
        plan,
        expenses: [
          ...seed,
          ...list([
            ['home', 4_000_000],
            ['fun', 2_924_000],
          ]),
        ],
      };
    case 'large': // limit 100.000.000 TL, 0,01 TL spent → 99.999.999,99 left
      return {
        plan: {
          ...plan,
          limitMinor: toMinor(10_000_000_000),
          categoryBudgets: plan.categoryBudgets.map((b) => ({
            ...b,
            limitMinor: toMinor(b.limitMinor * 2_500),
          })),
        },
        expenses: list([['market', 1]]),
      };
    case 'unbudgeted': // Entertainment has no budget (limit 0) but 1.300 TL spent
      return {
        plan: {
          ...plan,
          categoryBudgets: plan.categoryBudgets.map((b) =>
            b.categoryId === PREVIEW_CATEGORY_IDS.fun ? { ...b, limitMinor: toMinor(0) } : b,
          ),
        },
        expenses: seed,
      };
    default: {
      const exhaustive: never = scenario;
      return exhaustive;
    }
  }
}
