// Metro configuration (D-039). Web: expo-sqlite runs SQLite as WebAssembly in a worker. Its
// synchronous API needs SharedArrayBuffer (cross-origin isolated pages only); Walio uses only the
// async API, which works without it (verified, D-064), but the dev server sends the headers
// Expo documents. Native builds (Expo Go) are unaffected by these headers.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.assetExts.push('wasm');

// Zod's entry points re-export every locale (`export * as locales`); Metro bundles them all.
// Walio uses only the default English messages, so that index resolves to an English-only module
// on every platform (D-064).
const ZOD_LOCALES = path.resolve(__dirname, 'scripts/metro/zod-locales-en.js');
const fromZod = /[\\/]node_modules[\\/]zod[\\/]v4[\\/](classic|mini|core)[\\/]/;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '../locales/index.js' && fromZod.test(context.originModulePath)) {
    return { type: 'sourceFile', filePath: ZOD_LOCALES };
  }
  return context.resolveRequest(context, moduleName, platform);
};

config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};

// Production web build only (scripts/build-web.mjs): package assets are exported under
// /assets/vendor/ instead of /assets/node_modules/, which Cloudflare's upload skips (D-067).
// Not registered for the dev server or native exports.
if (process.env.WALIO_WEB_EXPORT === '1') {
  config.transformer.assetPlugins = [
    ...(config.transformer.assetPlugins ?? []),
    require.resolve('./scripts/metro/assetPathPlugin'),
  ];
}

module.exports = config;
