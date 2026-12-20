import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { radius } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { timing } from '@/ui/animations/motion';

type Props = {
  /** Visual-only ratio (M6); clamped to 0..1. */
  progress: number;
  color: string;
  height?: number;
  delayMs?: number;
};

const DEFAULT_HEIGHT = 6;

/**
 * Thin progress bar. The fill slides in with translateX (UI thread) instead of scaleX, so its
 * rounded end keeps its shape at every value.
 */
export function ProgressBar({ progress, color, height = DEFAULT_HEIGHT, delayMs = 0 }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const target = Math.max(0, Math.min(progress, 1));
  const [trackWidth, setTrackWidth] = useState(0);
  const shown = useSharedValue(0);
  // Status colour changes (e.g. into "over") cross-fade instead of snapping.
  const [colors, setColors] = useState({ from: color, to: color });
  if (color !== colors.to) setColors({ from: colors.to, to: color });
  const blend = useSharedValue(1);
  useEffect(() => {
    blend.set(reduced ? 1 : 0);
    if (!reduced) blend.set(withTiming(1, timing(duration.base, reduced)));
  }, [blend, colors, reduced]);

  useEffect(() => {
    shown.set(withDelay(reduced ? 0 : delayMs, withTiming(target, timing(duration.chart, reduced))));
  }, [delayMs, reduced, shown, target]);

  const fillStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(blend.get(), [0, 1], [colors.from, colors.to]),
    transform: [{ translateX: -(1 - shown.get()) * trackWidth }],
  }));

  const onLayout = (e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width);

  return (
    <View
      onLayout={onLayout}
      style={[styles.track, { height, backgroundColor: theme.colors.surfaceMuted }]}
      aria-hidden
    >
      <Animated.View style={[styles.fill, { opacity: trackWidth > 0 ? 1 : 0 }, fillStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: radius.full, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: radius.full },
});
