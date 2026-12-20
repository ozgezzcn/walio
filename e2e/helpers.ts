import { expect, type Page } from '@playwright/test';

/** Fixed clock so day-dependent numbers (daily available, days left) are reproducible. */
export const FIXED_NOW = new Date('2026-12-15T10:00:00+03:00');

/** Dev preview route (`/preview`, mock data); `scenario` loads a demo budget state. */
export async function openApp(page: Page, scenario?: string): Promise<void> {
  await page.clock.setFixedTime(FIXED_NOW);
  await page.goto(scenario ? `/preview?scenario=${scenario}` : '/preview');
  await expect(page.getByTestId('hero-remaining')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

export const byId = (page: Page, id: string) => page.getByTestId(id).first();

export async function tap(page: Page, id: string): Promise<void> {
  await byId(page, id).click();
}

/** Sets the in-app dev text-size override (D-030 scaling runs in JS, so web reflects it). */
export async function setFontScale(page: Page, target: 1 | 1.15 | 1.3 | 1.5 | 2): Promise<void> {
  const steps = [1, 1.15, 1.3, 1.5, 2];
  const presses = steps.indexOf(target);
  for (let i = 0; i < presses; i += 1) await tap(page, 'dev-font-scale');
  await page.evaluate(() => window.scrollTo(0, 0));
}

export type LayoutIssue = { kind: string; detail: string };

/**
 * In-page layout audit: clipped or ellipsized text, horizontal overflow, small touch targets.
 * Runs on visible elements only (hidden tabs are skipped).
 */
export async function auditLayout(page: Page): Promise<LayoutIssue[]> {
  return page.evaluate(() => {
    const issues: { kind: string; detail: string }[] = [];
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const label = (el: Element) =>
      (el.getAttribute('data-testid') ?? el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 60);

    for (const el of Array.from(document.querySelectorAll('div, span'))) {
      if (!visible(el) || el.children.length > 0 || !(el.textContent ?? '').trim()) continue;
      const s = getComputedStyle(el);
      const he = el as HTMLElement;
      // scrollWidth rounds to whole pixels; a sub-pixel overflow still draws "…", so measure the glyphs.
      const range = document.createRange();
      range.selectNodeContents(el);
      const textWidth = range.getBoundingClientRect().width;
      const boxWidth = el.getBoundingClientRect().width;
      if (s.textOverflow === 'ellipsis' && textWidth > boxWidth + 0.1)
        issues.push({ kind: 'ellipsis', detail: label(el) });
      const clipsX = s.overflowX === 'hidden' || s.overflow === 'hidden';
      if (clipsX && he.scrollWidth > he.clientWidth + 1)
        issues.push({ kind: 'clipped-text', detail: label(el) });
    }

    // Text running outside its card / the screen.
    const vw = window.innerWidth;
    const insideScroller = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if (o === 'auto' || o === 'scroll') return true;
      }
      return false;
    };
    for (const el of Array.from(document.querySelectorAll('[dir="auto"]'))) {
      // Content of horizontal scrollers (category chips) is meant to extend past the edge.
      if (!visible(el) || insideScroller(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 0.5 || r.left < -0.5) issues.push({ kind: 'offscreen-text', detail: label(el) });
    }

    // A single word split across lines ("PayMobil" / "e") means its box is narrower than the word.
    for (const el of Array.from(document.querySelectorAll('[dir="auto"]'))) {
      if (!visible(el) || insideScroller(el)) continue;
      const node = Array.from(el.childNodes).find((n) => n.nodeType === Node.TEXT_NODE);
      const text = node?.textContent ?? '';
      if (!node || text.length < 2) continue;
      const range = document.createRange();
      let offset = 0;
      for (const word of text.split(/(\s+)/)) {
        if (word.trim().length > 1) {
          range.setStart(node, offset);
          range.setEnd(node, offset + word.length);
          const lines = new Set(Array.from(range.getClientRects()).map((r) => Math.round(r.top)));
          if (lines.size > 1) issues.push({ kind: 'broken-word', detail: word });
        }
        offset += word.length;
      }
    }

    for (const el of Array.from(document.querySelectorAll('[role="button"], [role="tab"], [role="radio"]'))) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5)
        issues.push({
          kind: 'small-target',
          detail: `${label(el)} ${Math.round(r.width)}x${Math.round(r.height)}`,
        });
    }
    return issues;
  });
}

/** True when b's box intersects a's box. */
export async function overlaps(page: Page, a: string, b: string): Promise<boolean> {
  const [ra, rb] = await Promise.all([byId(page, a).boundingBox(), byId(page, b).boundingBox()]);
  if (!ra || !rb) return false;
  return (
    ra.x < rb.x + rb.width && rb.x < ra.x + ra.width && ra.y < rb.y + rb.height && rb.y < ra.y + ra.height
  );
}
