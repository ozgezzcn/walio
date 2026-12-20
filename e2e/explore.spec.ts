import { expect, test, type Page } from '@playwright/test';

import { auditLayout } from './helpers';
import {
  addExpense,
  categoryRemaining,
  clearAmount,
  expectHero,
  onboard,
  typeAmount,
  visible,
} from './realApp';

/**
 * Exploratory QA kept as regression: user behaviour the scripted flows do not combine.
 * Expected money values are computed HERE from integer kuruş (independent of src/domain) and
 * compared with what Özet, Bütçe, Analiz and Geçmiş show. Fresh browser context = isolated DB.
 */
// eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured fixtures argument
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'iphone-13-light', 'functional exploration runs once');
  test.setTimeout(240_000);
});

const rows = (page: Page) => page.locator('[data-testid^="expense-row-"]:visible');
const sheetClosed = (page: Page) =>
  expect(page.locator('[data-testid="expense-sheet"]:visible')).toHaveCount(0, { timeout: 10_000 });

/** Independent TR formatter: 123456 → "1.234,56" (sign handled by the caller). */
function tr(kurus: number): string {
  const abs = Math.abs(kurus);
  const lira = String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${lira},${String(abs % 100).padStart(2, '0')}`;
}

/** Same in English grouping: 123456 → "1,234.56". */
function en(kurus: number): string {
  const abs = Math.abs(kurus);
  const major = String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${major}.${String(abs % 100).padStart(2, '0')}`;
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function editAmount(page: Page, note: string, digits: string) {
  await rows(page).filter({ hasText: note }).first().click();
  await expect(visible(page, 'expense-sheet')).toBeVisible();
  await clearAmount(page, 14);
  await typeAmount(page, digits);
  await visible(page, 'save-expense').click();
  await sheetClosed(page);
}

async function analysisTotal(page: Page) {
  await visible(page, 'nav-analysis').click();
  return (await visible(page, 'analysis-total').getAttribute('aria-label')) ?? '';
}

test('every screen agrees with independently computed totals through edit, re-edit, move, delete, undo', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await onboard(page, { now: '2026-12-02T10:00:00+03:00' }); // limit 40.000; Market 8.000, Yeme 6.000, Ulaşım 3.000, Ev 15.000, Eğlence 4.000
  const LIMIT = 4_000_000;

  await addExpense(page, '0,01', 'Market', 'kuruş testi');
  await addExpense(page, '1234,56', 'Yeme & İçme', 'akşam yemeği');
  await addExpense(page, '7999,99', 'Market', 'büyük alışveriş');
  await addExpense(page, '3000,01', 'Ulaşım', 'yıllık kart');
  // Market: 1 + 799_999 = 800_000 → exactly at its limit; Ulaşım 300_001 → over by 1 kuruş.
  let spent = 1 + 123_456 + 799_999 + 300_001;
  await expectHero(page, tr(LIMIT - spent));
  await expect.poll(() => categoryRemaining(page, 'Market')).toContain('0,00');
  await expect.poll(() => categoryRemaining(page, 'Ulaşım')).toContain('-₺0,01');
  // Mid-month the Ulaşım move below gives it back: 3.000,00 left again.

  // The same expense edited three times in a row (amount, amount, then category).
  await visible(page, 'nav-history').click();
  await editAmount(page, 'akşam yemeği', '1000');
  await editAmount(page, 'akşam yemeği', '1000,5');
  spent += 100_050 - 123_456;
  await rows(page).filter({ hasText: 'akşam yemeği' }).first().click();
  await page
    .locator('[data-testid="expense-sheet"]:visible')
    .getByRole('radio', { name: 'Eğlence', exact: true })
    .click();
  await visible(page, 'save-expense').click();
  await sheetClosed(page);
  await expect(visible(page, 'history-total')).toContainText(tr(spent));

  // Moving an expense to last month removes it from this month everywhere, but not from "all".
  await rows(page).filter({ hasText: 'yıllık kart' }).first().click();
  // An expense with a note opens with its details already expanded.
  await expect(visible(page, 'date-2026-11-30')).toBeVisible();
  await visible(page, 'date-2026-11-30').click();
  await visible(page, 'save-expense').click();
  await sheetClosed(page);
  spent -= 300_001;
  await expect(visible(page, 'history-total')).toContainText(tr(spent));
  await expect(rows(page).filter({ hasText: 'yıllık kart' })).toHaveCount(0);
  await visible(page, 'history-scope-all').click();
  await expect(rows(page).filter({ hasText: 'yıllık kart' })).toHaveCount(1);
  await visible(page, 'history-scope-month').click();

  // Delete + undo returns to the same totals; delete without undo removes it.
  await rows(page).filter({ hasText: 'kuruş testi' }).first().click();
  await visible(page, 'delete-expense').click();
  await visible(page, 'delete-expense-confirm').click();
  await expect(visible(page, 'history-total')).toContainText(tr(spent - 1));
  await visible(page, 'snackbar-action').click();
  await expect(visible(page, 'history-total')).toContainText(tr(spent));

  await visible(page, 'nav-summary').click();
  await expectHero(page, tr(LIMIT - spent));
  await expect.poll(() => categoryRemaining(page, 'Ulaşım')).toContain('3.000,00');
  expect(await analysisTotal(page)).toContain(tr(spent));
  await visible(page, 'nav-budget').click();
  await expect(visible(page, 'budget-unallocated')).toContainText('4.000,00'); // limits untouched

  // Restart: everything persists.
  await page.reload();
  await expectHero(page, tr(LIMIT - spent), 60_000);
  expect(errors).toEqual([]);
});

test('impatient user: closing unsaved sheets, invalid amounts, fast tab switching', async ({ page }) => {
  const errors = collectErrors(page);
  await onboard(page);

  // Invalid amounts can never be saved.
  await visible(page, 'nav-add').click();
  for (const digits of ['0', '0,00', ',']) {
    await typeAmount(page, digits);
    await page
      .locator('[data-testid="expense-sheet"]:visible')
      .getByRole('radio', { name: 'Market', exact: true })
      .click();
    await visible(page, 'save-expense').click({ force: true });
    await expect(page.locator('[data-testid="expense-sheet"]:visible')).toHaveCount(1);
    await clearAmount(page, 6);
  }
  // Leaving without saving records nothing; reopening shows the kept draft, which can be cleared.
  await typeAmount(page, '250');
  await visible(page, 'sheet-close').click();
  await sheetClosed(page);
  await expectHero(page, '40.000');
  await visible(page, 'nav-add').click();
  await expect(visible(page, 'amount-display')).toContainText('250');
  await clearAmount(page, 3);
  await visible(page, 'sheet-close').click();
  await sheetClosed(page);

  // Fast tab switching while the app is busy, twice around.
  for (let i = 0; i < 2; i += 1)
    for (const tab of ['budget', 'analysis', 'history', 'summary'] as const)
      await page.locator(`[data-testid="nav-${tab}"]:visible`).first().click({ delay: 0 });
  await expect(visible(page, 'hero-remaining')).toBeVisible();
  await addExpense(page, '99,99', 'Market');
  await expectHero(page, '39.900,01');
  expect(errors).toEqual([]);
});

test('English + dark theme persist across a restart; amounts, search and filters follow', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await onboard(page);
  await addExpense(page, '640', 'Market', 'weekly shop');
  await addExpense(page, '85,5', 'Yeme & İçme', 'coffee');
  await addExpense(page, '120', 'Market');

  await visible(page, 'nav-summary').click();
  await visible(page, 'open-settings').click();
  await visible(page, 'language-en').click();
  await visible(page, 'theme-dark').click();
  await page.goto('/'); // restart at the app root (a web reload would stay on /settings)
  await expect(visible(page, 'nav-summary')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('html')).toHaveAttribute('lang', /en/);
  await expectHero(page, en(4_000_000 - 84_550), 60_000);

  // Combined filters: translated category search + category chip + note search.
  await visible(page, 'nav-history').click();
  await expect(rows(page)).toHaveCount(3);
  await visible(page, 'history-search').fill('groceries'); // "Market" in English
  await expect(rows(page)).toHaveCount(2);
  await expect(visible(page, 'history-total')).toContainText(en(76_000));
  await visible(page, 'history-search').fill('weekly');
  await expect(rows(page)).toHaveCount(1);
  await expect(visible(page, 'history-total')).toContainText(en(64_000));

  // English screens: no clipped amounts or broken words.
  const issues: { kind: string; detail: string; tab: string }[] = [];
  for (const tab of ['summary', 'budget', 'analysis', 'history'] as const) {
    await visible(page, `nav-${tab}`).click();
    await page.waitForTimeout(300);
    issues.push(...(await auditLayout(page)).map((i) => ({ ...i, tab })));
  }
  expect(issues).toEqual([]);
  expect(errors).toEqual([]);
});
