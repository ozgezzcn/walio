import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { test, type Page } from '@playwright/test';

import { byId, tap } from './helpers';

/**
 * Motion capture (`npm run capture:video`), full motion, real time.
 * - video.webm (e2e/.artifacts/results/...) for a human to play back;
 * - frames sampled with page.screenshot at the start / middle / end of each animation
 *   (e2e/.artifacts/motion/) for automated or agent review. Decoding the .webm headlessly is not
 *   reliable, so the frames are taken live instead.
 * No fixed clock here: page.clock stalls the screencast used for recording.
 */
test.use({ reducedMotion: 'no-preference', video: { mode: 'on', size: { width: 390, height: 844 } } });

const dir = path.join('e2e', '.artifacts', 'motion');

async function frames(page: Page, name: string, atMs: readonly number[]) {
  mkdirSync(dir, { recursive: true });
  const start = Date.now();
  for (const at of atMs) {
    const wait = at - (Date.now() - start);
    if (wait > 0) await page.waitForTimeout(wait);
    await page.screenshot({ path: path.join(dir, `${name}-${String(at).padStart(4, '0')}ms.png`) });
  }
}

test('motion: entrance, quick add, save, tabs, theme', async ({ page }) => {
  await page.goto('/preview');
  await byId(page, 'hero-remaining').waitFor();
  await frames(page, '1-entrance', [0, 200, 450, 900, 1500]);

  await tap(page, 'nav-add');
  await frames(page, '2-sheet-open', [0, 120, 300, 600]);
  for (const key of ['1', '2', '5', '0']) await tap(page, `keypad-${key}`);
  await tap(page, 'chip-cat-food');
  await frames(page, '3-chip-select', [0, 150, 500]);

  await tap(page, 'save-expense');
  await frames(page, '4-save-and-roll', [0, 300, 800, 1200, 1600, 2400]);

  await tap(page, 'nav-history');
  await frames(page, '5-tab-indicator', [0, 100, 250, 600]);
  await tap(page, 'nav-summary');

  await tap(page, 'theme-toggle');
  await frames(page, '6-theme', [0, 120, 250, 500]);
});
