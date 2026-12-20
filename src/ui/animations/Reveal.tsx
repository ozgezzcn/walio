import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useReducedMotion } from '@/theme/providers/ThemeProvider';
import { duration, easing } from '@/theme/tokens/motion';

type Props = {
  shown: boolean;
  /** Small rise while fading in (px); 0 = opacity only. */
  rise?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
};

/**
 * Keeps its layout from the first frame and only fades in, so a staged illustration never pushes
 * the content below it (no layout jump while the sequence plays).
 */
export function Reveal({ shown, rise = 0, style, children, testID }: Props) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(shown || reduced ? 1 : 0);
  useEffect(() => {
    const target = shown ? 1 : 0;
    progress.set(
      reduced
        ? target
        : withTiming(target, { duration: duration.base, easing: Easing.bezier(...easing.standard) }),
    );
  }, [progress, reduced, shown]);
  const animated = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * rise }],
  }));
  return (
    <Animated.View style={[style, animated]} testID={testID} aria-hidden={!shown}>
      {children}
    </Animated.View>
  );
}
