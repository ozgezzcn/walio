import { expect, test } from '@playwright/test';

import {
  addExpense,
  categoryRemaining,
  clearAmount,
  expectHero,
  expectRemaining,
  onboard,
  typeAmount,
  visible,
} from './realApp';

/**
 * Critical acceptance scenario (overnight brief) on the REAL app: fresh install (fresh browser
 * context = isolated, empty web SQLite database), onboarding, expense CRUD with undo, restart
 * persistence, analytics, history and copying the plan to the next month.
 * Web build (expo-sqlite web/wasm) — not a native iOS/Android run.
 */
test.describe.configure({ mode: 'serial' });

test('fresh install → onboarding → expenses → undo → restart → analytics → copy plan', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'iphone-13-light', 'runs once (state-changing flow)');
  test.setTimeout(240_000);
  await onboard(page);

  await addExpense(page, '750', 'Market');
  await expectRemaining(page, '39.250', 'Market', '7.250');

  await addExpense(page, '500', 'Ulaşım');
  await expectRemaining(page, '38.750', 'Ulaşım', '2.500');

  // Edit Market 750 → 1.000
  await page.locator('[data-testid^="expense-row-"]:visible', { hasText: 'Market' }).first().click();
  await expect(visible(page, 'amount-display')).toContainText('750');
  await clearAmount(page, 3);
  await typeAmount(page, '1000');
  await visible(page, 'save-expense').click();
  await expect(page.locator('[data-testid="expense-sheet"]:visible')).toHaveCount(0, { timeout: 10_000 });
  await expectRemaining(page, '38.500', 'Market', '7.000');

  // Delete Ulaşım (soft) → undo
  await page.locator('[data-testid^="expense-row-"]:visible', { hasText: 'Ulaşım' }).first().click();
  await visible(page, 'delete-expense').click();
  await visible(page, 'delete-expense-confirm').click(); // second tap confirms
  await expectRemaining(page, '39.000', 'Ulaşım', '3.000');
  await visible(page, 'snackbar-action').click();
  await expectRemaining(page, '38.500', 'Ulaşım', '2.500');

  // Restart: reload the page → same database
  await page.reload();
  await expectRemaining(page, '38.500', 'Market', '7.000');
  await expect.poll(() => categoryRemaining(page, 'Ulaşım')).toContain('2.500');

  // Analytics total and history count
  await visible(page, 'nav-analysis').click();
  await expect(visible(page, 'analysis-total')).toHaveAttribute('aria-label', '₺1.500,00');
  await visible(page, 'nav-history').click();
  await expect(page.locator('[data-testid^="expense-row-"]:visible')).toHaveCount(2);

  // Copy the plan to the next month: limits yes, expenses no
  await visible(page, 'nav-summary').click();
  await visible(page, 'month-next').click();
  await expect(visible(page, 'no-plan')).toBeVisible();
  await visible(page, 'copy-plan').click();
  await expectHero(page, '40.000');
  await expect(visible(page, 'recent-empty')).toBeVisible();
  await expect.poll(() => categoryRemaining(page, 'Market')).toContain('8.000');
  await visible(page, 'month-today').click();
  await expectHero(page, '38.500');
});
