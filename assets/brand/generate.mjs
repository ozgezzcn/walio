/**
 * Walio brand assets (D-058/D-059). Writes the editable SVGs to assets/brand/, renders every PNG
 * Expo needs to assets/images/ and the web app icons to public/icons/ (D-063), with the local
 * Chrome used for visual QA (no image dependency). Symbol geometry comes from src/ui/components/brandGeometry.ts (also used by the
 * in-app BrandMark), imported directly (Node ≥ 22.18 strips the types).
 *
 *   node assets/brand/generate.mjs
 *
 * Symbol = "W" + the budget ring in one stroke (see brandGeometry.ts). Colours: Aurora violet →
 * Midnight blue (theme tokens). No text on the icon.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from '@playwright/test';

import { brandPaths } from '../../src/ui/components/brandGeometry.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const brandDir = join(root, 'assets', 'brand');
const imageDir = join(root, 'assets', 'images');
const webIconDir = join(root, 'public', 'icons');

const AURORA = ['#6447F0', '#B39CFF']; // ringGradient, Aurora (light)
const MIDNIGHT = ['#4C8DFF', '#22D3EE']; // ringGradient, Midnight (dark)
const ICON = ['#6447F0', '#3D7BFF']; // app icon: Aurora violet → Midnight blue
const WHITE = '#FFFFFF';
const MIDNIGHT_ON_PRIMARY = '#05102A'; // Midnight onPrimary: the in-app dark BrandMark ring
/** Symbol centred in a `size` box. `scale` = ring radius / size; `weight` thickens small renders. */
function symbol({ size, scale, color = WHITE, track = 0.26, weight = 1 }) {
  const { stroke, track: trackPath, strokeWidth } = brandPaths(size / 2, size / 2, size * scale);
  const w = strokeWidth * weight;
  const common = `fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
  return [
    track > 0 ? `<path d="${trackPath}" ${common} stroke-opacity="${track}"/>` : '',
    `<path d="${stroke}" ${common}/>`,
  ].join('\n  ');
}

function gradient(id, [from, to]) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
}

const svg = (size, body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${defs ? `<defs>${defs}</defs>\n  ` : ''}${body}
</svg>
`;

// Full-bleed square: the OS applies its own mask (iOS squircle, launcher shapes).
const icon = (size = 1024) =>
  svg(
    size,
    `<rect width="${size}" height="${size}" fill="url(#bg)"/>
  <rect width="${size}" height="${size}" fill="url(#sheen)"/>
  ${symbol({ size, scale: 0.27 })}`,
    gradient('bg', ICON) +
      `<radialGradient id="sheen" cx="0.25" cy="0.15" r="0.9"><stop offset="0" stop-color="${WHITE}" stop-opacity="0.18"/><stop offset="0.6" stop-color="${WHITE}" stop-opacity="0"/></radialGradient>`,
  );

// Rounded tile with the symbol, as in the app (BrandMark): splash, favicon, docs.
const mark = (colors, size = 1024, { weight = 1, color = WHITE } = {}) =>
  svg(
    size,
    `<rect width="${size}" height="${size}" rx="${size * 0.25}" fill="url(#tile)"/>
  ${symbol({ size, scale: 0.3, weight, color })}`,
    gradient('tile', colors),
  );

// Android adaptive icon: 108 dp canvas, launcher masks keep the central 66 dp — the ring
// (outer Ø ≈ 50 % of the canvas) stays well inside it.
const adaptiveForeground = (size = 1024) => svg(size, symbol({ size, scale: 0.22 }));
const adaptiveBackground = (size = 1024) =>
  svg(size, `<rect width="${size}" height="${size}" fill="url(#bg)"/>`, gradient('bg', ICON));
const monochrome = (size = 1024) => svg(size, symbol({ size, scale: 0.22, track: 0.35 }));

const sources = {
  'walio-icon.svg': icon(),
  'walio-mark-aurora.svg': mark(AURORA),
  'walio-mark-midnight.svg': mark(MIDNIGHT, 1024, { color: MIDNIGHT_ON_PRIMARY }),
  'walio-symbol.svg': svg(1024, symbol({ size: 1024, scale: 0.4 })),
};

/** [output file, svg, pixel size, transparent?] — relative to assets/images/ unless absolute. */
const renders = [
  ['icon.png', icon(), 1024, false],
  ['android-icon-foreground.png', adaptiveForeground(), 1024, true],
  ['android-icon-background.png', adaptiveBackground(), 1024, false],
  ['android-icon-monochrome.png', monochrome(), 1024, true],
  ['splash-icon.png', mark(AURORA), 1024, true],
  ['splash-icon-dark.png', mark(MIDNIGHT, 1024, { color: MIDNIGHT_ON_PRIMARY }), 1024, true],
  // Heavier stroke so the ring still reads at 16–48 px.
  ['favicon.png', mark(ICON, 48, { weight: 1.25 }), 48, true],
  // Web app manifest: "any" = the rounded tile (shown unmasked); "maskable" = full bleed, the
  // ring stays inside the 80 % safe zone. iOS applies its own mask to the opaque touch icon.
  [join(webIconDir, 'icon-192.png'), mark(ICON, 192), 192, true],
  [join(webIconDir, 'icon-512.png'), mark(ICON, 512), 512, true],
  [join(webIconDir, 'maskable-512.png'), icon(512), 512, false],
  [join(webIconDir, 'apple-touch-icon.png'), icon(180), 180, false],
];

mkdirSync(brandDir, { recursive: true });
mkdirSync(webIconDir, { recursive: true });
for (const [name, content] of Object.entries(sources)) writeFileSync(join(brandDir, name), content);

// The locally installed Chrome, as in playwright.config.ts (no browser download).
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, content, size, transparent] of renders) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${content}</body></html>`);
  await page.locator('svg').screenshot({
    path: name.includes(':') || name.startsWith('/') ? name : join(imageDir, name),
    omitBackground: transparent,
  });
}
await browser.close();
process.stdout.write(`brand: ${Object.keys(sources).length} SVG sources, ${renders.length} PNGs`);
