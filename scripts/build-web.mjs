/**
 * Production web build (PWA, D-063):
 *   node scripts/build-web.mjs [outDir=dist]
 * 1. `expo export --platform web` with APP_VARIANT=production (display name "Walio") and
 *    WALIO_WEB_EXPORT=1 (package assets under /assets/vendor/, see scripts/metro/assetPathPlugin.js).
 * 2. Removes the export's own metadata file; fails if any file or bundle URL still uses a
 *    "node_modules" path (hosts such as Cloudflare do not upload those folders).
 * 3. Writes sw.js from scripts/sw.js with the build id (hash of every file) and the precache list.
 * No dependency beyond Node and the Expo CLI.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, process.argv[2] ?? 'dist');

// The Expo CLI is run with this Node directly (no shell): paths are passed through unchanged.
const expoCli = createRequire(import.meta.url).resolve('expo/bin/cli');
const result = spawnSync(
  process.execPath,
  [expoCli, 'export', '--platform', 'web', '--output-dir', outDir, '--clear'],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, APP_VARIANT: 'production', NODE_ENV: 'production', WALIO_WEB_EXPORT: '1' },
  },
);
if (result.status !== 0) process.exit(result.status ?? 1);

// Export bookkeeping, not part of the app. A virus scanner may still hold the new file; then it
// stays (harmless, no user data) but is never precached.
rmSync(join(outDir, 'metadata.json'), { force: true, maxRetries: 5 });

/** Files the browser never requests (host configuration) or that must stay out of the cache. */
const NOT_PRECACHED = new Set(['sw.js', '_headers', '_redirects', 'metadata.json']);

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

// The first screen needs the root layout and index route chunks, otherwise requested one after
// the other once the entry bundle has run. Preloads placed after the entry scripts start them
// next, without competing with the entry bundle (measured; preloading the SQLite wasm as well
// delayed first paint on slow connections, D-064). Hashed names are only known after export.
// Cloudflare (Wrangler) skips "node_modules" folders on upload: such a file would be missing in
// production (D-067). Checked on the export itself, before the service worker lists it.
const exported = walk(outDir).map((path) => relative(outDir, path).split(sep).join('/'));
const hidden = exported.filter((file) => file.split('/').includes('node_modules'));
const referencing = exported.filter(
  (file) => file.endsWith('.js') && readFileSync(join(outDir, file), 'utf8').includes('/node_modules/'),
);
if (hidden.length > 0 || referencing.length > 0) {
  throw new Error(`node_modules paths in the web build: ${[...hidden, ...referencing].join(', ')}`);
}

const routeChunks = walk(outDir)
  .map((path) => relative(outDir, path).split(sep).join('/'))
  .filter((file) => /^_expo\/static\/js\/web\/(_layout|index)-[0-9a-f]+\.js$/.test(file));
if (routeChunks.length !== 2) throw new Error(`expected 2 first-screen chunks, found ${routeChunks.length}`);
const indexPath = join(outDir, 'index.html');
writeFileSync(
  indexPath,
  readFileSync(indexPath, 'utf8').replace(
    '</body>',
    `${routeChunks.map((file) => `<link rel="preload" href="/${file}" as="script" />`).join('')}</body>`,
  ),
);

const files = walk(outDir)
  .map((path) => relative(outDir, path).split(sep).join('/'))
  .filter((file) => !NOT_PRECACHED.has(file))
  .sort();

const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)));
const build = hash.digest('hex').slice(0, 16);

// index.html is cached as "/" (the URL hosts serve it under), so it is never fetched via a redirect.
// Paths stay unencoded ("[id]-….js"): the browser requests them that way, so cache keys match.
const urls = files.map((file) => (file === 'index.html' ? '/' : `/${file}`));
const template = readFileSync(join(root, 'scripts', 'sw.js'), 'utf8');
writeFileSync(
  join(outDir, 'sw.js'),
  template
    .replace('__WALIO_BUILD__', build)
    .replace('= __WALIO_PRECACHE__;', `= ${JSON.stringify(urls, null, 2)};`),
);
process.stdout.write(`\nWalio web build ${build}: ${urls.length} files precached → ${outDir}\n`);
