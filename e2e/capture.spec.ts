import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { test, type Page } from '@playwright/test';

import { byId, openApp, setFontScale, tap } from './helpers';

/**
 * Screenshot capture for review (`npm run capture:screenshots`, web render).
 * Every project writes to e2e/.artifacts/screens/<project>/.
 */

async function shot(page: Page, name: string) {
  const dir = path.join('e2e', '.artifacts', 'screens', test.info().project.name);
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${name}.png`) });
}

async function scrollSummary(page: Page, to: 'categories' | 'end') {
  await page.evaluate((target) => {
    const scroller = document.querySelector('[data-testid="tab-summary"]');
    if (!scroller) return;
    if (target === 'end') scroller.scrollTop = scroller.scrollHeight;
    else document.querySelector('[data-testid^="category-remaining-"]')?.scrollIntoView({ block: 'start' });
  }, to);
  await page.waitForTimeout(200);
}

test('capture: dashboard, categories, navigation', async ({ page }) => {
  await openApp(page);
  await shot(page, '01-dashboard');
  await scrollSummary(page, 'categories');
  await shot(page, '02-categories');
  await scrollSummary(page, 'end');
  await shot(page, '03-bottom-navigation');
  for (const tab of ['budget', 'analysis', 'history'] as const) {
    await tap(page, `nav-${tab}`);
    await shot(page, `04-tab-${tab}`);
  }
});

test('capture: expense sheet, preview, warning and over budget', async ({ page }) => {
  await openApp(page);
  await tap(page, 'nav-add');
  await page.waitForTimeout(300);
  await shot(page, '05-expense-sheet');
  for (const key of ['7', '5', '0']) await tap(page, `keypad-${key}`);
  await tap(page, 'chip-cat-market');
  await shot(page, '06-expense-preview');
  await tap(page, 'sheet-close');
  await byId(page, 'save-expense').waitFor({ state: 'hidden' });

  // Food is already near its limit in the demo data: the warning state.
  await scrollSummary(page, 'categories');
  await shot(page, '07-warning-state');

  // Push transport and the month over their limits. The dismissed 750 draft is kept: clear it.
  await tap(page, 'nav-add');
  for (let i = 0; i < 4; i += 1) await tap(page, 'keypad-backspace');
  for (const key of ['2', '5', '0', '0', '0']) await tap(page, `keypad-${key}`);
  await tap(page, 'chip-cat-transport');
  await tap(page, 'save-expense');
  await byId(page, 'save-expense').waitFor({ state: 'hidden' });
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="tab-summary"]');
    if (el) el.scrollTop = 0;
  });
  await shot(page, '08-over-budget');
  await scrollSummary(page, 'categories');
  await shot(page, '09-over-budget-categories');
});

test('capture: large text (dev override 1.3 / 2.0)', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="tab-summary"]');
    if (el) el.scrollTop = el.scrollHeight;
  });
  await setFontScale(page, 1.3);
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="tab-summary"]');
    if (el) el.scrollTop = 0;
  });
  await shot(page, '10-font-1.3');
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="tab-summary"]');
    if (el) el.scrollTop = el.scrollHeight;
  });
  await tap(page, 'dev-font-scale');
  await tap(page, 'dev-font-scale');
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="tab-summary"]');
    if (el) el.scrollTop = 0;
  });
  await shot(page, '11-font-2.0');
});

test('capture: budget states', async ({ page }) => {
  for (const scenario of ['empty', 'warning', 'exact', 'over', 'extreme', 'large', 'unbudgeted']) {
    await openApp(page, scenario);
    await page.waitForTimeout(150);
    await shot(page, `20-state-${scenario}`);
    if (scenario === 'unbudgeted' || scenario === 'extreme') {
      await scrollSummary(page, 'categories');
      await shot(page, `21-state-${scenario}-categories`);
    }
  }
});

test('capture: expense entry, save and success', async ({ page }) => {
  await openApp(page);
  await tap(page, 'nav-add');
  await page.waitForTimeout(300);
  for (const key of ['1', '2', '5', '0']) await tap(page, `keypad-${key}`);
  await shot(page, '22-amount-entry');
  await tap(page, 'chip-cat-food');
  await shot(page, '23-category-selected');
  await tap(page, 'save-expense');
  await byId(page, 'expense-success').waitFor({ state: 'visible' });
  await shot(page, '24-save-success');
  await byId(page, 'save-expense').waitFor({ state: 'hidden' });
  await page.waitForTimeout(400);
  await shot(page, '25-after-save');
  await scrollSummary(page, 'categories');
  await shot(page, '26-scroll-mid');
});
