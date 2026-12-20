import { expect, test, type Page } from '@playwright/test';

import {
  addExpense,
  addExpenseQuick,
  applySuggestion,
  categoryRemaining,
  clearAmount,
  expectHero,
  expectRemaining,
  EXTRA_STARTERS,
  onboard,
  skipSuccess,
  typeAmount,
  visible,
} from './realApp';

/**
 * Real-user flows on the REAL app. Every test runs in a fresh browser context, so
 * each one gets its own empty web SQLite database (isolated test data, never the phone's data).
 * Web build (expo-sqlite wasm) — behaviour checks, not a native iOS/Android run.
 * Functional, not visual: runs once, on iphone-13-light.
 */
// eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured fixtures argument
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'iphone-13-light', 'functional flows run once');
  test.setTimeout(180_000);
});

const rows = (page: Page) => page.locator('[data-testid^="expense-row-"]:visible');
const budgetRow = (page: Page, name: string) =>
  page.locator('[data-testid^="budget-row-"]:visible', { hasText: name }).first();
const radio = (page: Page, name: string) =>
  page.locator('[data-testid="expense-sheet"]:visible').getByRole('radio', { name, exact: true });
const closedSheet = (page: Page) =>
  expect(page.locator('[data-testid="expense-sheet"]:visible')).toHaveCount(0, { timeout: 10_000 });
const snackbar = (page: Page) => visible(page, 'snackbar');

async function openSettings(page: Page) {
  await visible(page, 'nav-summary').click();
  await visible(page, 'open-settings').click();
  await expect(visible(page, 'settings-screen')).toBeVisible();
}

async function editAmountSheet(page: Page, digits: string) {
  await expect(visible(page, 'amount-sheet')).toBeVisible();
  await clearAmount(page, 12);
  await typeAmount(page, digits);
}

// ───────────────────────────── ONBOARDING ─────────────────────────────

test.describe('onboarding', () => {
  const STARTERS = ['market', 'food', 'transport', 'home', 'clothing', 'health', 'fun', 'subscriptions'];

  test('first install: dynamic first-month copy, name optional, TRY default, zero limit blocked', async ({
    page,
  }) => {
    await page.clock.setFixedTime('2026-12-16T10:00:00+03:00');
    await page.goto('/');
    await expect(visible(page, 'onboarding-welcome')).toBeVisible({ timeout: 60_000 });
    await expect(visible(page, 'welcome-demo')).toContainText('Örnek'); // sample is labelled
    await expect(visible(page, 'onboarding-name')).toHaveValue('');
    await expect(visible(page, 'currency-TRY')).toHaveAttribute('aria-checked', 'true');
    await visible(page, 'onboarding-next').click(); // empty name is fine
    await expect(visible(page, 'onboarding-step')).toContainText('1/3');
    // R6: no name → natural question; 16 Dec → 16 days left including today.
    await expect(visible(page, 'limit-title')).toHaveText(
      'Aralık sonuna kadar ne kadar harcamak istiyorsun?',
    );
    await expect(visible(page, 'limit-body')).toHaveText('Bugün dahil kalan 16 gün için bütçeni belirle.');
    await expect(visible(page, 'onboarding-next')).toHaveAttribute('aria-disabled', 'true');
    await typeAmount(page, '0');
    await expect(visible(page, 'onboarding-next')).toHaveAttribute('aria-disabled', 'true');
    await clearAmount(page, 1);
    await typeAmount(page, '40000');
    // The whole amount is usable for the remaining days, no proration: 40.000 / 16 = 2.500.
    await expect(visible(page, 'limit-daily')).toContainText('2.500,00');
    await clearAmount(page, 5);
    // M3: at most nine whole digits; extra keys are ignored.
    await typeAmount(page, '1234567890');
    await expect(visible(page, 'limit-display')).toContainText('123.456.789');
    await clearAmount(page, 9);
    await expect(visible(page, 'onboarding-next')).toHaveAttribute('aria-disabled', 'true');
    // Shortcut amounts fill the keypad value.
    await visible(page, 'limit-pick-2000000').click();
    await expect(visible(page, 'limit-display')).toContainText('20.000');
    await expect(visible(page, 'onboarding-next')).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('named user, last day of the month, USD: copy and daily figure follow', async ({ page }) => {
    await page.clock.setFixedTime('2026-12-31T23:30:00+03:00');
    await page.goto('/');
    await expect(visible(page, 'onboarding-welcome')).toBeVisible({ timeout: 60_000 });
    await visible(page, 'onboarding-name').fill('Deniz');
    await visible(page, 'currency-USD').click();
    await visible(page, 'onboarding-next').click();
    await expect(visible(page, 'limit-title')).toHaveText(
      'Deniz, Aralık sonuna kadar ne kadar harcamak istiyorsun?',
    );
    await expect(visible(page, 'limit-body')).toContainText('ayın son günü');
    await expect(visible(page, 'limit-pick-150000')).toContainText('$');
    await typeAmount(page, '300');
    await expect(visible(page, 'limit-daily')).toContainText('300,00');
  });

  test('categories: eight starters, none blocks, deselect/reselect, custom category joins', async ({
    page,
  }) => {
    await page.clock.setFixedTime('2026-12-15T10:00:00+03:00');
    await page.goto('/');
    await expect(visible(page, 'onboarding-welcome')).toBeVisible({ timeout: 60_000 });
    await visible(page, 'onboarding-next').click();
    await typeAmount(page, '20000');
    await visible(page, 'onboarding-next').click();
    await expect(visible(page, 'selected-count')).toContainText('8');
    for (const key of STARTERS)
      await expect(visible(page, `pick-${key}`)).toHaveAttribute('aria-checked', 'true');
    for (const key of STARTERS) await visible(page, `pick-${key}`).click();
    await expect(visible(page, 'selected-count')).toContainText('En az bir kategori seç');
    await expect(visible(page, 'onboarding-next')).toHaveAttribute('aria-disabled', 'true');
    await visible(page, 'pick-market').click();
    await visible(page, 'pick-market').click();
    await visible(page, 'pick-market').click(); // deselect + reselect
    await visible(page, 'add-custom').click();
    await visible(page, 'category-name').fill('Kira Payı');
    await visible(page, 'category-save').click();
    await expect(visible(page, 'selected-count')).toContainText('2');
    await visible(page, 'onboarding-next').click();
    await expect(page.locator('[data-testid^="alloc-row-"]:visible', { hasText: 'Kira Payı' })).toHaveCount(
      1,
    );
    // Back and forth keeps the custom category and the selection.
    await visible(page, 'onboarding-back').click();
    await expect(visible(page, 'selected-count')).toContainText('2');
    await visible(page, 'onboarding-next').click();
    await visible(page, 'onboarding-finish').click(); // allocation is optional
    await skipSuccess(page);
    await expectHero(page, '20.000', 30_000);
    await visible(page, 'nav-budget').click();
    await expect(visible(page, 'budget-unallocated')).toContainText('20.000,00');
    await expect(budgetRow(page, 'Kira Payı')).toBeVisible();
  });

  test('allocation: preview → compare → apply → undo; over-limit blocks create; P6 shares', async ({
    page,
  }) => {
    await page.clock.setFixedTime('2026-12-15T10:00:00+03:00');
    await page.goto('/');
    await expect(visible(page, 'onboarding-welcome')).toBeVisible({ timeout: 60_000 });
    await visible(page, 'onboarding-next').click();
    await typeAmount(page, '40000');
    await visible(page, 'onboarding-next').click();
    for (const key of EXTRA_STARTERS) await visible(page, `pick-${key}`).click();
    await visible(page, 'onboarding-next').click();
    await expect(visible(page, 'alloc-status-reserve')).toContainText('40.000,00');

    // Preview: nothing changes until applied; old → new per row and in total.
    await visible(page, 'alloc-suggest').click();
    await expect(visible(page, 'alloc-preview')).toContainText('5 kategori');
    await expect(visible(page, 'alloc-preview-totals')).toContainText('0,00 → ₺35.200,00');
    await expect(visible(page, 'alloc-proposed-market')).toContainText('10.000,00');
    await expect(visible(page, 'alloc-amount-market')).toContainText('0,00');
    await visible(page, 'alloc-preview-cancel').click();
    await expect(visible(page, 'alloc-amount-market')).toContainText('0,00');
    await applySuggestion(page);
    // Weights 25/15/10/30/8 % of 40.000, rounded down to 100 ₺; 12 % stays unallocated.
    await expect(visible(page, 'alloc-amount-market')).toContainText('10.000,00');
    await expect(visible(page, 'alloc-amount-food')).toContainText('6.000,00');
    await expect(visible(page, 'alloc-amount-transport')).toContainText('4.000,00');
    await expect(visible(page, 'alloc-amount-home')).toContainText('12.000,00');
    await expect(visible(page, 'alloc-amount-fun')).toContainText('3.200,00');
    await expect(visible(page, 'alloc-share-market')).toHaveText('%25');
    await expect(visible(page, 'alloc-status-reserve')).toContainText('4.800,00');
    await visible(page, 'alloc-undo').click();
    await expect(visible(page, 'alloc-amount-market')).toContainText('0,00');
    await applySuggestion(page);

    // A manual amount above the free room is not rebalanced: over state, create disabled.
    await visible(page, 'alloc-market').click();
    await editAmountSheet(page, '15000');
    await visible(page, 'amount-sheet-save').click();
    await expect(visible(page, 'alloc-status-over')).toContainText('200,00');
    await expect(visible(page, 'onboarding-finish')).toHaveAttribute('aria-disabled', 'true');
    await expect(visible(page, 'alloc-amount-food')).toContainText('6.000,00'); // others untouched
    // P6: 9.900 / 40.000 = 24,75 % → floored per-mille "%24,7".
    await visible(page, 'alloc-market').click();
    await editAmountSheet(page, '9900');
    await visible(page, 'amount-sheet-save').click();
    await expect(visible(page, 'alloc-share-market')).toHaveText('%24,7');
    await expect(visible(page, 'alloc-status-reserve')).toContainText('4.900,00');
    await visible(page, 'onboarding-finish').click();
    await skipSuccess(page);
    await expectHero(page, '40.000', 30_000);
    await expect.poll(() => categoryRemaining(page, 'Market')).toContain('9.900');
  });

  test('back navigation keeps every value', async ({ page }) => {
    await page.clock.setFixedTime('2026-12-15T10:00:00+03:00');
    await page.goto('/');
    await expect(visible(page, 'onboarding-welcome')).toBeVisible({ timeout: 60_000 });
    await visible(page, 'onboarding-name').fill('Deniz');
    await visible(page, 'currency-EUR').click();
    await visible(page, 'onboarding-next').click();
    await typeAmount(page, '2500');
    await visible(page, 'onboarding-next').click();
    await visible(page, 'pick-travel').click();
    await visible(page, 'onboarding-back').click();
    await expect(visible(page, 'limit-display')).toContainText('2.500');
    await visible(page, 'onboarding-back').click();
    await expect(visible(page, 'onboarding-name')).toHaveValue('Deniz');
    await expect(visible(page, 'currency-EUR')).toHaveAttribute('aria-checked', 'true');
    await visible(page, 'onboarding-next').click();
    await visible(page, 'onboarding-next').click();
    await expect(visible(page, 'selected-count')).toContainText('9');
  });

  test('draft survives a restart; success only after the save; reopening shows the dashboard', async ({
    page,
  }) => {
    await page.clock.setFixedTime('2026-12-15T10:00:00+03:00');
    await page.goto('/');
    await expect(visible(page, 'onboarding-welcome')).toBeVisible({ timeout: 60_000 });
    await visible(page, 'onboarding-name').fill('Ece');
    await visible(page, 'onboarding-next').click();
    await typeAmount(page, '30000');
    await visible(page, 'onboarding-next').click();
    await expect(visible(page, 'onboarding-categories')).toBeVisible();
    await page.waitForTimeout(500); // the draft write is fire-and-forget
    await page.reload();
    await expect(visible(page, 'onboarding-categories')).toBeVisible({ timeout: 60_000 });
    await expect(visible(page, 'draft-restored')).toBeVisible();
    await visible(page, 'onboarding-next').click();
    await expect(visible(page, 'alloc-limit')).toContainText('30.000,00');
    // Double tap: one budget only.
    await visible(page, 'onboarding-finish').dblclick();
    await expect(visible(page, 'onboarding-success')).toBeVisible({ timeout: 30_000 });
    await expect(visible(page, 'success-title')).toHaveText('Bütçen hazır, Ece!', { timeout: 5_000 });
    await expect(visible(page, 'success-body')).toContainText('30.000');
    await visible(page, 'success-continue').click();
    await expectHero(page, '30.000', 30_000);
    await page.reload();
    await expectHero(page, '30.000', 60_000);
    await expect(page.locator('[data-testid="onboarding-success"]:visible')).toHaveCount(0);
    await expect(page.locator('[data-testid="onboarding-welcome"]:visible')).toHaveCount(0);
    await visible(page, 'nav-budget').click();
    await expect(page.locator('[data-testid^="budget-row-"]:visible')).toHaveCount(8);
  });
});

// ───────────────────────────── BUDGET ─────────────────────────────

test.describe('budget management', () => {
  test('monthly limit up and down; never below what is allocated', async ({ page }) => {
    await onboard(page);
    await visible(page, 'nav-budget').click();
    await visible(page, 'edit-monthly-limit').click();
    await editAmountSheet(page, '50000');
    await visible(page, 'amount-sheet-save').click();
    await expect(visible(page, 'budget-unallocated')).toContainText('14.000,00');
    await visible(page, 'edit-monthly-limit').click();
    await editAmountSheet(page, '30000');
    await expect(visible(page, 'amount-sheet-message')).toContainText('36.000,00');
    await expect(visible(page, 'amount-sheet-save')).toHaveAttribute('aria-disabled', 'true');
    await clearAmount(page, 12);
    await typeAmount(page, '36000');
    await visible(page, 'amount-sheet-save').click();
    await expect(visible(page, 'budget-unallocated')).toContainText('0,00');
    await visible(page, 'nav-summary').click();
    await expectHero(page, '36.000');
  });

  test('category limit edit updates unallocated; over-allocation rejected', async ({ page }) => {
    await onboard(page);
    await visible(page, 'nav-budget').click();
    await budgetRow(page, 'Market').locator('[data-testid^="category-limit-"]').click();
    await editAmountSheet(page, '10000');
    await visible(page, 'amount-sheet-save').click();
    await expect(visible(page, 'budget-unallocated')).toContainText('2.000,00');
    await budgetRow(page, 'Market').locator('[data-testid^="category-limit-"]').click();
    await editAmountSheet(page, '12001');
    await expect(visible(page, 'amount-sheet-message')).toContainText('1,00');
    await visible(page, 'amount-sheet-close').click();
    await expect(visible(page, 'budget-unallocated')).toContainText('2.000,00');
  });

  test('add a category, archive a used one, remove an unused one, restore', async ({ page }) => {
    await onboard(page);
    await addExpense(page, '120', 'Ulaşım');
    await visible(page, 'nav-budget').click();
    await visible(page, 'add-category').click();
    await visible(page, 'category-name').fill('Kitap');
    await visible(page, 'category-save').click();
    await expect(budgetRow(page, 'Kitap')).toBeVisible();
    await expect(visible(page, 'budget-unallocated')).toContainText('4.000,00');

    // Used → archived (expenses keep their category); its limit returns to unallocated.
    await budgetRow(page, 'Ulaşım').locator('[data-testid^="edit-category-"]').click();
    await visible(page, 'category-remove').click(); // first tap only arms it
    await expect(visible(page, 'category-remove-confirm')).toContainText('tekrar dokun');
    await visible(page, 'category-remove-confirm').click();
    await expect(snackbar(page)).toContainText('arşivlendi');
    await expect(visible(page, 'archived-categories')).toContainText('Ulaşım');
    await expect(visible(page, 'budget-unallocated')).toContainText('7.000,00');
    await visible(page, 'nav-add').click();
    await expect(radio(page, 'Ulaşım')).toHaveCount(0);
    await visible(page, 'sheet-close').click();
    await visible(page, 'nav-history').click();
    await expect(rows(page).filter({ hasText: 'Ulaşım' })).toHaveCount(1);

    // Unused → removed for good.
    await visible(page, 'nav-budget').click();
    await budgetRow(page, 'Kitap').locator('[data-testid^="edit-category-"]').click();
    await visible(page, 'category-remove').click();
    await visible(page, 'category-remove-confirm').click();
    await expect(snackbar(page)).toContainText('kaldırıldı');
    await expect(page.locator('[data-testid^="budget-row-"]:visible', { hasText: 'Kitap' })).toHaveCount(0);

    // Restore the archived one.
    await visible(page, 'archived-categories').locator('[data-testid^="restore-"]').first().click();
    await expect(budgetRow(page, 'Ulaşım')).toBeVisible();
  });

  test('past month is read-only; previous plan copies without expenses; empty month can be planned', async ({
    page,
  }) => {
    await onboard(page, { now: '2026-11-20T10:00:00+03:00' });
    await addExpense(page, '1000', 'Market', 'Kasım alışverişi');
    // A month later the app opens on December, which has no plan yet.
    await page.clock.setFixedTime('2026-12-15T10:00:00+03:00');
    await page.reload();
    await expect(visible(page, 'no-plan')).toBeVisible({ timeout: 60_000 });
    await visible(page, 'copy-plan').click();
    await expectHero(page, '40.000');
    await expect(visible(page, 'recent-empty')).toBeVisible();
    await expect.poll(() => categoryRemaining(page, 'Market')).toContain('8.000');

    await visible(page, 'month-prev').click();
    await expectHero(page, '39.000');
    await visible(page, 'nav-budget').click();
    await expect(visible(page, 'budget-past-note')).toBeVisible();
    await expect(visible(page, 'edit-monthly-limit')).toHaveAttribute('aria-disabled', 'true');

    // A future month: create a plan from scratch.
    await visible(page, 'nav-summary').click();
    await visible(page, 'month-today').click();
    await visible(page, 'month-next').click();
    await expect(visible(page, 'no-plan')).toBeVisible();
    await visible(page, 'create-plan').click();
    await typeAmount(page, '20000');
    await visible(page, 'amount-sheet-save').click();
    await expectHero(page, '20.000');
    await visible(page, 'nav-budget').click();
    await expect(visible(page, 'budget-unallocated')).toContainText('20.000,00');
  });
});

// ───────────────────────────── EXPENSES ─────────────────────────────

test.describe('expense management', () => {
  test('whole, kuruş and very large amounts; over budget is shown, never blocked', async ({ page }) => {
    await onboard(page);
    await addExpense(page, '1250', 'Market');
    await addExpense(page, '45,75', 'Yeme & İçme');
    await expectHero(page, '38.704,25');
    // Decimal rules: one separator, two decimals at most.
    await visible(page, 'nav-add').click();
    await typeAmount(page, '1,2,345');
    await expect(visible(page, 'amount-display')).toContainText('1,23');
    await clearAmount(page, 6);
    await typeAmount(page, '999999999999');
    await expect(visible(page, 'amount-display')).toContainText('999.999.999');
    await radio(page, 'Eğlence').click();
    await visible(page, 'save-expense').click();
    await closedSheet(page);
    await expectHero(page, '999.961.294,75'); // 38.704,25 − 999.999.999
    // Over budget: the hero shows the overage with an explicit label + notice (icon + text + color).
    await expect(visible(page, 'hero-notice')).toContainText('999.961.294,75');
    await expect(visible(page, 'hero-notice')).toContainText('aştın');
    await expect.poll(() => categoryRemaining(page, 'Eğlence')).toContain('-₺999.995.999');
  });

  test('double submit saves exactly once', async ({ page }) => {
    await onboard(page);
    await visible(page, 'nav-add').click();
    await typeAmount(page, '300');
    await radio(page, 'Market').click();
    await visible(page, 'save-expense').dblclick();
    await closedSheet(page);
    await expectHero(page, '39.700');
    await visible(page, 'nav-history').click();
    await expect(rows(page)).toHaveCount(1);
  });

  test('repeat entry: last category preselected, rapid adds keep exact totals', async ({ page }) => {
    await onboard(page);
    await addExpense(page, '100', 'Market');
    await visible(page, 'nav-add').click();
    await expect(radio(page, 'Market')).toHaveAttribute('aria-checked', 'true');
    await visible(page, 'sheet-close').click();
    await closedSheet(page);
    for (let i = 0; i < 5; i += 1) await addExpenseQuick(page, '10,10');
    await expectRemaining(page, '39.849,50', 'Market', '7.849,50');
    await visible(page, 'nav-history').click();
    await expect(rows(page)).toHaveCount(6);
  });

  test('edit: change category, date and note', async ({ page }) => {
    await onboard(page);
    await addExpense(page, '200', 'Market');
    await rows(page).first().click();
    await radio(page, 'Ulaşım').click();
    await visible(page, 'expense-more').click();
    await visible(page, 'date-2026-12-14').click();
    await visible(page, 'expense-note').fill('Taksi');
    await visible(page, 'save-expense').click();
    await closedSheet(page);
    await expectRemaining(page, '39.800', 'Market', '8.000');
    await expect.poll(() => categoryRemaining(page, 'Ulaşım')).toContain('2.800');
    await visible(page, 'nav-history').click();
    await expect(visible(page, 'day-total-2026-12-14')).toContainText('200,00');
    await expect(rows(page).first()).toContainText('Taksi');
  });

  test('a date in the previous month moves the expense out of this month', async ({ page }) => {
    await onboard(page, { now: '2026-12-02T10:00:00+03:00' });
    await visible(page, 'nav-add').click();
    await typeAmount(page, '500');
    await radio(page, 'Market').click();
    await visible(page, 'expense-more').click();
    await visible(page, 'date-2026-11-30').click();
    await visible(page, 'save-expense').click();
    await closedSheet(page);
    await expectHero(page, '40.000');
    await visible(page, 'nav-history').click();
    await expect(rows(page)).toHaveCount(0);
    await visible(page, 'history-scope-all').click();
    await expect(visible(page, 'history-scope-all')).toHaveAttribute('aria-checked', 'true');
    await expect(rows(page)).toHaveCount(1);
  });

  test('swipe to delete, undo; consecutive deletes undo only the latest', async ({ page }) => {
    await onboard(page);
    await addExpense(page, '100', 'Market');
    await addExpense(page, '200', 'Yeme & İçme');
    await addExpense(page, '300', 'Ulaşım');
    await expectHero(page, '39.400');
    await visible(page, 'nav-history').click();
    await expect(rows(page)).toHaveCount(3);

    // Swipe left on the Ulaşım row.
    const row = rows(page).filter({ hasText: 'Ulaşım' }).first();
    const box = await row.boundingBox();
    if (!box) throw new Error('row not laid out');
    const cdp = await page.context().newCDPSession(page);
    const y = box.y + box.height / 2;
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
      });
    await touch('touchStart', box.x + box.width - 20);
    for (let i = 1; i <= 12; i += 1) await touch('touchMove', box.x + box.width - 20 - i * 25);
    await touch('touchEnd', box.x + 20);
    await expect(rows(page)).toHaveCount(2);
    await visible(page, 'snackbar-action').click();
    await expect(rows(page)).toHaveCount(3);

    // Two deletes in a row (from the edit sheet): the snackbar's undo restores the second one.
    await rows(page).filter({ hasText: 'Market' }).first().click();
    await visible(page, 'delete-expense').click();
    await visible(page, 'delete-expense-confirm').click();
    await rows(page).filter({ hasText: 'Yeme' }).first().click();
    await visible(page, 'delete-expense').click();
    await visible(page, 'delete-expense-confirm').click();
    await expect(rows(page)).toHaveCount(1);
    await visible(page, 'snackbar-action').click();
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).filter({ hasText: 'Market' })).toHaveCount(0);
    await visible(page, 'nav-summary').click();
    await expectHero(page, '39.500');
  });

  test('notes and history filters: search, category, month / all', async ({ page }) => {
    await onboard(page);
    await addExpense(page, '85', 'Yeme & İçme', 'Kahve dükkanı');
    await addExpense(page, '640', 'Market', 'Haftalık');
    await addExpense(page, '120', 'Market');
    await visible(page, 'nav-history').click();
    await expect(rows(page)).toHaveCount(3);
    await visible(page, 'history-search').fill('kahve');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText('Kahve dükkanı');
    await visible(page, 'history-search').fill('');
    await expect(rows(page)).toHaveCount(3);
    await page.locator('[data-testid^="history-filter-"]:visible', { hasText: 'Market' }).first().click();
    await expect(rows(page)).toHaveCount(2);
    await visible(page, 'history-search').fill('zzz');
    await expect(visible(page, 'history-no-results')).toBeVisible();
    await expect(visible(page, 'history-scope-month')).toHaveAttribute('aria-checked', 'true');
  });
});

// ───────────────────────────── ANALYTICS ─────────────────────────────

test.describe('analytics', () => {
  test('zero spending shows an empty state', async ({ page }) => {
    await onboard(page);
    await visible(page, 'nav-analysis').click();
    await expect(visible(page, 'analysis-empty')).toBeVisible();
  });

  test('chart legend and list agree; totals add up; shares', async ({ page }) => {
    await onboard(page);
    await addExpense(page, '750', 'Market');
    await addExpense(page, '500', 'Ulaşım');
    await addExpense(page, '250', 'Yeme & İçme');
    await visible(page, 'nav-analysis').click();
    await expect(visible(page, 'analysis-total')).toHaveAttribute('aria-label', '₺1.500,00');
    const legend = page.locator('[data-testid^="distribution-row-"]:visible');
    await expect(legend).toHaveCount(3);
    // Sorted by amount, largest first; share and count per category.
    await expect(legend.first()).toContainText('Market');
    await expect(legend.filter({ hasText: 'Market' })).toContainText('750,00');
    await expect(legend.filter({ hasText: 'Market' })).toContainText('1 harcama · %50');
    await expect(legend.last()).toContainText('Yeme');
    await expect(legend.filter({ hasText: 'Ulaşım' })).toContainText('500,00');
    await expect(legend.filter({ hasText: 'Yeme' })).toContainText('250,00');
    // History holds the same three amounts.
    await visible(page, 'nav-history').click();
    await expect(visible(page, 'day-total-2026-12-15')).toContainText('1.500,00');
  });

  test('exactly 100 % is "near the limit"; one kuruş more is over', async ({ page }) => {
    await onboard(page);
    await addExpense(page, '3000', 'Ulaşım');
    await expect.poll(() => categoryRemaining(page, 'Ulaşım')).toContain('0,00');
    await expect(page.locator('[data-testid^="category-status-"]:visible').first()).toContainText(
      'Limite yakın',
    );
    await addExpense(page, '0,01', 'Ulaşım');
    await expect.poll(() => categoryRemaining(page, 'Ulaşım')).toContain('-₺0,01');
    await expect(page.locator('[data-testid^="category-status-"]:visible').first()).toContainText(
      'Limit aşıldı',
    );
    // Over-budget categories come first on the dashboard (DA-5).
    await expect(page.locator('[data-testid^="category-remaining-"]:visible').first()).toHaveAttribute(
      'aria-label',
      /0,01/,
    );
    await visible(page, 'nav-analysis').click();
    await expect(visible(page, 'analysis-total')).toHaveAttribute('aria-label', '₺3.000,01');
  });

  test('forecast hidden on day 2, exact on the last day of the month', async ({ page }) => {
    await onboard(page, { now: '2026-12-02T10:00:00+03:00' });
    await addExpense(page, '500', 'Market');
    await visible(page, 'nav-analysis').click();
    await expect(visible(page, 'forecast-not-enough')).toBeVisible();
    await page.clock.setFixedTime('2026-12-31T21:00:00+03:00');
    await page.reload();
    await expectHero(page, '39.500', 60_000);
    // Last day: one day left, so today's allowance is the whole remainder.
    await expect(visible(page, 'hero-daily')).toHaveAttribute('aria-label', /39\.500/);
    await visible(page, 'nav-analysis').click();
    await expect(visible(page, 'analysis-forecast')).toContainText('500,00');
  });

  test('comparison: same days of the previous month, never days before tracking (R6)', async ({ page }) => {
    await onboard(page, { now: '2026-11-10T10:00:00+03:00' });
    await addExpense(page, '1000', 'Market');
    await page.clock.setFixedTime('2026-12-10T10:00:00+03:00');
    await page.reload();
    await expect(visible(page, 'no-plan')).toBeVisible({ timeout: 60_000 });
    await visible(page, 'copy-plan').click();
    await expectHero(page, '40.000');
    await addExpense(page, '1500', 'Market');
    await visible(page, 'nav-analysis').click();
    // 1–10 Dec vs 1–10 Nov: tracking began on 10 Nov, so no percentage is invented.
    await expect(visible(page, 'analysis-change')).toContainText('takip başlamadan önceydi');

    await page.clock.setFixedTime('2027-01-10T10:00:00+03:00');
    await page.reload();
    await expect(visible(page, 'no-plan')).toBeVisible({ timeout: 60_000 });
    await visible(page, 'copy-plan').click();
    await expectHero(page, '40.000');
    await addExpense(page, '500', 'Market');
    await visible(page, 'nav-analysis').click();
    // 1–10 Jan (₺500) vs 1–10 Dec (₺1.500), across the year boundary.
    await expect(visible(page, 'analysis-change')).toContainText('%66 daha az');
    await expect(visible(page, 'analysis-previous')).toContainText('1.500,00');
    await visible(page, 'analysis-period-lastMonth').click();
    await expect(visible(page, 'analysis-total')).toHaveAttribute('aria-label', '₺1.500,00');
  });
});

// ───────────────────────────── SETTINGS ─────────────────────────────

test.describe('settings', () => {
  test('theme, haptics and reduced motion persist across a restart', async ({ page }) => {
    await onboard(page);
    await openSettings(page);
    await visible(page, 'theme-dark').click();
    await visible(page, 'motion-on').click();
    await visible(page, 'settings-haptics').click();
    await expect(visible(page, 'settings-haptics')).toHaveAttribute('aria-checked', 'false');
    await page.waitForTimeout(300);
    await page.reload(); // the web build reopens on the same route (settings)
    await expect(visible(page, 'settings-screen')).toBeVisible({ timeout: 60_000 });
    await expect(visible(page, 'theme-dark')).toHaveAttribute('aria-checked', 'true');
    await expect(visible(page, 'motion-on')).toHaveAttribute('aria-checked', 'true');
    await expect(visible(page, 'settings-haptics')).toHaveAttribute('aria-checked', 'false');
  });

  test('JSON backup → restore into another install; CSV export guards formulas', async ({
    page,
    browser,
  }, info) => {
    await onboard(page);
    await addExpense(page, '750', 'Market', '=1+1');
    await addExpense(page, '500', 'Ulaşım');
    await openSettings(page);
    const [backupDownload] = await Promise.all([
      page.waitForEvent('download'),
      visible(page, 'settings-backup').click(),
    ]);
    const backupText = await (
      await backupDownload.createReadStream()
    )
      .toArray()
      .then((c) => Buffer.concat(c));
    const backup = JSON.parse(backupText.toString('utf8')) as {
      format: string;
      data: { expenses: unknown[]; categories: unknown[] };
    };
    expect(backup.format).toBe('walio-backup');
    expect(backup.data.expenses).toHaveLength(2);

    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      visible(page, 'settings-csv').click(),
    ]);
    const csv = Buffer.concat(await (await csvDownload.createReadStream()).toArray()).toString('utf8');
    // Turkish spreadsheet conventions: ';' between cells, decimal comma.
    expect(csv).toContain(';"750,00";TRY;');
    expect(csv).toContain(`"'=1+1"`);

    // Second, separate install (fresh context = its own database) with different data.
    const other = await browser.newContext({
      baseURL: info.project.use.baseURL,
      viewport: { width: 390, height: 844 },
      locale: 'tr-TR',
      timezoneId: 'Europe/Istanbul',
      reducedMotion: 'reduce',
    });
    const page2 = await other.newPage();
    await onboard(page2, { limit: '10000', allocations: [] });
    await openSettings(page2);
    const chooser = page2.waitForEvent('filechooser');
    await visible(page2, 'settings-restore').click();
    await (
      await chooser
    ).setFiles({
      name: 'walio-backup.json',
      mimeType: 'application/json',
      buffer: backupText,
    });
    await expect(visible(page2, 'restore-dialog')).toBeVisible();
    await visible(page2, 'restore-dialog-confirm').click();
    await expect(snackbar(page2)).toBeVisible();
    await visible(page2, 'settings-back').click();
    await expectHero(page2, '38.750');
    await other.close();
  });

  test('broken JSON, corrupt and newer backups are refused; data stays unchanged', async ({ page }) => {
    await onboard(page);
    await addExpense(page, '100', 'Market');
    await openSettings(page);
    const tryRestore = async (content: string) => {
      const chooser = page.waitForEvent('filechooser');
      await visible(page, 'settings-restore').click();
      await (
        await chooser
      ).setFiles({
        name: 'x.json',
        mimeType: 'application/json',
        buffer: Buffer.from(content),
      });
      await expect(snackbar(page)).toBeVisible();
      const text = (await snackbar(page).textContent()) ?? '';
      await expect(page.locator('[data-testid="restore-dialog"]:visible')).toHaveCount(0);
      return text;
    };
    expect(await tryRestore('{ not json')).toContain('geçerli bir Walio yedeği değil');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      visible(page, 'settings-backup').click(),
    ]);
    const good = JSON.parse(
      Buffer.concat(await (await download.createReadStream()).toArray()).toString('utf8'),
    ) as { schemaVersion: number; data: { expenses: { categoryId: string }[] } };
    const corrupt = structuredClone(good);
    corrupt.data.expenses[0]!.categoryId = 'ghost';
    expect(await tryRestore(JSON.stringify(corrupt))).toContain('geçerli bir Walio yedeği değil');
    expect(await tryRestore(JSON.stringify({ ...good, schemaVersion: 999 }))).toContain('daha yeni');
    await visible(page, 'settings-back').click();
    await expectHero(page, '39.900');
  });

  test('reset needs two confirmations; cancelling keeps data', async ({ page }) => {
    await onboard(page);
    await addExpense(page, '100', 'Market');
    await openSettings(page);
    await visible(page, 'settings-reset').click();
    await visible(page, 'reset-dialog-cancel').click();
    await visible(page, 'settings-reset').click();
    await visible(page, 'reset-dialog-confirm').click();
    await visible(page, 'reset-final-dialog-cancel').click();
    await visible(page, 'settings-back').click();
    await expectHero(page, '39.900');
    await openSettings(page);
    await visible(page, 'settings-reset').click();
    await visible(page, 'reset-dialog-confirm').click();
    await visible(page, 'reset-final-dialog-confirm').click();
    await expect(visible(page, 'onboarding-welcome')).toBeVisible({ timeout: 30_000 });
    await page.reload();
    await expect(visible(page, 'onboarding-welcome')).toBeVisible({ timeout: 60_000 });
  });
});

// ──────────────── BUDGET, CATEGORY DETAIL, HISTORY ────────────────

const idOfRow = async (page: Page, name: string) =>
  ((await budgetRow(page, name).getAttribute('data-testid')) ?? '').slice('budget-row-'.length);

async function addOn(page: Page, amount: string, category: string, date: string) {
  await visible(page, 'nav-add').click();
  await typeAmount(page, amount);
  await radio(page, category).click();
  await visible(page, 'expense-more').click();
  await visible(page, `date-${date}`).click();
  await visible(page, 'save-expense').click();
  await closedSheet(page);
}

test.describe('budget tab and category detail', () => {
  test('limit sheet: slider + exact entry, live impact, Vazgeç discards; detail edits and adds', async ({
    page,
  }) => {
    await onboard(page); // 40.000; Market 8.000 … unallocated 4.000
    await visible(page, 'nav-budget').click();
    await expect(visible(page, 'budget-donut')).toBeVisible();
    await expect(visible(page, 'budget-unallocated')).toContainText('4.000,00');
    const market = await idOfRow(page, 'Market');

    // Exact entry with live impact; Vazgeç writes nothing.
    await visible(page, `category-limit-${market}`).click();
    await expect(visible(page, 'amount-sheet-slider')).toBeVisible();
    await editAmountSheet(page, '9000');
    await expect(visible(page, 'impact-category')).toHaveAttribute(
      'aria-label',
      /₺8\.000,00 iken ₺9\.000,00/,
    );
    await expect(visible(page, 'impact-unallocated')).toHaveAttribute(
      'aria-label',
      /₺4\.000,00 iken ₺3\.000,00/,
    );
    await visible(page, 'amount-sheet-cancel').click();
    await expect(visible(page, 'budget-unallocated')).toContainText('4.000,00');
    // The edited row is the donut's selection (chart ↔ list in sync).
    await expect(visible(page, 'budget-donut-selected')).toContainText('Market');

    await visible(page, `category-limit-${market}`).click();
    await editAmountSheet(page, '9000');
    await visible(page, 'amount-sheet-save').click();
    await expect(visible(page, 'budget-unallocated')).toContainText('3.000,00');

    // Category detail: add with the category preselected, then edit the limit below the spend.
    await visible(page, `budget-open-${market}`).click();
    await expect(visible(page, 'category-detail')).toBeVisible();
    await expect(visible(page, 'detail-remaining')).toHaveAttribute('aria-label', /9\.000,00/);
    await visible(page, 'detail-add').click();
    await expect(radio(page, 'Market')).toHaveAttribute('aria-checked', 'true');
    await typeAmount(page, '750');
    await expect(visible(page, 'preview-category')).toHaveAttribute(
      'aria-label',
      /₺9\.000,00 iken ₺8\.250,00/,
    );
    await visible(page, 'save-expense').click();
    await closedSheet(page);
    await expect(visible(page, 'detail-remaining')).toHaveAttribute('aria-label', /8\.250,00/);
    await expect(visible(page, 'detail-used')).toHaveAttribute('aria-label', /%8,3/);

    await visible(page, 'detail-edit-limit').click();
    await editAmountSheet(page, '500');
    await visible(page, 'amount-sheet-save').click();
    // Spending above a limit is valid: the detail says by how much (P6a: 250 of 500 = %50 over).
    await expect(visible(page, 'detail-remaining')).toHaveAttribute('aria-label', /Limit aşımı: ₺250,00/);
    await expect(visible(page, 'detail-used')).toHaveAttribute('aria-label', /Aşım: %50/);
    await visible(page, 'detail-back').click();
  });
});

test.describe('history date range', () => {
  test('inclusive range from the calendar, filtered vs month total, clear, no results vs empty', async ({
    page,
  }) => {
    await onboard(page); // today = 15 Dec 2026
    await visible(page, 'nav-history').click();
    await expect(visible(page, 'history-empty')).toBeVisible();
    await addOn(page, '100', 'Market', '2026-12-10');
    await addOn(page, '200', 'Market', '2026-12-12');
    await addOn(page, '300,50', 'Yeme & İçme', '2026-12-13');
    await addExpense(page, '400', 'Ulaşım');
    await visible(page, 'nav-history').click();
    await expect(rows(page)).toHaveCount(4);
    await expect(visible(page, 'history-totals')).toContainText('Ay toplamı');
    await expect(visible(page, 'history-total')).toHaveText('₺1.000,50');

    await visible(page, 'history-scope-range').click();
    await expect(visible(page, 'range-sheet')).toBeVisible();
    await visible(page, 'day-2026-12-10').click();
    await visible(page, 'day-2026-12-12').click();
    await expect(visible(page, 'range-summary')).toContainText('10 Ara');
    await expect(visible(page, 'range-summary')).toContainText('12 Ara 2026');
    // Future days cannot be picked.
    await expect(visible(page, 'day-2026-12-16')).toHaveAttribute('aria-disabled', 'true');
    await visible(page, 'range-apply').click();
    await expect(rows(page)).toHaveCount(2); // both ends included
    await expect(visible(page, 'history-totals')).toContainText('Filtrelenmiş toplam');
    await expect(visible(page, 'history-total')).toHaveText('₺300,00');

    // One day; then category on top of the range.
    await visible(page, 'history-range').click();
    await visible(page, 'day-2026-12-13').click();
    await visible(page, 'range-apply').click();
    await expect(rows(page)).toHaveCount(1);
    await expect(visible(page, 'history-total')).toHaveText('₺300,50');
    await page.locator('[data-testid^="history-filter-"]:visible', { hasText: 'Market' }).first().click();
    await expect(visible(page, 'history-no-results')).toBeVisible();

    await visible(page, 'history-clear').click();
    await expect(visible(page, 'history-scope-month')).toHaveAttribute('aria-checked', 'true');
    await expect(rows(page)).toHaveCount(4);
    await expect(visible(page, 'history-total')).toHaveText('₺1.000,50');
  });
});
