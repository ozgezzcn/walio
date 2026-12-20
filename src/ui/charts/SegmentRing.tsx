import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { duration, easing } from '@/theme/tokens/motion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type RingPart = { key: string; color: string; weight: number };

type Props = {
  parts: readonly RingPart[];
  size: number;
  strokeWidth: number;
  /** Gap between parts while drawing, in degrees. 0 after `merged` turns true. */
  gapDeg?: number;
  /** Draw-in duration for the whole ring. */
  drawMs?: number;
  delayMs?: number;
  /** When true, the gaps close so the parts read as one completed ring. */
  merged?: boolean;
  /** Track under the parts (muted). */
  track?: boolean;
  children?: ReactNode;
  accessibilityLabel?: string;
};

const DEFAULT_GAP_DEG = 6;
const FULL_DEG = 360;
const STAGGER_SHARE = 0.35;

/**
 * Category parts drawn in sequence around one ring (onboarding welcome and success).
 * `merged` closes the gaps: the "plan is complete" moment of the completion animation.
 * Reduced motion: drawn and merged states appear without animation.
 */
export function SegmentRing({
  parts,
  size,
  strokeWidth,
  gapDeg = DEFAULT_GAP_DEG,
  drawMs = duration.chart,
  delayMs = 0,
  merged = false,
  track = true,
  children,
  accessibilityLabel,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);
  const gap = useSharedValue(merged ? 0 : gapDeg);

  useEffect(() => {
    if (reduced) {
      progress.set(1);
      return;
    }
    progress.set(0);
    progress.set(
      withDelay(delayMs, withTiming(1, { duration: drawMs, easing: Easing.bezier(...easing.emphasizedOut) })),
    );
  }, [delayMs, drawMs, progress, reduced]);

  useEffect(() => {
    const target = merged ? 0 : gapDeg;
    gap.set(
      reduced
        ? target
        : withTiming(target, { duration: duration.base, easing: Easing.bezier(...easing.standard) }),
    );
  }, [gap, gapDeg, merged, reduced]);

  const r = (size - strokeWidth) / 2;
  const center = size / 2;
  const totalWeight = parts.reduce((sum, p) => sum + p.weight, 0) || 1;
  const shares = parts.map((p) => p.weight / totalWeight);
  const starts = shares.map((_, i) => shares.slice(0, i).reduce((sum, s) => sum + s, 0));

  return (
    <View
      style={{ width: size, height: size }}
      accessible={accessibilityLabel !== undefined}
      accessibilityLabel={accessibilityLabel}
      aria-hidden={accessibilityLabel === undefined}
    >
      <Svg width={size} height={size}>
        {track ? (
          <Circle
            cx={center}
            cy={center}
            r={r}
            stroke={theme.colors.surfaceMuted}
            strokeWidth={strokeWidth}
            fill="none"
          />
        ) : null}
        {parts.map((part, index) => (
          <Arc
            key={part.key}
            index={index}
            count={parts.length}
            startShare={starts[index] ?? 0}
            share={shares[index] ?? 0}
            r={r}
            center={center}
            strokeWidth={strokeWidth}
            color={part.color}
            progress={progress}
            gap={gap}
          />
        ))}
      </Svg>
      {children ? <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View> : null}
    </View>
  );
}

type ArcProps = {
  index: number;
  count: number;
  startShare: number;
  share: number;
  r: number;
  center: number;
  strokeWidth: number;
  color: string;
  progress: SharedValue<number>;
  gap: SharedValue<number>;
};

function Arc({ index, count, startShare, share, r, center, strokeWidth, color, progress, gap }: ArcProps) {
  const circumference = 2 * Math.PI * r;
  const stagger = count > 1 ? STAGGER_SHARE / (count - 1) : 0;
  const animatedProps = useAnimatedProps(() => {
    // Each part starts a little after the previous one and all finish together.
    const local = Math.min(1, Math.max(0, (progress.get() - index * stagger) / (1 - STAGGER_SHARE)));
    const gapLength = (gap.get() / FULL_DEG) * circumference;
    const length = Math.max(0, share * circumference - gapLength) * local;
    return {
      strokeDashoffset: circumference - length,
      strokeOpacity: length > 0.5 ? 1 : 0,
    };
  });
  const angle = startShare * FULL_DEG - 90;
  return (
    <AnimatedCircle
      cx={center}
      cy={center}
      r={r}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="butt"
      strokeDasharray={`${circumference} ${circumference}`}
      fill="none"
      transform={`rotate(${angle} ${center} ${center})`}
      animatedProps={animatedProps}
    />
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
