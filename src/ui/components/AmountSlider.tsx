import { useEffect, useState } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, touchTarget } from '@/theme/tokens/layout';
import { haptics } from '@/utils/haptics';

type Props = {
  valueMinor: number;
  /** Upper bound: the category's amount plus what is still unallocated. */
  maxMinor: number;
  /** Total the track represents (the monthly limit), so every slider shares one scale. */
  scaleMinor: number;
  stepMinor: number;
  color: string;
  onChange: (valueMinor: number) => void;
  accessibilityLabel: string;
  accessibilityValueText: string;
  testID?: string;
};

const TRACK_HEIGHT = 6;
const THUMB = 22;

/**
 * Amount slider on one shared scale (the monthly limit): the reachable part of the track ends
 * at `maxMinor`, so dragging can never over-allocate (V4). The thumb follows the finger on the UI
 * thread; JS only hears about whole steps. Screen readers adjust by one step.
 */
export function AmountSlider({
  valueMinor,
  maxMinor,
  scaleMinor,
  stepMinor,
  color,
  onChange,
  accessibilityLabel,
  accessibilityValueText,
  testID,
}: Props) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const lastSent = useSharedValue(valueMinor);
  const scale = Math.max(scaleMinor, 1);
  const step = Math.max(stepMinor, 1);
  const reach = width * Math.min(1, maxMinor / scale);

  useEffect(() => {
    x.set((Math.min(valueMinor, scale) / scale) * width);
    lastSent.set(valueMinor);
  }, [lastSent, scale, valueMinor, width, x]);

  const commit = (next: number) => {
    haptics.selection();
    onChange(next);
  };

  const pan = usePanGesture({
    activeOffsetX: [-4, 4],
    failOffsetY: [-12, 12],
    onUpdate: (e) => {
      'worklet';
      const clamped = Math.max(0, Math.min(reach, e.x));
      x.set(clamped);
      const snapped = Math.min(maxMinor, Math.round(((clamped / Math.max(width, 1)) * scale) / step) * step);
      if (snapped === lastSent.get()) return;
      lastSent.set(snapped);
      scheduleOnRN(commit, snapped);
    },
  });
  const tap = useTapGesture({
    onDeactivate: (e) => {
      'worklet';
      const clamped = Math.max(0, Math.min(reach, e.x));
      const snapped = Math.min(maxMinor, Math.round(((clamped / Math.max(width, 1)) * scale) / step) * step);
      scheduleOnRN(commit, snapped);
    },
  });
  const gesture = useSimultaneousGestures(pan, tap);

  const fillStyle = useAnimatedStyle(() => ({ width: x.get() }));
  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() - THUMB / 2 }] }));

  const onAction = (e: AccessibilityActionEvent) => {
    const delta = e.nativeEvent.actionName === 'increment' ? step : -step;
    commit(Math.max(0, Math.min(maxMinor, valueMinor + delta)));
  };

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={styles.hit}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: accessibilityValueText }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAction}
        testID={testID}
      >
        <View style={[styles.track, { backgroundColor: theme.colors.surfaceMuted }]}>
          <View style={[styles.reach, { width: reach, backgroundColor: theme.colors.border }]} />
          <Animated.View style={[styles.fill, { backgroundColor: color }, fillStyle]} />
        </View>
        <Animated.View
          style={[
            styles.thumb,
            { backgroundColor: theme.colors.surface, borderColor: color },
            theme.elevation.e1,
            thumbStyle,
          ]}
        />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  hit: { height: touchTarget, justifyContent: 'center' },
  track: { height: TRACK_HEIGHT, borderRadius: radius.full, overflow: 'hidden' },
  reach: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.full },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: radius.full,
    borderWidth: 2,
  },
});
