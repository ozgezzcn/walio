// Metro asset plugin (transformer.assetPlugins), registered only for the production web build
// (scripts/build-web.mjs sets WALIO_WEB_EXPORT=1; D-067).
//
// Expo writes assets that come from packages (expo-sqlite's wa-sqlite.wasm, expo-router's images)
// to /assets/node_modules/... in a web export. Cloudflare's upload (Wrangler) skips every
// "node_modules" folder, so those files would never reach the host: the SQLite worker would get
// index.html instead of WebAssembly and the service worker install would fail on the missing
// precache entries.
//
// The plugin renames that path segment to "vendor". Expo derives both the URL in the bundle and the
// file's location in the export from the same httpServerLocation, so the two stay in step. Only
// export locations (`?export_path=`) are touched; the dev server and native builds are unaffected.
'use strict';

const EXPORT_PATH = '?export_path=';
const NODE_MODULES_SEGMENT = /(^|\/)node_modules(?=\/|$)/g;
const REPLACEMENT_SEGMENT = 'vendor';

/** "/assets?export_path=/assets/node_modules/x" → "/assets?export_path=/assets/vendor/x"; others unchanged. */
function rewriteHttpServerLocation(location) {
  const start = location.indexOf(EXPORT_PATH);
  if (start < 0) return location;
  const head = location.slice(0, start + EXPORT_PATH.length);
  const exportPath = location.slice(start + EXPORT_PATH.length);
  return head + exportPath.replace(NODE_MODULES_SEGMENT, `$1${REPLACEMENT_SEGMENT}`);
}

function assetPathPlugin(asset) {
  const httpServerLocation = rewriteHttpServerLocation(asset.httpServerLocation);
  return httpServerLocation === asset.httpServerLocation ? asset : { ...asset, httpServerLocation };
}

module.exports = assetPathPlugin;
module.exports.rewriteHttpServerLocation = rewriteHttpServerLocation;
