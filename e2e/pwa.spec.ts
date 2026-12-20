import { spawn, type ChildProcess } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';

import { auditLayout, FIXED_NOW, type LayoutIssue } from './helpers';
import { addExpense, clearAmount, expectHero, onboard, typeAmount, visible } from './realApp';

/**
 * Installable web app (D-063) on the PRODUCTION build, served like the static host does:
 *   npm run build:web && npm run serve:web      (dist/ on http://localhost:8090)
 *   npm run test:pwa                            (WALIO_PWA_URL / WALIO_PWA_DIR to override)
 * Chromium (local Chrome). Every test uses a fresh browser context = its own empty database.
 * Expected money values are computed here from integer kuruş, not with src/domain.
 * Web only: not a native iOS/Android run, and not Safari on a real iPhone.
 */
const PWA_URL = process.env.WALIO_PWA_URL ?? 'http://localhost:8090';
const PWA_DIR = resolve(process.env.WALIO_PWA_DIR ?? 'dist');
/** Optional: writes review screenshots here (outside the repository). */
const REVIEW_DIR = process.env.WALIO_REVIEW_DIR;

test.use({ baseURL: PWA_URL, serviceWorkers: 'allow' });

// eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured fixtures argument
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'iphone-13-light', 'PWA checks run once, on one project');
  test.setTimeout(300_000);
});

/** Independent TR formatter: 123456 → "1.234,56". */
function tr(kurus: number): string {
  const abs = Math.abs(kurus);
  const lira = String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${lira},${String(abs % 100).padStart(2, '0')}`;
}

const LIMIT = 4_000_000; // ₺40.000,00 — the standard onboarding plan (Market 8.000, Ulaşım 3.000 …)
const rows = (page: Page) => page.locator('[data-testid^="expense-row-"]:visible');
const sheetClosed = (page: Page) =>
  expect(page.locator('[data-testid="expense-sheet"]:visible')).toHaveCount(0, { timeout: 10_000 });

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

/** The page is controlled by the worker, i.e. every file of the build is in the cache. */
async function waitForOfflineReady(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
}

async function openSettings(page: Page) {
  await visible(page, 'nav-summary').click();
  await visible(page, 'open-settings').click();
  await expect(visible(page, 'settings-screen')).toBeVisible();
}

async function shot(page: Page, name: string) {
  if (!REVIEW_DIR) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(REVIEW_DIR, `${name}.png`) });
}

/**
 * Recursive copy. Not `fs.cpSync`: Node 24 on Windows aborts the whole process (0xC0000409) when
 * the source path has non-ASCII characters (for example a user folder with "Ö" in its name).
 */
function copyDir(from: string, to: string) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    const target = join(to, entry.name);
    if (entry.isDirectory()) copyDir(source, target);
    else copyFileSync(source, target);
  }
}

/** A second static server on its own port and copy of the build: the update test edits files. */
async function startServer(dir: string, port: number): Promise<ChildProcess> {
  const server = spawn(process.execPath, [resolve('scripts/serve-web.mjs'), dir, String(port)], {
    stdio: 'pipe',
  });
  await new Promise<void>((done, fail) => {
    server.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('Serving')) done();
    });
    server.on('exit', (code) => fail(new Error(`server exited ${code}`)));
  });
  return server;
}

// ───────────────────────── MANIFEST, HEADERS, BUILD ─────────────────────────

test('manifest, icons and headers make the app installable and cross-origin isolated', async ({
  page,
  request,
}) => {
  const errors = collectErrors(page);
  const home = await request.get('/');
  expect(home.headers()['cross-origin-opener-policy']).toBe('same-origin');
  expect(home.headers()['cross-origin-embedder-policy']).toBe('require-corp');
  expect(home.headers()['content-security-policy']).toContain("default-src 'self'");

  const manifest = (await (await request.get('/manifest.webmanifest')).json()) as {
    name: string;
    short_name: string;
    display: string;
    start_url: string;
    scope: string;
    id: string;
    theme_color: string;
    background_color: string;
    icons: { src: string; sizes: string; purpose: string }[];
  };
  expect(manifest).toMatchObject({
    name: 'Walio',
    short_name: 'Walio',
    display: 'standalone',
    start_url: '/',
    scope: '/',
    id: '/',
  });
  expect(manifest.theme_color).toMatch(/^#[0-9A-F]{6}$/i);
  expect(manifest.background_color).toMatch(/^#[0-9A-F]{6}$/i);
  const purposes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
  expect(purposes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));

  // Every icon exists, is a PNG and has the declared pixel size (read from the PNG header).
  const pngSize = (body: Buffer) => `${body.readUInt32BE(16)}x${body.readUInt32BE(20)}`;
  for (const icon of manifest.icons) {
    const res = await request.get(icon.src);
    expect(res.headers()['content-type']).toBe('image/png');
    expect(pngSize(await res.body())).toBe(icon.sizes);
  }
  const touch = await request.get('/icons/apple-touch-icon.png');
  expect(pngSize(await touch.body())).toBe('180x180');

  // Package assets live under /assets/vendor/: Cloudflare's upload skips "node_modules" folders,
  // so nothing may be served from one (D-067).
  expect(existsSync(join(PWA_DIR, 'assets/node_modules'))).toBe(false);
  const wasm = readdirSync(join(PWA_DIR, 'assets/vendor/expo-sqlite/web/wa-sqlite')).find((f) =>
    f.endsWith('.wasm'),
  );
  const wasmRes = await request.get(`/assets/vendor/expo-sqlite/web/wa-sqlite/${wasm}`);
  expect(wasmRes.status()).toBe(200);
  expect(wasmRes.headers()['content-type']).toBe('application/wasm');
  expect((await wasmRes.body()).subarray(0, 4).toString('hex')).toBe('0061736d');
  // The service worker precaches exactly files of this build, none under a node_modules path, and
  // the SQLite worker asks for the same WebAssembly URL.
  const precache = JSON.parse(
    /const PRECACHE = (\[[\s\S]*?\]);/.exec(readFileSync(join(PWA_DIR, 'sw.js'), 'utf8'))![1]!,
  ) as string[];
  expect(precache).toContain(`/assets/vendor/expo-sqlite/web/wa-sqlite/${wasm}`);
  expect(precache.filter((url) => url.includes('node_modules'))).toEqual([]);
  for (const url of precache)
    expect(existsSync(join(PWA_DIR, url === '/' ? 'index.html' : url.slice(1)))).toBe(true);
  const workerFile = readdirSync(join(PWA_DIR, '_expo/static/js/web')).find((f) => f.startsWith('worker-'))!;
  expect(readFileSync(join(PWA_DIR, '_expo/static/js/web', workerFile), 'utf8')).toContain(
    `/assets/vendor/expo-sqlite/web/wa-sqlite/${wasm}`,
  );

  await page.goto('/');
  await expect(visible(page, 'onboarding-welcome')).toBeVisible({ timeout: 60_000 });
  const head = await page.evaluate(() => ({
    isolated: crossOriginIsolated,
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href'),
    appleIcon: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'),
    viewport: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '',
    title: document.title,
  }));
  expect(head).toMatchObject({
    isolated: true,
    manifest: '/manifest.webmanifest',
    appleIcon: '/icons/apple-touch-icon.png',
    title: 'Walio',
  });
  expect(head.viewport).toContain('viewport-fit=cover');
  expect(head.viewport).not.toMatch(/user-scalable=no|maximum-scale/); // pinch zoom stays allowed
  await waitForOfflineReady(page);
  expect(errors).toEqual([]);
});

test('production build: no dev routes, no dev tools, no local paths or addresses', async ({ page }) => {
  const files = (function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  })(PWA_DIR).filter((f) => /\.(js|html|json|webmanifest)$/.test(f));
  const text = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  for (const forbidden of [
    /C:\\\\Users|C:\/Users|\/Users\/[a-z]/i, // local paths
    /192\.168\.\d+\.\d+|exp:\/\/\d/, // LAN addresses / Expo Go links
    /onboarding-lab|OnboardingLab|DevPreviewScreen|ComponentGallery/, // dev tooling
    /sourceMappingURL=/, // no source maps shipped
    /Walio \(Dev\)/, // development display name
  ])
    expect(text, String(forbidden)).not.toMatch(forbidden);

  // Dev routes do not render anything in production; they fall through to the real app.
  for (const route of ['/preview', '/gallery']) {
    await page.goto(route);
    await expect(visible(page, 'onboarding-welcome')).toBeVisible({ timeout: 60_000 });
    expect(new URL(page.url()).pathname).toBe('/');
  }
});

// ───────────────────────── OFFLINE ─────────────────────────

test('offline: cold start, then add, edit, move, delete and undo; data kept when back online', async ({
  page,
  context,
}) => {
  await onboard(page);
  await waitForOfflineReady(page);
  await addExpense(page, '1000', 'Market', 'çevrimiçi');
  let spent = 100_000;
  await expectHero(page, tr(LIMIT - spent));

  await context.setOffline(true);
  // Cold start without network: the page (and its JS) is gone, a new one loads from the cache.
  await page.close();
  const offline = await context.newPage();
  const errors = collectErrors(offline);
  await offline.goto('/');
  await expectHero(offline, tr(LIMIT - spent), 60_000);
  expect(await offline.evaluate(() => crossOriginIsolated)).toBe(true);
  await shot(offline, '10-offline-cold-start');

  await addExpense(offline, '250,75', 'Market', 'çevrimdışı market');
  await addExpense(offline, '120', 'Ulaşım', 'çevrimdışı taksi');
  spent += 25_075 + 12_000;
  await expectHero(offline, tr(LIMIT - spent));

  // Edit the amount and move it to another category, offline.
  await visible(offline, 'nav-history').click();
  await rows(offline).filter({ hasText: 'çevrimdışı market' }).first().click();
  await expect(visible(offline, 'expense-sheet')).toBeVisible();
  await clearAmount(offline, 14);
  await typeAmount(offline, '300');
  await offline
    .locator('[data-testid="expense-sheet"]:visible')
    .getByRole('radio', { name: 'Yeme & İçme', exact: true })
    .click();
  await visible(offline, 'save-expense').click();
  await sheetClosed(offline);
  spent += 30_000 - 25_075;

  // Delete, then undo; then delete for good.
  await rows(offline).filter({ hasText: 'çevrimdışı taksi' }).first().click();
  await visible(offline, 'delete-expense').click();
  await visible(offline, 'delete-expense-confirm').click();
  await visible(offline, 'snackbar-action').click();
  await expect(rows(offline).filter({ hasText: 'çevrimdışı taksi' })).toHaveCount(1);
  await rows(offline).filter({ hasText: 'çevrimdışı taksi' }).first().click();
  await visible(offline, 'delete-expense').click();
  await visible(offline, 'delete-expense-confirm').click();
  await expect(rows(offline).filter({ hasText: 'çevrimdışı taksi' })).toHaveCount(0);
  spent -= 12_000;

  await visible(offline, 'nav-summary').click();
  await expectHero(offline, tr(LIMIT - spent)); // 40.000 − 1.000 − 300 = 38.700,00
  expect(spent).toBe(130_000);

  // Back online: a reload reads the same database; nothing was lost or doubled.
  await context.setOffline(false);
  await offline.reload();
  await expectHero(offline, tr(LIMIT - spent), 60_000);
  await visible(offline, 'nav-history').click();
  await expect(rows(offline)).toHaveCount(2);
  expect(errors.filter((e) => !/net::ERR_INTERNET_DISCONNECTED/.test(e))).toEqual([]);
});

test('offline: new category, JSON backup and CSV export, restore into a second offline install', async ({
  page,
  context,
  browser,
}) => {
  const errors = collectErrors(page);
  await onboard(page);
  await waitForOfflineReady(page);
  await context.setOffline(true);
  await page.reload();
  await expectHero(page, tr(LIMIT), 60_000);

  // A category created offline is usable right away.
  await visible(page, 'nav-budget').click();
  await visible(page, 'add-category').click();
  await visible(page, 'category-name').fill('Kitap');
  await visible(page, 'category-save').click();
  await expect(page.getByText('Kitap', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await addExpense(page, '1234,56', 'Kitap', 'çevrimdışı kitap');
  const spent = 123_456;
  await visible(page, 'nav-summary').click();
  await expectHero(page, tr(LIMIT - spent));

  await openSettings(page);
  const [backupDownload] = await Promise.all([
    page.waitForEvent('download'),
    visible(page, 'settings-backup').click(),
  ]);
  const backupText = Buffer.concat(await (await backupDownload.createReadStream()).toArray());
  const backup = JSON.parse(backupText.toString('utf8')) as {
    format: string;
    data: { expenses: unknown[]; categories: { name: string }[] };
  };
  expect(backup.format).toBe('walio-backup');
  expect(backup.data.expenses).toHaveLength(1);
  expect(backup.data.categories.map((c) => c.name)).toContain('Kitap');
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    visible(page, 'settings-csv').click(),
  ]);
  const csv = Buffer.concat(await (await csvDownload.createReadStream()).toArray()).toString('utf8');
  expect(csv).toContain('Kitap');
  expect(csv).toContain(';"1234,56";TRY;');

  // A second install (own database), made ready online, restores the file while offline.
  const other = await browser.newContext({
    baseURL: PWA_URL,
    viewport: { width: 390, height: 844 },
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    reducedMotion: 'reduce',
    serviceWorkers: 'allow',
  });
  try {
    const page2 = await other.newPage();
    await onboard(page2, { limit: '10000', allocations: [] });
    await waitForOfflineReady(page2);
    await other.setOffline(true);
    await openSettings(page2);
    const chooser = page2.waitForEvent('filechooser');
    await visible(page2, 'settings-restore').click();
    await (
      await chooser
    ).setFiles({ name: 'walio-backup.json', mimeType: 'application/json', buffer: backupText });
    await expect(visible(page2, 'restore-dialog')).toBeVisible();
    await visible(page2, 'restore-dialog-confirm').click();
    await visible(page2, 'settings-back').click();
    await expectHero(page2, tr(LIMIT - spent));
    await page2.reload(); // still offline: the restored data is in the database, not only in memory
    await expectHero(page2, tr(LIMIT - spent), 60_000);
  } finally {
    await other.close();
  }
  expect(errors).toEqual([]);
});

test('closing and reopening the browser keeps data, theme and language — also offline', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'walio-pwa-profile-'));
  const launch = () =>
    chromium.launchPersistentContext(profile, {
      channel: 'chrome',
      baseURL: PWA_URL,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      locale: 'tr-TR',
      timezoneId: 'Europe/Istanbul',
      reducedMotion: 'reduce',
    });
  let context: BrowserContext = await launch();
  try {
    let page = context.pages()[0] ?? (await context.newPage());
    await onboard(page);
    await addExpense(page, '2500', 'Ev & Faturalar');
    await waitForOfflineReady(page);
    await openSettings(page);
    await visible(page, 'theme-dark').click();
    await visible(page, 'language-en').click();
    await expect(visible(page, 'settings-screen')).toContainText('Settings');
    await context.close();

    // Browser restarted with the network off.
    context = await launch();
    await context.setOffline(true);
    page = context.pages()[0] ?? (await context.newPage());
    await page.clock.setFixedTime(FIXED_NOW);
    await page.goto('/');
    await expect(visible(page, 'hero-remaining')).toHaveAttribute('aria-label', /37,500\.00/, {
      timeout: 60_000,
    });
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(background).toBe('rgb(6, 10, 23)'); // Midnight background
  } finally {
    await context.close().catch(() => undefined);
    rmSync(profile, { recursive: true, force: true });
  }
});

// ───────────────────────── UPDATES ─────────────────────────

test('a new version waits for the user, updates once, keeps data and settings, clears old caches', async ({
  browser,
}) => {
  const dir = mkdtempSync(join(tmpdir(), 'walio-pwa-update-'));
  copyDir(PWA_DIR, dir);
  const port = 8097;
  const server = await startServer(dir, port);
  const context = await browser.newContext({
    baseURL: `http://localhost:${port}`,
    viewport: { width: 390, height: 844 },
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    reducedMotion: 'reduce',
  });
  try {
    const page = await context.newPage();
    const errors = collectErrors(page);
    await onboard(page);
    await addExpense(page, '400', 'Market');
    await waitForOfflineReady(page);
    await openSettings(page);
    await visible(page, 'theme-dark').click();
    await visible(page, 'settings-back').click();
    const oldCaches = await page.evaluate(() => caches.keys());
    expect(oldCaches).toHaveLength(1);

    // Deploy "v2": new build id and a changed shell (as a real deploy would change hashes).
    const sw = readFileSync(join(dir, 'sw.js'), 'utf8');
    writeFileSync(join(dir, 'sw.js'), sw.replace(/const BUILD = '([0-9a-f]+)'/, "const BUILD = '$1v2'"));
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    writeFileSync(
      join(dir, 'index.html'),
      html.replace('<head>', '<head><meta name="walio-build" content="v2" />'),
    );

    // Start an expense entry first: the update must not interrupt it.
    await visible(page, 'nav-add').click();
    await typeAmount(page, '55');
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update()));
    await page.waitForTimeout(3000);
    await expect(page.locator('[data-testid="pwa-update"]:visible')).toHaveCount(0); // sheet open
    expect(await page.evaluate(() => document.querySelector('meta[name="walio-build"]'))).toBeNull();
    await visible(page, 'save-expense').click();
    await sheetClosed(page);

    // Entry saved; now the notice appears. Nothing reloads until the user taps "Güncelle".
    await expect(visible(page, 'pwa-update')).toBeVisible({ timeout: 30_000 });
    await shot(page, '09-update-ready');
    let loads = 0;
    page.on('load', () => (loads += 1));
    await visible(page, 'pwa-update-action').click();
    await expect.poll(() => loads, { timeout: 30_000 }).toBe(1);
    await expect(page.locator('meta[name="walio-build"]')).toHaveCount(1);
    await expectHero(page, tr(LIMIT - 40_000 - 5_500), 60_000);
    await page.waitForTimeout(3000);
    expect(loads).toBe(1); // exactly one reload: no loop

    const cacheNames = await page.evaluate(() => caches.keys());
    expect(cacheNames).toHaveLength(1);
    expect(cacheNames[0]).not.toBe(oldCaches[0]);
    expect(cacheNames[0]).toMatch(/v2$/);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(6, 10, 23)');
    await expect(page.locator('[data-testid="pwa-update"]:visible')).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
    server.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an interrupted update download keeps the working version', async ({ browser }) => {
  const dir = mkdtempSync(join(tmpdir(), 'walio-pwa-broken-'));
  copyDir(PWA_DIR, dir);
  const port = 8098;
  const server = await startServer(dir, port);
  const context = await browser.newContext({ baseURL: `http://localhost:${port}`, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await onboard(page);
    await waitForOfflineReady(page);
    const before = await page.evaluate(() => caches.keys());
    // v2 lists a file the server does not have (as if the network dropped mid-download).
    const sw = readFileSync(join(dir, 'sw.js'), 'utf8')
      .replace(/const BUILD = '([0-9a-f]+)'/, "const BUILD = '$1broken'")
      .replace('const PRECACHE = [', 'const PRECACHE = [\n  "/missing-file.js",');
    writeFileSync(join(dir, 'sw.js'), sw);
    await page.evaluate(() =>
      navigator.serviceWorker.getRegistration().then((r) => r?.update().catch(() => undefined)),
    );
    await page.waitForTimeout(4000);
    await expect(page.locator('[data-testid="pwa-update"]:visible')).toHaveCount(0);
    expect(await page.evaluate(() => caches.keys())).toEqual(before);
    await context.setOffline(true);
    await page.reload();
    await expectHero(page, tr(LIMIT), 60_000);
  } finally {
    await context.close();
    server.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

// ───────────────────────── TABS AND STORAGE ─────────────────────────

test('a second tab waits instead of opening the database, then continues with current data', async ({
  page,
  context,
}) => {
  await onboard(page);
  const second = await context.newPage();
  await second.goto('/');
  await expect(visible(second, 'db-blocked')).toBeVisible({ timeout: 60_000 });
  await shot(second, '11-second-tab-waits');

  // The first tab keeps working while the second waits; rapid double taps save once.
  await page.bringToFront();
  await visible(page, 'nav-add').click();
  await typeAmount(page, '600');
  await page
    .locator('[data-testid="expense-sheet"]:visible')
    .getByRole('radio', { name: 'Market', exact: true })
    .click();
  await visible(page, 'save-expense').dblclick();
  await sheetClosed(page);
  await addExpense(page, '150', 'Ulaşım');
  await expectHero(page, tr(LIMIT - 60_000 - 15_000));

  await page.close();
  await second.bringToFront();
  await expectHero(second, tr(LIMIT - 60_000 - 15_000), 60_000);
  await visible(second, 'nav-history').click();
  await expect(rows(second)).toHaveCount(2);
});

test('storage that cannot be opened shows a clear error, never resets, and retry recovers', async ({
  page,
  context,
}) => {
  await onboard(page);
  await addExpense(page, '800', 'Market');
  // Without the offline cache the engine must come from the network, where it is then blocked.
  await page.evaluate(async () => {
    for (const reg of await navigator.serviceWorker.getRegistrations()) await reg.unregister();
    for (const key of await caches.keys()) await caches.delete(key);
  });
  await page.close();

  // The database engine cannot load (blocked storage / failed download): no reset, no onboarding.
  await context.route('**/*.wasm', (route) => route.abort());
  const blocked = await context.newPage();
  await blocked.goto('/');
  await expect(visible(blocked, 'db-error')).toBeVisible({ timeout: 60_000 });
  await expect(blocked.locator('[data-testid="onboarding-welcome"]:visible')).toHaveCount(0);
  await expect(visible(blocked, 'db-error')).toContainText('Verilerin silinmedi');
  await shot(blocked, '12-storage-error');

  await context.unroute('**/*.wasm');
  await blocked.reload();
  await expectHero(blocked, tr(LIMIT - 80_000), 60_000);
});

test('a full disk fails the save visibly and keeps totals consistent', async ({ page }) => {
  await onboard(page);
  await addExpense(page, '100', 'Market');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Storage.overrideQuotaForOrigin', { origin: new URL(PWA_URL).origin, quotaSize: 1 });
  // Large notes grow the database file past the (now tiny) quota.
  await visible(page, 'nav-add').click();
  await typeAmount(page, '999');
  await page
    .locator('[data-testid="expense-sheet"]:visible')
    .getByRole('radio', { name: 'Market', exact: true })
    .click();
  await visible(page, 'expense-more').click();
  await visible(page, 'expense-note').fill('x'.repeat(140));
  let failed = false;
  for (let i = 0; i < 40 && !failed; i += 1) {
    await visible(page, 'save-expense').click();
    // Either the sheet closes (saved) or it stays with the error (not saved): wait for one.
    const error = page.locator('[data-testid="expense-error"]:visible');
    const sheet = page.locator('[data-testid="expense-sheet"]:visible');
    await expect.poll(async () => (await error.count()) > 0 || (await sheet.count()) === 0).toBe(true);
    failed = (await error.count()) > 0;
    if (!failed) {
      await visible(page, 'nav-add').click();
      await typeAmount(page, '1');
      await page
        .locator('[data-testid="expense-sheet"]:visible')
        .getByRole('radio', { name: 'Market', exact: true })
        .click();
      await visible(page, 'expense-more').click();
      await visible(page, 'expense-note').fill(`${i}`.repeat(140));
    }
  }
  test.skip(!failed, 'this Chromium build does not apply the quota override to OPFS writes');
  await expect(visible(page, 'expense-sheet')).toBeVisible(); // not shown as saved
  await expect(visible(page, 'expense-error')).toContainText('Kaydedilemedi');
  await shot(page, '13-disk-full-not-saved');
  await cdp.send('Storage.overrideQuotaForOrigin', { origin: new URL(PWA_URL).origin });
  await page.reload();
  // Whatever was saved is consistent: hero = limit − Σ rows (recomputed here from the list).
  await visible(page, 'nav-history').click();
  const labels = await rows(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
  const sum = labels
    .map((l) => /₺([\d.]+),(\d{2})/.exec(l))
    .reduce((s, m) => s + (m ? Number(m[1]?.replace(/\./g, '')) * 100 + Number(m[2]) : 0), 0);
  await visible(page, 'nav-summary').click();
  await expectHero(page, tr(LIMIT - sum));
});

// ───────────────────────── INSTALL EXPERIENCE ─────────────────────────

test('install notice: only after real use, dismissible for good, reachable from settings', async ({
  page,
}) => {
  // Chromium offers its prompt with `beforeinstallprompt`; headless never fires it, so the test does.
  await page.addInitScript(() => {
    (window as unknown as { __promptCalls: number }).__promptCalls = 0;
    // Re-offered every second like a browser that keeps the app installable (load time varies).
    setInterval(() => {
      const event = new Event('beforeinstallprompt') as Event & Record<string, unknown>;
      event.prompt = () => {
        (window as unknown as { __promptCalls: number }).__promptCalls += 1;
        return Promise.resolve();
      };
      event.userChoice = Promise.resolve({ outcome: 'dismissed' });
      window.dispatchEvent(event);
    }, 1000);
  });
  await onboard(page);
  await expect(page.locator('[data-testid="pwa-install"]:visible')).toHaveCount(0); // no use yet
  await addExpense(page, '75', 'Market');
  await expect(visible(page, 'pwa-install')).toBeVisible();
  await shot(page, '08-install-notice-android');
  await visible(page, 'pwa-install-dismiss').click();
  await expect(page.locator('[data-testid="pwa-install"]:visible')).toHaveCount(0);
  await page.reload();
  await expectHero(page, tr(LIMIT - 7_500), 60_000);
  await page.waitForTimeout(2500);
  await expect(page.locator('[data-testid="pwa-install"]:visible')).toHaveCount(0); // stays dismissed

  await openSettings(page);
  await expect(visible(page, 'web-storage-notice')).toBeVisible();
  await expect(visible(page, 'web-hosting-notice')).toBeVisible();
  await visible(page, 'web-install').click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __promptCalls: number }).__promptCalls))
    .toBe(1);
});

test('iPhone Safari: Share → Add to Home Screen steps; nothing inside the installed app', async ({
  browser,
}) => {
  const iphone = {
    baseURL: PWA_URL,
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    reducedMotion: 'reduce' as const,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  };
  const context = await browser.newContext(iphone);
  const page = await context.newPage();
  await onboard(page);
  await addExpense(page, '75', 'Market');
  await expect(visible(page, 'pwa-install')).toBeVisible();
  await expect(visible(page, 'pwa-install-action')).toContainText('Nasıl?');
  await visible(page, 'pwa-install-action').click();
  await expect(visible(page, 'install-ios-steps')).toContainText('Paylaş simgesine dokun.');
  await expect(visible(page, 'install-ios-steps')).toContainText('Ana Ekrana Ekle seçeneğini seç.');
  await expect(visible(page, 'install-ios-steps')).toContainText("Ekle'ye dokun.");
  await shot(page, '07-install-ios-steps');
  await visible(page, 'install-done').click();
  await context.close();

  // Opened from the Home Screen (navigator.standalone): no install notice, settings says so.
  const installed = await browser.newContext(iphone);
  await installed.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
  const app = await installed.newPage();
  await onboard(app);
  await addExpense(app, '75', 'Market');
  await app.waitForTimeout(1500);
  await expect(app.locator('[data-testid="pwa-install"]:visible')).toHaveCount(0);
  await openSettings(app);
  await expect(visible(app, 'web-installed')).toBeVisible();
  await installed.close();
});

// ───────────────────────── SCREENS ─────────────────────────

const SCREENS = [
  { name: '320x568', width: 320, height: 568 },
  { name: '375x667', width: 375, height: 667 },
  { name: '390x844', width: 390, height: 844 },
  { name: '393x852', width: 393, height: 852 },
  { name: '430x932', width: 430, height: 932 },
  { name: '360x800-android', width: 360, height: 800 },
  { name: '412x915-android', width: 412, height: 915 },
  { name: '820x1180-tablet', width: 820, height: 1180 },
  { name: '1440x900-desktop', width: 1440, height: 900 },
  { name: '844x390-landscape', width: 844, height: 390 },
] as const;

test('every screen size: no clipped amounts or overflow; wide screens centre the phone layout', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await onboard(page);
  await addExpense(page, '1234,56', 'Market', 'haftalık market');
  await addExpense(page, '4200', 'Eğlence', 'konser'); // Eğlence 4.000 → over by 200
  const issues: (LayoutIssue & { screen: string; view: string })[] = [];
  const audit = async (screen: string, view: string) => {
    await page.waitForTimeout(350);
    for (const issue of await auditLayout(page)) issues.push({ ...issue, screen, view });
  };

  for (const screen of SCREENS) {
    await page.setViewportSize({ width: screen.width, height: screen.height });
    for (const tab of ['summary', 'budget', 'analysis', 'history'] as const) {
      await visible(page, `nav-${tab}`).click();
      await audit(screen.name, tab);
    }
    // The tab bar and its + button stay inside the app column and on screen.
    const nav = await visible(page, 'nav-add').boundingBox();
    expect(nav, screen.name).not.toBeNull();
    expect(nav!.y + nav!.height, screen.name).toBeLessThanOrEqual(screen.height + 0.5);
    const root = await page.locator('#root').boundingBox();
    expect(root!.width, screen.name).toBeLessThanOrEqual(480);
    if (screen.width > 480) expect(Math.abs(root!.x * 2 + root!.width - screen.width)).toBeLessThan(2);

    await visible(page, 'nav-add').click();
    await expect(visible(page, 'expense-sheet')).toBeVisible();
    await audit(screen.name, 'add-sheet');
    // Portrait: Save is on screen as the sheet opens. Short landscape: the sheet scrolls to it.
    if (screen.height < 560) await visible(page, 'save-expense').scrollIntoViewIfNeeded();
    const save = await visible(page, 'save-expense').boundingBox();
    expect(save!.y + save!.height, `${screen.name} save button reachable`).toBeLessThanOrEqual(
      screen.height + 0.5,
    );
    expect(save!.y, `${screen.name} save button reachable`).toBeGreaterThanOrEqual(0);
    await page.keyboard.press('Escape'); // closes the sheet on web (desktop keyboards)
    await sheetClosed(page);
  }
  // Text inputs are ≥ 16 px so iOS Safari does not zoom the page on focus.
  await page.setViewportSize({ width: 390, height: 844 });
  await openSettings(page);
  const small = await page.evaluate(() =>
    Array.from(document.querySelectorAll('input, textarea'))
      .filter((el) => (el as HTMLElement).offsetParent !== null)
      .map((el) => parseFloat(getComputedStyle(el).fontSize))
      .filter((size) => size < 16),
  );
  expect(small).toEqual([]);

  // Single-line expense rows truncate long notes by design (full text in the row's label and the
  // edit sheet; same rule as edge.spec). Amounts, names and everything else must never truncate.
  const noteByDesign = (i: LayoutIssue) =>
    i.kind === 'ellipsis' && /· (haftalık market|konser)$/.test(i.detail);
  const real = issues.filter(
    (i) => !noteByDesign(i) && (i.kind !== 'small-target' || !/landscape/.test(i.screen)),
  );
  expect(real, JSON.stringify(real.slice(0, 12), null, 1)).toEqual([]);
  expect(errors).toEqual([]);
});

// ───────────────────────── REVIEW CAPTURES (opt-in) ─────────────────────────

test('review screenshots of the production web app (WALIO_REVIEW_DIR)', async ({ page }) => {
  test.skip(!REVIEW_DIR, 'set WALIO_REVIEW_DIR to capture');
  await onboard(page);
  await addExpense(page, '1234,56', 'Market', 'haftalık market');
  await addExpense(page, '850', 'Yeme & İçme', 'akşam yemeği');
  await addExpense(page, '4200', 'Eğlence', 'konser');
  await addExpense(page, '320', 'Ulaşım', 'taksi');
  await visible(page, 'nav-summary').click();
  await shot(page, '01-mobile-summary');
  await visible(page, 'nav-budget').click();
  await shot(page, '02-mobile-budget');
  await visible(page, 'nav-add').click();
  await typeAmount(page, '245,90');
  await page
    .locator('[data-testid="expense-sheet"]:visible')
    .getByRole('radio', { name: 'Market', exact: true })
    .click();
  await shot(page, '03-mobile-add-expense');
  await page.keyboard.press('Escape');
  await sheetClosed(page);
  await visible(page, 'nav-analysis').click();
  await shot(page, '04-mobile-analysis');
  await visible(page, 'nav-history').click();
  await shot(page, '05-mobile-history');
  await openSettings(page);
  await shot(page, '06-mobile-settings');
  await page.locator('[data-testid="web-storage-notice"]').scrollIntoViewIfNeeded();
  await shot(page, '06b-mobile-settings-web-app');

  // Dark theme on the same data.
  await visible(page, 'theme-dark').click();
  await visible(page, 'settings-back').click();
  await visible(page, 'nav-summary').click();
  await shot(page, '14-dark-summary');
  await visible(page, 'nav-analysis').click();
  await shot(page, '15-dark-analysis');

  // Desktop browser: the phone layout centred, not stretched.
  await page.setViewportSize({ width: 1440, height: 900 });
  await visible(page, 'nav-summary').click();
  await shot(page, '16-desktop-summary-dark');
  await openSettings(page);
  await visible(page, 'theme-light').click();
  await visible(page, 'settings-back').click();
  await visible(page, 'nav-budget').click();
  await shot(page, '17-desktop-budget-light');
  await page.setViewportSize({ width: 820, height: 1180 });
  await visible(page, 'nav-summary').click();
  await shot(page, '18-tablet-summary');
  await page.setViewportSize({ width: 844, height: 390 });
  await visible(page, 'nav-add').click();
  await shot(page, '19-landscape-add-sheet-scrolls');
});
