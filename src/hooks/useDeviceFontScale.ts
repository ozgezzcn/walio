import { useWindowDimensions } from 'react-native';

import { useSettingsStore } from '@/store/settingsStore';
import { fontScaleCap, type ScaleRole } from '@/theme/tokens/typography';

/** Clamps an OS font scale into the range a text role allows (never below 1). */
export function clampFontScale(scale: number, role: ScaleRole): number {
  if (!Number.isFinite(scale) || scale <= 1) return 1;
  return Math.min(scale, fontScaleCap[role]);
}

/**
 * Raw device font scale (or the dev override). Text applies it in JS (D-030) so layout
 * measurement and drawing always use the same font size on every platform.
 */
export function useDeviceFontScale(): number {
  const { fontScale } = useWindowDimensions();
  const override = useSettingsStore((s) => s.fontScaleOverride);
  return override ?? fontScale;
}
