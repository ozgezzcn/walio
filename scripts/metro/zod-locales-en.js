// Stand-in for zod's `locales/index.js` (D-064): Walio only uses Zod's default English messages
// (its classic schemas import `locales/en.js` directly) and never `z.locales`. Metro cannot
// tree-shake `export * as locales`, which otherwise bundles ~50 translations (~350 KB).
export { default as en } from 'zod/v4/locales/en.js';
