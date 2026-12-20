import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { chromium, expect, test, type Page } from '@playwright/test';

import { onboard, typeAmount, visible } from './realApp';

/**
 * Demo video of the REAL app on the web build (opt-in: `MOTION_VIDEO=1`,
 * iphone-13-light). Real clock and full motion (a fixed clock stalls the screencast). Setup
 * (onboarding + seed expenses) is recorded too, then cut away: the show is framed by two short
 * full-screen magenta markers (Playwright's WebM timeline does not follow the wall clock), and the
 * local Chrome trims between them and re-encodes to H.264 MP4 with MediaRecorder (no ffmpeg).
 * Output: e2e/.artifacts/video/walio-motion.mp4
 */
const OUT = path.join('e2e', '.artifacts', 'video');
const SIZE = { width: 390, height: 844 };

test.use({ reducedMotion: 'no-preference', video: { mode: 'on', size: SIZE } });

// eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured fixtures argument
test.beforeEach(({}, info) => {
  test.skip(process.env.MOTION_VIDEO !== '1', 'review video is opt-in');
  test.skip(info.project.name !== 'iphone-13-light', 'one video, iPhone 13 light');
  test.setTimeout(600_000);
});

const pause = (page: Page, ms: number) => page.waitForTimeout(ms);
const pad = (n: number) => String(n).padStart(2, '0');
const MARKER = '#FF00FF';

/** A full-screen marker frame the encoder cuts on (never part of the output). */
async function marker(page: Page) {
  await page.evaluate((color) => {
    const el = document.createElement('div');
    el.id = 'video-marker';
    el.style.cssText = `position:fixed;inset:0;background:${color};z-index:2147483647`;
    document.body.appendChild(el);
  }, MARKER);
  await pause(page, 800);
  await page.evaluate(() => document.getElementById('video-marker')?.remove());
}

async function seed(page: Page, amount: string, category: string, daysAgo: number) {
  const d = new Date();
  d.setDate(Math.max(1, d.getDate() - daysAgo));
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  await visible(page, 'nav-add').click();
  await typeAmount(page, amount);
  await page
    .locator('[data-testid="expense-sheet"]:visible')
    .getByRole('radio', { name: category, exact: true })
    .click();
  await visible(page, 'expense-more').click();
  await visible(page, `date-${date}`).click();
  await visible(page, 'save-expense').click();
  await expect(page.locator('[data-testid="expense-sheet"]:visible')).toHaveCount(0, { timeout: 10_000 });
}

/** Human-paced drag across the bar chart (scrubbing). */
async function scrub(page: Page) {
  const box = await visible(page, 'trend-bars').boundingBox();
  if (!box) return;
  const y = box.y + box.height - 6;
  await page.mouse.move(box.x + 8, y);
  await page.mouse.down();
  for (let i = 1; i <= 24; i += 1) {
    await page.mouse.move(box.x + 8 + (i / 24) * (box.width - 16), y);
    await pause(page, 55);
  }
  await page.mouse.up();
}

test('review video: dashboard → add → roll → analysis → theme', async ({ page }) => {
  await onboard(page, { now: null });
  for (const [amount, category, ago] of [
    ['1240', 'Market', 12],
    ['415,90', 'Yeme & İçme', 9],
    ['2350', 'Ev & Faturalar', 7],
    ['640', 'Eğlence', 4],
    ['320', 'Ulaşım', 2],
  ] as const)
    await seed(page, amount, category, ago);
  await visible(page, 'nav-summary').click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await pause(page, 1200);

  // Expo's web dev-tools button is not part of the app.
  await page.addStyleTag({ content: '#error-toast { display: none !important; }' });
  await marker(page);
  await pause(page, 1800); // dashboard
  await visible(page, 'nav-add').click(); // FAB press + sheet
  await pause(page, 700);
  for (const key of ['1', '8', '5', '0']) {
    await visible(page, `keypad-${key}`).click();
    await pause(page, 260);
  }
  await page
    .locator('[data-testid="expense-sheet"]:visible')
    .getByRole('radio', { name: 'Yeme & İçme', exact: true })
    .click(); // category select
  await pause(page, 900);
  await visible(page, 'save-expense').click(); // success → close → remaining rolls
  await pause(page, 3200);

  await visible(page, 'nav-analysis').click(); // bars grow in (first show)
  await pause(page, 1600);
  await visible(page, 'analysis-trend').evaluate((el) =>
    el.scrollIntoView({ block: 'center', behavior: 'smooth' }),
  );
  await pause(page, 900);
  await scrub(page);
  await pause(page, 900);
  await visible(page, 'analysis-distribution').evaluate((el) =>
    el.scrollIntoView({ block: 'center', behavior: 'smooth' }),
  );
  await pause(page, 900);
  const row = (name: string) =>
    page.locator('[data-testid^="distribution-row-"]:visible', { hasText: name }).first();
  await row('Ev & Faturalar').click(); // donut emphasis
  await pause(page, 1300);
  await row('Market').click();
  await pause(page, 1300);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await pause(page, 700);
  await visible(page, 'analysis-period-lastMonth').click();
  await pause(page, 1100);
  await visible(page, 'analysis-period-thisMonth').click(); // bars regrow
  await pause(page, 1300);

  await visible(page, 'nav-summary').click();
  await pause(page, 700);
  await visible(page, 'open-settings').click();
  await pause(page, 900);
  await visible(page, 'theme-dark').click(); // theme cross-fade
  await pause(page, 1300);
  await visible(page, 'settings-back').click();
  await pause(page, 2000);
  await marker(page);

  const video = page.video();
  await page.close();
  const webm = await video?.path();
  if (!webm) throw new Error('no recording');
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, 'walio-motion.mp4'), await toMp4(webm));
});

/** Keeps what lies between the two markers and re-encodes it as H.264 MP4, in real time. */
async function toMp4(webm: string): Promise<Buffer> {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  await page.route('http://video.local/**', (route) =>
    route.request().url().endsWith('.webm')
      ? route.fulfill({ body: readFileSync(webm), contentType: 'video/webm' })
      : route.fulfill({
          body: '<video id="v" src="/in.webm" muted playsinline></video>',
          contentType: 'text/html',
        }),
  );
  await page.goto('http://video.local/');
  const { base64, seconds } = await page.evaluate(
    async ({ size }) => {
      const mime = 'video/mp4;codecs=avc1.4D401F';
      if (!MediaRecorder.isTypeSupported(mime)) throw new Error(`${mime} not supported`);
      const v = document.getElementById('v') as HTMLVideoElement;
      await new Promise((r) =>
        v.readyState >= 2 ? r(null) : v.addEventListener('loadeddata', r, { once: true }),
      );
      const probe = document.createElement('canvas');
      probe.width = 4;
      probe.height = 4;
      const probeCtx = probe.getContext('2d', { willReadFrequently: true });
      const isMarker = () => {
        probeCtx?.drawImage(v, 0, 0, 4, 4);
        const [r = 0, g = 0, b = 0] = probeCtx?.getImageData(1, 1, 1, 1).data ?? [];
        return r > 200 && g < 70 && b > 200;
      };
      const until = (test: () => boolean) =>
        new Promise<void>((r) => {
          const tick = () => (test() || v.ended ? r() : requestAnimationFrame(tick));
          tick();
        });
      // No seek index in Playwright's WebM: fast-forward to the end of the first marker.
      v.playbackRate = 4;
      await v.play();
      await until(isMarker);
      await until(() => !isMarker());
      v.pause();
      v.playbackRate = 1;
      const canvas = document.createElement('canvas');
      canvas.width = size.width * 2;
      canvas.height = size.height * 2;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no canvas');
      const rec = new MediaRecorder(canvas.captureStream(30), {
        mimeType: mime,
        videoBitsPerSecond: 8_000_000,
        // A keyframe every second, so players can seek (Chrome MediaRecorder option).
        videoKeyFrameIntervalDuration: 1000,
      } as MediaRecorderOptions);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      const done = new Promise((r) => (rec.onstop = r));
      const draw = () => {
        if (isMarker() || v.ended) {
          rec.stop();
          return;
        }
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        requestAnimationFrame(draw);
      };
      rec.start(1000);
      const startedAt = performance.now();
      await v.play();
      draw();
      await done;
      const seconds = (performance.now() - startedAt) / 1000;
      const bytes = new Uint8Array(await new Blob(chunks, { type: 'video/mp4' }).arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000)
        s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return { base64: btoa(s), seconds };
    },
    { size: SIZE },
  );
  await browser.close();
  return writeDuration(Buffer.from(base64, 'base64'), seconds);
}

/**
 * Chrome's chunked MP4 MediaRecorder output is fragmented with zero (or wrongly scaled) header
 * durations, so players show a 2–3 s length and can't seek. Write the real length into the
 * movie, track and media headers (v1 boxes; tkhd uses the movie timescale).
 */
function writeDuration(mp4: Buffer, seconds: number): Buffer {
  const box = (type: string) => mp4.indexOf(Buffer.from(type, 'latin1')) - 4;
  const mvhd = box('mvhd');
  const tkhd = box('tkhd');
  const mdhd = box('mdhd');
  if ([mvhd, tkhd, mdhd].some((at) => at < 0 || mp4[at + 8] !== 1)) return mp4;
  const movieScale = mp4.readUInt32BE(mvhd + 28);
  const units = (scale: number) => BigInt(Math.round(seconds * scale));
  mp4.writeBigUInt64BE(units(movieScale), mvhd + 32);
  mp4.writeBigUInt64BE(units(movieScale), tkhd + 36);
  mp4.writeBigUInt64BE(units(mp4.readUInt32BE(mdhd + 28)), mdhd + 32);
  return mp4;
}
