import { expect, test } from '@playwright/test';

import { auditLayout, byId, openApp, overlaps, setFontScale, tap } from './helpers';

/** Functional + layout checks on every viewport/theme project (`npm run test:e2e`). */

async function scrollToEnd(page: import('@playwright/test').Page, tab = 'tab-summary') {
  await page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`);
    if (el) el.scrollTop = el.scrollHeight;
  }, tab);
  await page.waitForTimeout(150);
}

test.describe('dashboard layout', () => {
  test('no clipped text, ellipsis, overflow or small targets', async ({ page }) => {
    await openApp(page);
    expect(await auditLayout(page)).toEqual([]);
    await expect(byId(page, 'brand-name')).toHaveText('walio');
    await expect(byId(page, 'hero-remaining')).toHaveAttribute('aria-label', '₺19.240,00');
    // The pill shows the share left (19.240 / 40.000).
    await expect(byId(page, 'hero-percent')).toHaveText('%48,1');
  });

  test('last content is never hidden behind the bottom navigation', async ({ page }) => {
    await openApp(page);
    await scrollToEnd(page);
    expect(await overlaps(page, 'dev-reset', 'nav-add')).toBe(false);
    const reset = await byId(page, 'dev-reset').boundingBox();
    const navTop = (await byId(page, 'nav-summary').boundingBox())?.y ?? 0;
    expect((reset?.y ?? 0) + (reset?.height ?? 0)).toBeLessThan(navTop);
  });

  for (const scale of [1.15, 1.3, 1.5, 2] as const) {
    test(`text scale ${scale}: amounts stay complete, nothing clips`, async ({ page }) => {
      await openApp(page);
      await scrollToEnd(page);
      await setFontScale(page, scale);
      await page.evaluate(() => {
        const el = document.querySelector('[data-testid="tab-summary"]');
        if (el) el.scrollTop = 0;
      });
      expect(await auditLayout(page)).toEqual([]);
      await expect(byId(page, 'hero-remaining')).toHaveAttribute('aria-label', '₺19.240,00');
    });
  }
});

test.describe('quick expense flow', () => {
  test('enter amount, pick category, preview, save', async ({ page }) => {
    await openApp(page);
    await tap(page, 'nav-add');
    await expect(byId(page, 'expense-hint')).toBeVisible();
    for (const key of ['7', '5', '0']) await tap(page, `keypad-${key}`);
    await expect(byId(page, 'amount-display')).toHaveText('₺750');
    await tap(page, 'chip-cat-market');
    await expect(byId(page, 'preview-month')).toBeVisible();
    expect(await auditLayout(page)).toEqual([]);
    await expect(byId(page, 'save-expense')).toBeInViewport({ ratio: 1 });
    await tap(page, 'save-expense');
    await expect(byId(page, 'save-expense')).toBeHidden({ timeout: 5000 });
    await expect(byId(page, 'hero-remaining')).toHaveAttribute('aria-label', '₺18.490,00');
  });

  test('the last category chip scrolls fully into view when selected', async ({ page }) => {
    await openApp(page);
    await tap(page, 'nav-add');
    await tap(page, 'chip-cat-fun');
    await expect(byId(page, 'chip-cat-fun')).toBeInViewport({ ratio: 1 });
  });

  test('over budget: category shows icon + text state and a negative remaining', async ({ page }) => {
    await openApp(page);
    await tap(page, 'nav-add');
    for (const key of ['2', '5', '0', '0']) await tap(page, `keypad-${key}`);
    await tap(page, 'chip-cat-transport');
    await tap(page, 'save-expense');
    await expect(byId(page, 'category-status-cat-transport')).toHaveText('Limit aşıldı');
    await expect(byId(page, 'category-remaining-cat-transport')).toHaveAttribute('aria-label', '-₺1.330,00');
    expect(await auditLayout(page)).toEqual([]);
  });
});

test.describe('navigation', () => {
  test('tabs switch, Insights is marked as coming soon', async ({ page }) => {
    await openApp(page);
    for (const tab of ['budget', 'analysis', 'history', 'summary']) {
      await tap(page, `nav-${tab}`);
      await expect(byId(page, `nav-${tab}`)).toHaveAttribute('aria-selected', 'true');
      expect(await auditLayout(page)).toEqual([]);
    }
    await tap(page, 'nav-analysis');
    await expect(byId(page, 'analysis-soon')).toBeVisible();
  });

  test('theme toggle switches without layout shift', async ({ page }) => {
    await openApp(page);
    const before = await byId(page, 'hero-remaining').boundingBox();
    await tap(page, 'theme-toggle');
    await page.waitForTimeout(400);
    const after = await byId(page, 'hero-remaining').boundingBox();
    expect(after?.y).toBeCloseTo(before?.y ?? 0, 0);
    expect(after?.height).toBeCloseTo(before?.height ?? 0, 0);
  });
});

test.describe('budget states', () => {
  for (const scenario of ['empty', 'exact', 'over', 'extreme', 'large', 'unbudgeted']) {
    test(`${scenario}: nothing clips, state is explained`, async ({ page }) => {
      await openApp(page, scenario);
      expect(await auditLayout(page)).toEqual([]);
      if (['exact', 'over', 'extreme'].includes(scenario)) {
        await expect(byId(page, 'hero-notice')).toBeVisible();
        await expect(page.getByTestId('hero-daily')).toHaveCount(0);
      }
    });
  }

  test('rapid open / close keeps one sheet and the draft', async ({ page }) => {
    await openApp(page);
    await tap(page, 'nav-add');
    await tap(page, 'keypad-4');
    for (let i = 0; i < 3; i += 1) {
      await tap(page, 'sheet-close');
      await tap(page, 'nav-add');
    }
    await expect(page.getByTestId('amount-display')).toHaveCount(1);
    await expect(byId(page, 'amount-display')).toHaveText('₺4');
  });

  test('fast key burst keeps every digit', async ({ page }) => {
    await openApp(page);
    await tap(page, 'nav-add');
    for (const key of ['1', '2', '3', '4', '5', '6', '7'])
      await byId(page, `keypad-${key}`).click({ delay: 0 });
    await expect(byId(page, 'amount-display')).toHaveText('₺1.234.567');
  });
});
