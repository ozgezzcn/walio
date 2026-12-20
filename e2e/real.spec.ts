import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { auditLayout, type LayoutIssue } from './helpers';
import { addExpense, expectHero, onboard, typeAmount, visible } from './realApp';

/**
 * Visual QA of the REAL app (Phases 5–9) on every viewport × theme: each screen is audited for
 * clipping, ellipsis, off-screen text, broken words and small targets. Full screenshots are kept
 * for a review subset of projects (`REAL_CAPTURE` env var widens it).
 */
const CAPTURE = new Set(
  (process.env.REAL_CAPTURE ?? 'iphone-13-light,iphone-13-dark,narrow-320-light,narrow-320-dark').split(','),
);
/** Expo's dev-only LogBox toast (Reanimated dev warnings) is not part of the app. */
const HIDE_DEV_OVERLAY = '#error-toast { display: none !important; }';
const OUT = process.env.REAL_OUT ?? 'e2e/.artifacts/real';

async function scrollTo(page: Page, tab: string, where: 'top' | 'end') {
  await page.evaluate(
    ([id, pos]) => {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (el) el.scrollTop = pos === 'end' ? el.scrollHeight : 0;
    },
    [tab, where] as const,
  );
  await page.waitForTimeout(150);
}

test('real app screens: layout audit + capture', async ({ page }, info) => {
  test.setTimeout(300_000);
  const issues: (LayoutIssue & { screen: string })[] = [];
  const shoot = async (screen: string) => {
    await page.waitForTimeout(250);
    for (const issue of await auditLayout(page)) issues.push({ ...issue, screen });
    if (CAPTURE.has(info.project.name)) {
      await page.screenshot({
        path: path.join(OUT, info.project.name, `${screen}.png`),
        style: HIDE_DEV_OVERLAY,
      });
    }
  };

  await onboard(page, shoot);
  await addExpense(page, '750', 'Market', 'Haftalık alışveriş');
  await addExpense(page, '500', 'Ulaşım');
  await addExpense(page, '2450,5', 'Yeme & İçme', 'Akşam yemeği');
  await expectHero(page, '36.299,50');
  await shoot('main-1-dashboard');
  await scrollTo(page, 'tab-summary', 'end');
  await shoot('main-2-dashboard-end');

  // Expense sheet with preview + date/note section
  await visible(page, 'nav-add').click();
  await typeAmount(page, '1250');
  await page
    .locator('[data-testid="expense-sheet"]:visible')
    .getByRole('radio', { name: 'Market', exact: true })
    .click();
  await expect(visible(page, 'expense-preview')).toBeVisible();
  await shoot('sheet-1-preview');
  await visible(page, 'expense-more').click();
  await shoot('sheet-2-more');
  await visible(page, 'sheet-close').click();
  await expect(page.locator('[data-testid="expense-sheet"]:visible')).toHaveCount(0, { timeout: 10_000 });

  await visible(page, 'nav-budget').click();
  await shoot('main-3-budget');
  await scrollTo(page, 'tab-budget', 'end');
  await shoot('main-4-budget-end');
  await visible(page, 'edit-monthly-limit').click();
  await shoot('sheet-3-limit');
  await visible(page, 'amount-sheet-close').click();
  await visible(page, 'add-category').click();
  await shoot('sheet-4-category-editor');
  await visible(page, 'category-editor-close').click();

  await visible(page, 'nav-analysis').click();
  await expect(visible(page, 'analysis-total')).toHaveAttribute('aria-label', '₺3.700,50');
  await shoot('main-5-analysis');
  await scrollTo(page, 'tab-analysis', 'end');
  await shoot('main-6-analysis-end');

  await visible(page, 'nav-history').click();
  await expect(page.locator('[data-testid^="expense-row-"]:visible')).toHaveCount(3);
  await shoot('main-7-history');
  await page.locator('[data-testid^="history-filter-"]:visible', { hasText: 'Market' }).first().click();
  await expect(page.locator('[data-testid^="expense-row-"]:visible')).toHaveCount(1);
  await shoot('main-10-history-filter');
  await page.locator('[data-testid^="history-filter-"]:visible', { hasText: 'Market' }).first().click();
  // Edit an existing expense (sheet in edit mode, note visible).
  await page.locator('[data-testid^="expense-row-"]:visible', { hasText: 'Market' }).first().click();
  await expect(visible(page, 'delete-expense')).toBeVisible();
  await shoot('sheet-5-edit');
  await visible(page, 'sheet-close').click();
  await expect(page.locator('[data-testid="expense-sheet"]:visible')).toHaveCount(0, { timeout: 10_000 });

  await visible(page, 'nav-summary').click();
  await scrollTo(page, 'tab-summary', 'top');
  await page.locator('[data-testid^="category-row-"]:visible').first().click();
  await expect(visible(page, 'category-detail')).toBeVisible();
  await shoot('detail-1-category');
  await visible(page, 'detail-back').click();

  await visible(page, 'open-settings').click();
  await expect(visible(page, 'settings-screen')).toBeVisible();
  await shoot('settings-1-top');
  await page.mouse.wheel(0, 3000);
  await page.evaluate(() => {
    for (const el of Array.from(document.querySelectorAll('[data-testid="settings-screen"] div'))) {
      if (el.scrollHeight > el.clientHeight + 10) el.scrollTop = el.scrollHeight;
    }
  });
  await shoot('settings-2-bottom');
  // Backup → restore preview dialog (cancelled) and the first reset confirmation (cancelled).
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    visible(page, 'settings-backup').click(),
  ]);
  const backup = Buffer.concat(await (await download.createReadStream()).toArray());
  const chooser = page.waitForEvent('filechooser');
  await visible(page, 'settings-restore').click();
  await (await chooser).setFiles({ name: 'walio-backup.json', mimeType: 'application/json', buffer: backup });
  await expect(visible(page, 'restore-dialog')).toBeVisible();
  await shoot('settings-3-restore-dialog');
  await visible(page, 'restore-dialog-cancel').click();
  await visible(page, 'settings-reset').click();
  await expect(visible(page, 'reset-dialog')).toBeVisible();
  await shoot('settings-4-reset-dialog');
  await visible(page, 'reset-dialog-cancel').click();
  await visible(page, 'settings-back').click();

  await visible(page, 'month-next').click();
  await expect(visible(page, 'no-plan')).toBeVisible();
  await shoot('main-8-no-plan');
  await visible(page, 'month-prev').click();
  await visible(page, 'month-prev').click();
  await shoot('main-9-past-month');

  expect(issues).toEqual([]);
});
