import { useEffect, useId, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { duration } from '@/theme/tokens/motion';
import { timing } from '@/ui/animations/motion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const GLOW_RATIO = 1.6;

export type RingStatus = 'healthy' | 'warning' | 'over';

type Props = {
  /** Used share in per-mille (P6) — the same integer the percent label is built from. */
  permille: number;
  status: RingStatus;
  size: number;
  strokeWidth: number;
  delayMs?: number;
  accessibilityLabel: string;
  accessibilityValueText: string;
  children?: ReactNode;
};

/**
 * Budget ring (react-native-svg + Reanimated animated props, D-020).
 * Healthy: theme gradient. Warning: warning color. Over: the full ring turns a soft danger tone
 * and the overspent share draws as a second, solid danger segment on top. Glow only in Midnight.
 */
export function BudgetRing({
  permille,
  status,
  size,
  strokeWidth,
  delayMs = 0,
  accessibilityLabel,
  accessibilityValueText,
  children,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const gradientId = `ring-${useId().replace(/:/g, '')}`;
  // The glow is wider than the arc: size the circle so the glow stays inside the canvas.
  const glowWidth = strokeWidth * GLOW_RATIO;
  const r = (size - glowWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const center = size / 2;
  const main = Math.min(permille, 1000) / 1000;
  const overflow = Math.min(Math.max(permille - 1000, 0), 1000) / 1000;

  const mainProgress = useSharedValue(0);
  const overflowProgress = useSharedValue(0);
  useEffect(() => {
    const config = timing(duration.chart, reduced);
    mainProgress.set(withDelay(reduced ? 0 : delayMs, withTiming(main, config)));
    overflowProgress.set(withDelay(reduced ? 0 : delayMs + duration.base, withTiming(overflow, config)));
  }, [delayMs, main, mainProgress, overflow, overflowProgress, reduced]);

  // Round caps add strokeWidth/2 at both ends: shorten the dash by one stroke width and start it
  // half a stroke late, so the drawn arc (caps included) covers exactly progress × circumference.
  const capOffsetDeg = ((strokeWidth / 2 / r) * 180) / Math.PI;
  const arcProps = (progress: number, width: number = strokeWidth) => {
    'worklet';
    const visible = progress * circumference - width;
    return {
      strokeDashoffset: circumference - Math.max(visible, 0),
      // A zero-length dash still paints a round dot: hide the arc until there is progress.
      strokeOpacity: progress > 0 ? 1 : 0,
    };
  };
  const mainArc = useAnimatedProps(() => arcProps(mainProgress.get()));
  // The glow's caps are wider than the arc's: shorten and shift it by its own width so it stays a
  // uniform halo around the arc instead of protruding past both ends as a blob.
  const glowArc = useAnimatedProps(() => arcProps(mainProgress.get(), glowWidth));
  const glowTransform = `rotate(${((glowWidth / 2 / r) * 180) / Math.PI} ${center} ${center})`;
  const overflowArc = useAnimatedProps(() => arcProps(overflowProgress.get()));
  const arcTransform = `rotate(${capOffsetDeg} ${center} ${center})`;

  const mainStroke =
    status === 'over'
      ? theme.colors.danger
      : status === 'warning'
        ? theme.colors.warning
        : `url(#${gradientId})`;

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.min(100, Math.floor(permille / 10)),
        text: accessibilityValueText,
      }}
    >
      {/* Start at 12 o'clock by rotating the whole canvas (portable across iOS/Android/web). */}
      <Svg width={size} height={size} style={styles.rotated}>
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={theme.ringGradient[0]} />
            <Stop offset="1" stopColor={theme.ringGradient[1]} />
          </LinearGradient>
        </Defs>
        <Circle
          cx={center}
          cy={center}
          r={r}
          stroke={theme.colors.surfaceMuted}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {theme.isDark && status !== 'over' ? (
          <AnimatedCircle
            cx={center}
            cy={center}
            r={r}
            stroke={theme.colors.glow}
            strokeWidth={glowWidth}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            animatedProps={glowArc}
            transform={glowTransform}
            fill="none"
          />
        ) : null}
        <AnimatedCircle
          cx={center}
          cy={center}
          r={r}
          stroke={mainStroke}
          opacity={status === 'over' ? 0.35 : 1}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={mainArc}
          transform={arcTransform}
          fill="none"
        />
        {status === 'over' ? (
          <AnimatedCircle
            cx={center}
            cy={center}
            r={r}
            stroke={theme.colors.danger}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            animatedProps={overflowArc}
            transform={arcTransform}
            fill="none"
          />
        ) : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  rotated: { transform: [{ rotate: '-90deg' }] },
});
