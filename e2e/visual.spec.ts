import { expect, test } from '@playwright/test';

import { openApp, tap } from './helpers';

/**
 * Visual regression baseline (`npm run test:visual`; refresh after an intended design change with
 * `npm run test:visual:update` and review the diff). Reduced motion + fixed clock = stable frames.
 */

test('visual: dashboard', async ({ page }) => {
  await openApp(page);
  await expect(page).toHaveScreenshot('dashboard.png');
});

test('visual: expense sheet with preview', async ({ page }) => {
  await openApp(page);
  await tap(page, 'nav-add');
  for (const key of ['7', '5', '0']) await tap(page, `keypad-${key}`);
  await tap(page, 'chip-cat-market');
  await page.waitForTimeout(300);
  await expect(page).toHaveScreenshot('expense-sheet.png');
});
