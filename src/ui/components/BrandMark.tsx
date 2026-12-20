import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius } from '@/theme/tokens/layout';

import { brandPaths } from './brandGeometry';

type Props = { size?: number };

/** Faint rest of the ring behind the progress arc (the budget "track"), as in the icon. */
const TRACK_OPACITY = 0.26;
/** Ring radius relative to the tile, same as the splash/favicon mark (assets/brand/generate.mjs). */
const RING_SCALE = 0.3;

/**
 * Walio mark: a rounded tile in the theme's ring gradient holding the "W" that grows out of the
 * budget ring (brandGeometry.ts, D-059) — same symbol as the app icon and splash.
 */
export function BrandMark({ size = 32 }: Props) {
  const theme = useTheme();
  const { stroke, track, strokeWidth } = brandPaths(size / 2, size / 2, size * RING_SCALE);
  const line = {
    stroke: theme.colors.onPrimary,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <View aria-hidden>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="brandTile" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={theme.ringGradient[0]} />
            <Stop offset="1" stopColor={theme.ringGradient[1]} />
          </LinearGradient>
        </Defs>
        <Rect width={size} height={size} rx={radius.sm} fill="url(#brandTile)" />
        <Path d={track} {...line} strokeOpacity={TRACK_OPACITY} />
        <Path d={stroke} {...line} />
      </Svg>
    </View>
  );
}
