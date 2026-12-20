import { expect, type Page } from '@playwright/test';

import { FIXED_NOW } from './helpers';

/** Helpers for the REAL app (`/`, web SQLite). A fresh browser context = an empty database. */

export const visible = (page: Page, id: string) => page.locator(`[data-testid="${id}"]:visible`).first();

export async function typeAmount(page: Page, digits: string) {
  for (const ch of digits) await visible(page, `keypad-${ch === ',' ? 'decimal' : ch}`).click();
}

export async function clearAmount(page: Page, count: number) {
  for (let i = 0; i < count; i += 1) await visible(page, 'keypad-backspace').click();
}

export async function setAllocation(page: Page, key: string, amount: string) {
  await visible(page, `alloc-${key}`).click();
  await clearAmount(page, 12); // the row may already hold a (suggested) amount
  await typeAmount(page, amount);
  await visible(page, 'amount-sheet-save').click();
  await expect(visible(page, `alloc-amount-${key}`)).toContainText(Number(amount).toLocaleString('tr-TR'));
}

/** Remaining amount of a dashboard category row (by visible name), from its accessibility label. */
export async function categoryRemaining(page: Page, name: string): Promise<string> {
  return page.evaluate((target) => {
    for (const el of Array.from(document.querySelectorAll('[data-testid^="category-remaining-"]'))) {
      const id = el.getAttribute('data-testid')?.slice('category-remaining-'.length);
      const row = document.querySelector(`[data-testid="category-row-${id}"]`)?.parentElement;
      if (row?.textContent?.includes(target)) return el.getAttribute('aria-label') ?? el.textContent ?? '';
    }
    return 'not found';
  }, name);
}

/** Hero amount, read from its accessibility label (the visual uses rolling digits). */
export async function expectHero(page: Page, amount: string, timeout = 15_000) {
  await expect
    .poll(async () => (await visible(page, 'hero-remaining').getAttribute('aria-label')) ?? '', { timeout })
    .toContain(amount);
}

export async function expectRemaining(page: Page, total: string, category: string, categoryValue: string) {
  await expectHero(page, total);
  await expect.poll(() => categoryRemaining(page, category)).toContain(categoryValue);
}

export async function addExpense(page: Page, amount: string, category: string, note?: string) {
  await visible(page, 'nav-add').click();
  await expect(visible(page, 'expense-sheet')).toBeVisible();
  await typeAmount(page, amount);
  await page
    .locator('[data-testid="expense-sheet"]:visible')
    .getByRole('radio', { name: category, exact: true })
    .click();
  if (note) {
    await visible(page, 'expense-more').click();
    await visible(page, 'expense-note').fill(note);
  }
  await visible(page, 'save-expense').click();
  // The success state is short (reduced motion); the durable signal is the sheet closing without an error.
  await expect(page.locator('[data-testid="expense-error"]:visible')).toHaveCount(0);
  await expect(page.locator('[data-testid="expense-sheet"]:visible')).toHaveCount(0, { timeout: 10_000 });
}

export type OnboardOptions = {
  /** Fixed clock (ISO with offset). Defaults to the shared FIXED_NOW (15 Dec 2026); null = real clock (video). */
  now?: string | null;
  limit?: string;
  allocations?: readonly (readonly [key: string, amount: string])[];
  onStep?: (name: string) => Promise<void>;
  /** Keep all eight preselected starters (default: the five-category acceptance plan). */
  allStarters?: boolean;
};

/**
 * Starters preselected beyond the original five. The shared acceptance plan
 * (and every dashboard baseline built on it) uses five categories, so onboard() deselects these
 * unless `allStarters` is set — isolated, stable test data.
 */
export const EXTRA_STARTERS = ['clothing', 'health', 'subscriptions'] as const;

/** Leaves the success screen the way a user in a hurry does: "Geç", then "Özete git". */
export async function skipSuccess(page: Page) {
  await expect(visible(page, 'onboarding-success')).toBeVisible({ timeout: 30_000 });
  const skip = page.locator('[data-testid="success-skip"]:visible');
  if ((await skip.count()) > 0) await skip.first().click();
  await visible(page, 'success-continue').click();
}

/** Opens the suggestion preview and applies it. */
export async function applySuggestion(page: Page) {
  await visible(page, 'alloc-suggest').click();
  await expect(visible(page, 'alloc-preview')).toBeVisible();
  await visible(page, 'alloc-preview-apply').click();
  await expect(visible(page, 'alloc-applied')).toBeVisible();
}

/** The standard acceptance plan: 40.000 split over the five preselected categories. */
export const STANDARD_ALLOCATIONS = [
  ['market', '8000'],
  ['food', '6000'],
  ['transport', '3000'],
  ['home', '15000'],
  ['fun', '4000'],
] as const;

/**
 * Onboarding: welcome (+ name, currency) → limit → categories → allocate
 * → success (skipped) → dashboard.
 */
export async function onboard(
  page: Page,
  onStepOrOptions: OnboardOptions | ((name: string) => Promise<void>) = {},
) {
  const options = typeof onStepOrOptions === 'function' ? { onStep: onStepOrOptions } : onStepOrOptions;
  const onStep = options.onStep ?? (async () => undefined);
  const limit = options.limit ?? '40000';
  if (options.now !== null) await page.clock.setFixedTime(options.now ?? FIXED_NOW);
  await page.goto('/');
  await expect(visible(page, 'onboarding-welcome')).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
  await expect(visible(page, 'currency-TRY')).toHaveAttribute('aria-checked', 'true');
  await onStep('onb-1-welcome');
  await visible(page, 'onboarding-next').click();
  await typeAmount(page, limit);
  await expect(visible(page, 'limit-display')).toContainText(Number(limit).toLocaleString('tr-TR'));
  await onStep('onb-2-limit');
  await visible(page, 'onboarding-next').click();
  await expect(visible(page, 'selected-count')).toContainText('8');
  await onStep('onb-3-categories');
  if (!options.allStarters) {
    for (const key of EXTRA_STARTERS) await visible(page, `pick-${key}`).click();
    await expect(visible(page, 'selected-count')).toContainText('5');
  }
  await visible(page, 'onboarding-next').click();
  if (!options.allocations && limit === '40000') {
    // Show the suggested split once (captured); the standard plan then overrides it row by row.
    await applySuggestion(page);
    await expect(visible(page, 'alloc-amount-market')).toContainText('10.000,00');
    await onStep('onb-4-allocate-suggested');
  }
  for (const [key, amount] of options.allocations ?? STANDARD_ALLOCATIONS)
    await setAllocation(page, key, amount);
  if (!options.allocations && limit === '40000') {
    // The donut centre rolls its digits; its accessible label is the exact amount.
    await expect(visible(page, 'alloc-unallocated')).toHaveAttribute('aria-label', '₺4.000,00');
  }
  await onStep('onb-5-allocate');
  await visible(page, 'onboarding-finish').click();
  await skipSuccess(page);
  await expectHero(page, Number(limit).toLocaleString('tr-TR'), 30_000);
}

/** Opens the add sheet, types an amount and saves without touching the category (preselected). */
export async function addExpenseQuick(page: Page, amount: string) {
  await visible(page, 'nav-add').click();
  await expect(visible(page, 'expense-sheet')).toBeVisible();
  await typeAmount(page, amount);
  await visible(page, 'save-expense').click();
  await expect(page.locator('[data-testid="expense-sheet"]:visible')).toHaveCount(0, { timeout: 10_000 });
}
