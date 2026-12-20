import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  useTapGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Line, Rect } from 'react-native-svg';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { radius } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { timing } from '@/ui/animations/motion';

import { haptics } from '@/utils/haptics';

type Bar = { key: string; valueMinor: number };

type Props = {
  bars: readonly Bar[];
  height: number;
  /** Index of today (bars after it are future days, drawn as empty). */
  lastIndex: number;
  /** First tracked bar (R6); earlier bars are untracked: no bar, not selectable. Default 0. */
  firstIndex?: number;
  /** Daily plan line (limit / days), optional. */
  referenceMinor?: number;
  selectedIndex: number | null;
  onSelect: (index: number | null) => void;
  accessibilityLabel: string;
  /** Screen readers: swipe up/down moves the selected day (the parent announces it). */
  accessibilityHint?: string;
  testID?: string;
  /** Bars grow in from the baseline when this changes (first show, period change). */
  animationKey?: string;
};

const BAR_GAP_RATIO = 0.28;

/**
 * Daily spending bars, y-axis from 0. Tap or drag across to scrub: the selected day is reported
 * to the parent (which prints the exact amount) with a light haptic per day change. The day index
 * is computed on the UI thread and JS is called only when it changes, never per frame. Screen
 * readers get the same scrubbing as an adjustable control (increment / decrement).
 */
export function DailyBars({
  bars,
  height,
  lastIndex,
  firstIndex = 0,
  referenceMinor,
  selectedIndex,
  onSelect,
  accessibilityLabel,
  accessibilityHint,
  testID = 'daily-bars',
  animationKey,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  // One scale on the UI thread for the whole plot; it ends at exactly 1, so the drawn heights
  // are the real values. Plays when the plot first gets a width (a tab that was hidden until now)
  // and on `animationKey` changes. Reduced motion: drawn final at once.
  const grow = useSharedValue(reduced ? 1 : 0);
  const [width, setWidth] = useState(0);
  const laidOut = width > 0;
  useEffect(() => {
    if (!laidOut) return;
    if (reduced) {
      grow.set(1);
      return;
    }
    grow.set(0);
    grow.set(withTiming(1, timing(duration.chart, reduced)));
  }, [animationKey, reduced, grow, laidOut]);
  const growStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: grow.get() }],
    transformOrigin: 'bottom',
  }));
  const max = useMemo(
    () => Math.max(1, referenceMinor ?? 0, ...bars.map((b) => b.valueMinor)),
    [bars, referenceMinor],
  );
  const slot = bars.length > 0 ? width / bars.length : 0;
  const barWidth = slot * (1 - BAR_GAP_RATIO);

  const select = useCallback(
    (index: number) => {
      const clamped = Math.max(firstIndex, Math.min(lastIndex, index));
      if (clamped !== selectedIndex) {
        haptics.selection();
        onSelect(clamped);
      }
    },
    [firstIndex, lastIndex, onSelect, selectedIndex],
  );

  // Last index sent to JS during this drag (-1 = none yet).
  const lastSent = useSharedValue(-1);
  const toIndex = (x: number) => {
    'worklet';
    const raw = slot > 0 ? Math.floor(x / slot) : 0;
    return Math.max(firstIndex, Math.min(lastIndex, raw));
  };
  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onActivate: () => {
      'worklet';
      lastSent.set(-1);
    },
    onUpdate: (e) => {
      'worklet';
      const index = toIndex(e.x);
      if (index === lastSent.get()) return;
      lastSent.set(index);
      scheduleOnRN(select, index);
    },
  });
  const tap = useTapGesture({
    onDeactivate: (e) => {
      'worklet';
      scheduleOnRN(select, toIndex(e.x));
    },
  });
  const gesture = useSimultaneousGestures(pan, tap);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    const current = selectedIndex ?? lastIndex;
    if (e.nativeEvent.actionName === 'increment') select(current + 1);
    if (e.nativeEvent.actionName === 'decrement') select(current - 1);
  };
  const y = (value: number) => height - (value / max) * (height - 4);

  return (
    <GestureDetector gesture={gesture}>
      <View
        onLayout={onLayout}
        style={{ height }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAccessibilityAction}
        testID={testID}
      >
        {width > 0 ? (
          <Animated.View style={growStyle}>
            <Svg width={width} height={height}>
              {bars.map((bar, i) => {
                // Future and untracked days have no bar at all: they are not "spent nothing".
                const future = i > lastIndex || i < firstIndex;
                const h = future ? 0 : Math.max(bar.valueMinor > 0 ? 3 : 1, height - y(bar.valueMinor));
                const active = selectedIndex === i;
                return (
                  <Rect
                    key={bar.key}
                    x={i * slot + (slot - barWidth) / 2}
                    y={height - h}
                    width={barWidth}
                    height={h}
                    rx={Math.min(radius.sm, barWidth / 2)}
                    fill={bar.valueMinor > 0 ? theme.colors.primary : theme.colors.border}
                    fillOpacity={selectedIndex === null || active ? 1 : 0.45}
                  />
                );
              })}
              {referenceMinor && referenceMinor > 0 ? (
                <Line
                  x1={0}
                  x2={width}
                  y1={y(referenceMinor)}
                  y2={y(referenceMinor)}
                  stroke={theme.colors.textMuted}
                  strokeDasharray="4 4"
                  strokeWidth={1}
                />
              ) : null}
            </Svg>
          </Animated.View>
        ) : null}
      </View>
    </GestureDetector>
  );
}
