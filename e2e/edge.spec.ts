import { expect, test, type Page } from '@playwright/test';

import { auditLayout, type LayoutIssue } from './helpers';
import { addExpense, onboard, visible } from './realApp';

/**
 * Extremes on the smallest phone (320×568), both themes: the longest allowed user and
 * category names (40 / 24 characters), an amount near the maximum and a 1.3 text scale. Every
 * tab must stay free of clipped, ellipsized or off-screen text.
 */
const LONG_USER = 'Şükrüye Gülümser Çağlayan Öztürkoğulları'; // 40
const LONG_CATEGORY = 'Çocuk Eğitimi ve Kurslar'; // 24

// eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured fixtures argument
test.beforeEach(({}, info) => {
  test.skip(!info.project.name.startsWith('narrow-320'), 'extremes run on the narrowest phone');
  test.setTimeout(240_000);
});

async function audit(page: Page, screen: string, issues: (LayoutIssue & { screen: string })[]) {
  await page.waitForTimeout(300);
  await page.screenshot({
    path: `e2e/.artifacts/edge/${test.info().project.name}-${screen}.png`,
    fullPage: false,
  });
  for (const issue of await auditLayout(page)) issues.push({ ...issue, screen });
}

test('longest names, huge amounts and large text keep every tab readable', async ({ page }) => {
  await onboard(page);
  await visible(page, 'nav-summary').click();
  await visible(page, 'open-settings').click();
  await visible(page, 'settings-name').fill(LONG_USER);
  await visible(page, 'settings-name').press('Enter');
  await visible(page, 'settings-back').click();

  await visible(page, 'nav-budget').click();
  await visible(page, 'add-category').click();
  await visible(page, 'category-name').fill(LONG_CATEGORY);
  await visible(page, 'category-save').click();
  await addExpense(page, '987654321,99', LONG_CATEGORY, 'Uzun bir not: dönem ücreti ve kitap seti');
  await addExpense(page, '0,01', 'Market');

  await page.goto('/?fontScale=1.3'); // dev-only web hook: large system text; data persists
  await expect(visible(page, 'nav-summary')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(LONG_USER, { exact: false }).filter({ visible: true }).first()).toBeVisible();

  const issues: (LayoutIssue & { screen: string })[] = [];
  await audit(page, 'dashboard', issues);
  for (const tab of ['budget', 'history', 'analysis'] as const) {
    await visible(page, `nav-${tab}`).click();
    await audit(page, tab, issues);
  }
  await expect(page.getByText(LONG_CATEGORY).filter({ visible: true }).first()).toBeVisible();
  await page.locator('[data-testid^="distribution-row-"]:visible').first().scrollIntoViewIfNeeded();
  await audit(page, 'analysis-distribution', issues);
  // Single-line rows truncate long NAMES and NOTES by design (full text in their a11y label /
  // detail screen). Anything else — an amount, a broken word, overflow — is a defect.
  const NOTE = 'Uzun bir not';
  const byDesign = (i: LayoutIssue) =>
    (i.kind === 'ellipsis' || i.kind === 'clipped-text') &&
    (i.detail === 'brand-name' || i.detail === LONG_CATEGORY || i.detail.includes(NOTE));
  expect(issues.filter((i) => !byDesign(i))).toEqual([]);
});
