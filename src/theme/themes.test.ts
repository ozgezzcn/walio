import { contrastRatio } from './contrast';
import { aurora, midnight, resolveThemeName } from './themes';
import { categoryColorKeys } from './tokens/colors';

describe('resolveThemeName', () => {
  it.each([
    ['light', 'dark', 'aurora'],
    ['dark', 'light', 'midnight'],
    ['system', 'dark', 'midnight'],
    ['system', 'light', 'aurora'],
    ['system', null, 'aurora'],
  ] as const)('preference %p with system %p → %p', (pref, system, expected) => {
    expect(resolveThemeName(pref, system)).toBe(expected);
  });
});

describe('theme token consistency', () => {
  it('Aurora and Midnight define exactly the same color tokens', () => {
    expect(Object.keys(midnight.colors).sort()).toEqual(Object.keys(aurora.colors).sort());
    expect(Object.keys(midnight.categoryColors).sort()).toEqual([...categoryColorKeys].sort());
    expect(Object.keys(aurora.categoryColors).sort()).toEqual([...categoryColorKeys].sort());
  });

  it.each([aurora, midnight])('$name text tokens meet WCAG AA 4.5:1 on background and surfaces', (theme) => {
    const c = theme.colors;
    for (const bg of [c.background, c.surface, c.elevatedSurface]) {
      for (const fg of [
        c.textPrimary,
        c.textSecondary,
        c.textMuted,
        c.primary,
        c.success,
        c.warning,
        c.danger,
      ]) {
        expect({ fg, bg, ratio: contrastRatio(fg, bg) >= 4.5 }).toEqual({ fg, bg, ratio: true });
      }
    }
    expect(contrastRatio(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([aurora, midnight])('$name UI boundaries and category icons meet 3:1', (theme) => {
    expect(contrastRatio(theme.colors.borderStrong, theme.colors.surface)).toBeGreaterThanOrEqual(3);
    for (const key of categoryColorKeys) {
      const { fg, bg } = theme.categoryColors[key];
      expect({ key, ok: contrastRatio(fg, bg) >= 3 }).toEqual({ key, ok: true });
    }
  });
});
