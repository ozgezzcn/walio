import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { useReducedMotion } from '@/theme/providers/ThemeProvider';
import { pressOpacityDrop, pressScale } from '@/theme/tokens/motion';
import { springConfig } from '@/ui/animations/motion';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  /** Visual style of the animated surface (background, radius, padding). */
  style?: StyleProp<ViewStyle>;
  /** Layout style of the outer touch target (flex, margins) — e.g. flex: 1 inside a row. */
  containerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
  scaleTo?: number;
};

/** Pressable with spring press feedback (scale + opacity). Never blocks input. */
export function PressableScale({
  style,
  containerStyle,
  children,
  scaleTo = pressScale,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const reduced = useReducedMotion();
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduced ? 1 : 1 - (1 - scaleTo) * pressed.get() }],
    opacity: 1 - pressOpacityDrop * pressed.get(),
  }));

  return (
    <Pressable
      {...rest}
      style={containerStyle}
      onPressIn={(e) => {
        pressed.set(withSpring(1, springConfig('press', reduced)));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.set(withSpring(0, springConfig('press', reduced)));
        onPressOut?.(e);
      }}
    >
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}
