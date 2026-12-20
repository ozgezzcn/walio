/* global describe, it, expect */
/** D-067: package assets of the web export move from /assets/node_modules/ to /assets/vendor/. */
const assetPathPlugin = require('./assetPathPlugin');

const { rewriteHttpServerLocation } = assetPathPlugin;

describe('assetPathPlugin', () => {
  it('renames the node_modules segment of export locations', () => {
    expect(
      rewriteHttpServerLocation('/assets?export_path=/assets/node_modules/expo-sqlite/web/wa-sqlite'),
    ).toBe('/assets?export_path=/assets/vendor/expo-sqlite/web/wa-sqlite');
    expect(
      rewriteHttpServerLocation('/assets?export_path=/assets/node_modules/expo-router/node_modules/x/assets'),
    ).toBe('/assets?export_path=/assets/vendor/expo-router/vendor/x/assets');
  });

  it('leaves dev-server locations, app assets and look-alike names unchanged', () => {
    for (const location of [
      '/assets/?unstable_path=.%2Fnode_modules%2Fexpo-sqlite%2Fweb',
      '/assets?export_path=/assets/assets/images',
      '/assets?export_path=/assets/my_node_modules_x/a',
    ]) {
      expect(rewriteHttpServerLocation(location)).toBe(location);
    }
  });

  it('returns the same asset object when nothing changes, a copy otherwise', () => {
    const appAsset = { httpServerLocation: '/assets?export_path=/assets/assets/images', name: 'icon' };
    expect(assetPathPlugin(appAsset)).toBe(appAsset);
    const packageAsset = { httpServerLocation: '/assets?export_path=/assets/node_modules/p', name: 'w' };
    expect(assetPathPlugin(packageAsset)).toEqual({
      httpServerLocation: '/assets?export_path=/assets/vendor/p',
      name: 'w',
    });
    expect(packageAsset.httpServerLocation).toBe('/assets?export_path=/assets/node_modules/p');
  });
});
