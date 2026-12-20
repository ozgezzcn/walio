import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { useReducedMotion } from '@/theme/providers/ThemeProvider';
import { duration, easing } from '@/theme/tokens/motion';

import { segmentAt, segmentGap, type DonutModel } from './donutGeometry';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const GAP_DEG = 2;
const FULL_DEG = 360;
/** Extra stroke on the highlighted segment and the dim level of the others. */
const HIGHLIGHT_EXTRA = 4;
const DIM_OPACITY = 0.3;
const TOUCH_SLOP = 10;

type Props = {
  model: DonutModel;
  size: number;
  strokeWidth: number;
  colorOf: (id: string) => string;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  accessibilityLabel: string;
  children: ReactNode;
  testID?: string;
};

/**
 * Allocation donut with true ratios. Each segment is its own arc whose start (rotation) and
 * length (dash offset) animate on the UI thread when amounts change, so redistribution reads as
 * movement rather than a redraw. Tapping a segment highlights it; tapping elsewhere clears.
 */
export function AllocationDonut({
  model,
  size,
  strokeWidth,
  colorOf,
  selectedId,
  onSelect,
  accessibilityLabel,
  children,
  testID,
}: Props) {
  const pick = (x: number, y: number) => {
    const hit = segmentAt(model, { x, y }, { size, strokeWidth, slop: TOUCH_SLOP });
    onSelect(hit === selectedId ? null : hit);
  };
  const tap = useTapGesture({
    onDeactivate: (e) => {
      'worklet';
      scheduleOnRN(pick, e.x, e.y);
    },
  });
  // One segment is the whole circle: no gap, or it would read as a notch at 12 o'clock.
  const single = model.segments.length === 1;
  return (
    <GestureDetector gesture={tap}>
      <View
        style={{ width: size, height: size }}
        accessible
        accessibilityLabel={accessibilityLabel}
        testID={testID}
      >
        {model.segments.map((s) => (
          <Arc
            key={s.id}
            size={size}
            strokeWidth={strokeWidth}
            startDeg={s.startDeg + (single ? 0 : segmentGap(s.sweepDeg, GAP_DEG) / 2)}
            sweepDeg={single ? s.sweepDeg : Math.max(0, s.sweepDeg - segmentGap(s.sweepDeg, GAP_DEG))}
            color={colorOf(s.id)}
            highlighted={selectedId === s.id}
            dimmed={selectedId !== null && selectedId !== s.id}
          />
        ))}
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          {children}
        </View>
      </View>
    </GestureDetector>
  );
}

type ArcProps = {
  size: number;
  strokeWidth: number;
  startDeg: number;
  sweepDeg: number;
  color: string;
  highlighted: boolean;
  dimmed: boolean;
};

function Arc({ size, strokeWidth, startDeg, sweepDeg, color, highlighted, dimmed }: ArcProps) {
  const reduced = useReducedMotion();
  const start = useSharedValue(startDeg);
  const sweep = useSharedValue(reduced ? sweepDeg : 0);
  // Selection: the other segments fade back and the chosen one thickens, both eased.
  const emphasis = useSharedValue(dimmed ? DIM_OPACITY : 1);
  const width = useSharedValue(highlighted ? strokeWidth + HIGHLIGHT_EXTRA : strokeWidth);
  useEffect(() => {
    const target = dimmed ? DIM_OPACITY : 1;
    const targetWidth = highlighted ? strokeWidth + HIGHLIGHT_EXTRA : strokeWidth;
    emphasis.set(reduced ? target : withTiming(target, { duration: duration.fast }));
    width.set(reduced ? targetWidth : withTiming(targetWidth, { duration: duration.fast }));
  }, [dimmed, emphasis, highlighted, reduced, strokeWidth, width]);
  useEffect(() => {
    const timing = { duration: duration.chart, easing: Easing.bezier(...easing.emphasizedOut) };
    start.set(reduced ? startDeg : withTiming(startDeg, timing));
    sweep.set(reduced ? sweepDeg : withTiming(sweepDeg, timing));
  }, [reduced, start, startDeg, sweep, sweepDeg]);

  const r = (size - strokeWidth - HIGHLIGHT_EXTRA) / 2;
  const circumference = 2 * Math.PI * r;
  const center = size / 2;
  const rotate = useAnimatedStyle(() => ({
    opacity: emphasis.get(),
    transform: [{ rotate: `${start.get() - 90}deg` }],
  }));
  const props = useAnimatedProps(() => {
    const length = (sweep.get() / FULL_DEG) * circumference;
    return {
      strokeDashoffset: circumference - length,
      strokeOpacity: length > 0.25 ? 1 : 0,
      strokeWidth: width.get(),
    };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, rotate]} pointerEvents="none">
      <Svg width={size} height={size}>
        <AnimatedCircle
          cx={center}
          cy={center}
          r={r}
          stroke={color}
          strokeDasharray={`${circumference} ${circumference}`}
          fill="none"
          animatedProps={props}
        />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
