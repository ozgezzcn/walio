import { defineConfig, type PlaywrightTestConfig } from '@playwright/test';

/**
 * Visual QA on the Expo web build (docs/VISUAL_TESTING.md).
 * Web viewports approximate phone screens; they are NOT native iOS/Android tests.
 * Uses the locally installed Chrome (channel) so no browser is downloaded.
 */

export const VIEWPORTS = [
  { name: 'iphone-se', width: 375, height: 667, scale: 2 },
  { name: 'iphone-11', width: 414, height: 896, scale: 2 },
  { name: 'iphone-13', width: 390, height: 844, scale: 3 },
  { name: 'iphone-15-pro', width: 393, height: 852, scale: 3 },
  { name: 'iphone-15-pro-max', width: 430, height: 932, scale: 3 },
  { name: 'android-360', width: 360, height: 800, scale: 3 },
  { name: 'android-412', width: 412, height: 915, scale: 2.625 },
  { name: 'narrow-320', width: 320, height: 568, scale: 2 },
] as const;

const THEMES = ['light', 'dark'] as const;

const projects: PlaywrightTestConfig['projects'] = VIEWPORTS.flatMap((vp) =>
  THEMES.map((theme) => ({
    name: `${vp.name}-${theme}`,
    use: {
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.scale,
      isMobile: true,
      hasTouch: true,
      colorScheme: theme,
    },
  })),
);

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.artifacts/results',
  snapshotPathTemplate: '{testDir}/__baselines__/{projectName}/{arg}{ext}',
  timeout: 90_000,
  expect: { timeout: 15_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' } },
  fullyParallel: true,
  workers: 4,
  reporter: [['list'], ['html', { outputFolder: './e2e/.artifacts/report', open: 'never' }]],
  use: {
    baseURL: process.env.WALIO_WEB_URL ?? 'http://localhost:8081',
    channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome',
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  // Reuses the running Metro dev server (Expo Go session) when there is one.
  webServer: {
    command: 'npx expo start --web --port 8081',
    url: 'http://localhost:8081',
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects,
});
