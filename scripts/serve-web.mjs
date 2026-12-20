/**
 * Serves a production web build locally the way the static host does (D-063): the headers from
 * its `_headers` file, single-page fallback to index.html, `/index.html` → `/` redirect, correct
 * MIME types (wasm) and gzip for text and wasm, as static hosts compress. For local QA only.
 *   node scripts/serve-web.mjs [dir=dist] [port=8090]
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const dir = resolve(process.argv[2] ?? 'dist');
const port = Number(process.argv[3] ?? 8090);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.json', '.webmanifest', '.wasm', '.svg', '.css', '.ttf']);
const gzipCache = new Map();
/** Keyed by path, size and modification time: an edited file (a new deploy) is never served stale. */
const gzipped = (file) => {
  const { size, mtimeMs } = statSync(file);
  const key = `${file}:${size}:${mtimeMs}`;
  if (!gzipCache.has(key)) gzipCache.set(key, gzipSync(readFileSync(file)));
  return gzipCache.get(key);
};

/** `_headers`: a path pattern line, then indented `Name: value` lines. */
function parseHeaders(text) {
  const rules = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) rules.push({ pattern: line.trim(), headers: [] });
    else
      rules.at(-1)?.headers.push(
        line
          .trim()
          .split(/:\s*(.*)/s)
          .slice(0, 2),
      );
  }
  return rules;
}
const headersFile = join(dir, '_headers');
const rules = existsSync(headersFile) ? parseHeaders(readFileSync(headersFile, 'utf8')) : [];
const matches = (pattern, path) =>
  new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(path);

createServer((req, res) => {
  let path;
  try {
    path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end(); // malformed escape (e.g. %E0)
    return;
  }
  if (path === '/index.html') {
    res.writeHead(308, { Location: '/' }).end();
    return;
  }
  let file = normalize(join(dir, path));
  // Host configuration files are read by the host, never served.
  if ((file !== dir && !file.startsWith(dir + sep)) || path === '/_headers' || path === '/_redirects') {
    res.writeHead(404).end();
    return;
  }
  if (!existsSync(file) || statSync(file).isDirectory()) {
    // Missing static files are real 404s; every other path is an app route.
    if (extname(path)) {
      res.writeHead(404).end();
      return;
    }
    file = join(dir, 'index.html');
  }
  const headers = { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' };
  for (const rule of rules)
    if (matches(rule.pattern, path)) for (const [k, v] of rule.headers) headers[k] = v;
  let body = readFileSync(file);
  if (COMPRESSIBLE.has(extname(file)) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
    body = gzipped(file);
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
  }
  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}).listen(port, () => process.stdout.write(`Serving ${dir} on http://localhost:${port}\n`));
