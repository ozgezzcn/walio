import { useEffect, useState, type ReactNode } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedKeyboard,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { springConfig, timing } from '@/ui/animations/motion';

type Props = {
  testID?: string;
  visible: boolean;
  onRequestClose: () => void;
  closeLabel: string;
  children: ReactNode;
};

const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 900;
/** Backdrop taps count only once the sheet is at least half open (rapid FAB double tap). */
const BACKDROP_ACTIVE_RATIO = 0.5;

/**
 * Custom bottom sheet on Reanimated + Gesture Handler (D-019): spring open, timed close,
 * drag-to-dismiss with velocity, backdrop tied to position, Android back closes it.
 * Stays mounted until the exit animation finishes.
 */
export function BottomSheet({ visible, onRequestClose, closeLabel, children, testID }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const translateY = useSharedValue(screenHeight);
  const dragStart = useSharedValue(0);

  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      translateY.set(withSpring(0, springConfig('sheet', reduced)));
    } else {
      translateY.set(
        withTiming(screenHeight, timing(duration.sheetClose, reduced), (finished) => {
          if (finished) scheduleOnRN(setMounted, false);
        }),
      );
    }
  }, [mounted, reduced, screenHeight, translateY, visible]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onRequestClose();
      return true;
    });
    return () => sub.remove();
  }, [onRequestClose, visible]);

  // Web: Escape closes the sheet, like the Android back button (keyboard and desktop users).
  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onRequestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onRequestClose, visible]);

  // Web only (native is portrait-locked): in a landscape phone or a short browser window the
  // content can be taller than the sheet may be. It then scrolls, and drag-to-close is off so a
  // scroll never closes it (the close button, backdrop and Escape still do).
  const maxHeight = screenHeight - insets.top - spacing.sm;
  const [contentHeight, setContentHeight] = useState(0);
  const chromeHeight = SHEET_TOP_HEIGHT + insets.bottom + spacing.lg;
  const scrollable = Platform.OS === 'web' && contentHeight + chromeHeight > maxHeight;

  const pan = usePanGesture({
    enabled: !scrollable,
    activeOffsetY: 8,
    failOffsetX: [-12, 12],
    onActivate: () => {
      'worklet';
      // Continue from wherever the sheet is (mid-spring grabs must not jump).
      dragStart.set(translateY.get());
    },
    onUpdate: (e) => {
      'worklet';
      translateY.set(Math.max(0, dragStart.get() + e.translationY));
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY) {
        scheduleOnRN(onRequestClose);
      } else {
        translateY.set(withSpring(0, { ...springConfig('snappy', reduced), velocity: e.velocityY }));
      }
    },
  });

  // Text fields inside a sheet: lift the sheet above the software keyboard (UI thread).
  const keyboard = useAnimatedKeyboard();
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() - Math.max(0, keyboard.height.get() - insets.bottom) }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateY.get(), [0, screenHeight * 0.6], [1, 0], 'clamp'),
  }));

  if (!mounted) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.overlay }, backdropStyle]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (translateY.get() < screenHeight * BACKDROP_ACTIVE_RATIO) onRequestClose();
          }}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
        />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.elevatedSurface,
              paddingBottom: insets.bottom + spacing.lg,
              maxHeight,
              borderColor: theme.colors.border,
            },
            theme.elevation.e2,
            sheetStyle,
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.colors.borderStrong }]} />
          {Platform.OS === 'web' ? (
            <ScrollView
              scrollEnabled={scrollable}
              showsVerticalScrollIndicator={scrollable}
              style={styles.webScroll}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={(_, height) => setContentHeight(height)}
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const HANDLE_HEIGHT = 5;
/** Top padding, handle and its margin: the sheet's height above its content. */
const SHEET_TOP_HEIGHT = spacing.sm + HANDLE_HEIGHT + spacing.md;

const styles = StyleSheet.create({
  webScroll: { flexGrow: 0, flexShrink: 1 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: HANDLE_HEIGHT,
    borderRadius: radius.full,
    marginBottom: spacing.md,
    opacity: 0.5,
  },
});
