import Check from 'lucide-react-native/icons/check';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { duration } from '@/theme/tokens/motion';
import { radius } from '@/theme/tokens/layout';
import { springConfig, timing } from '@/ui/animations/motion';

/** Success feedback: circle pops in with a bouncy spring, check fades/scales in. */
export function SuccessCheck({ size = 72 }: { size?: number }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const scale = useSharedValue(reduced ? 1 : 0.4);
  const checkOpacity = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    scale.set(withSpring(1, springConfig('bouncy', reduced)));
    checkOpacity.set(
      withSequence(
        withTiming(0, { duration: reduced ? 0 : duration.checkSettle }),
        withTiming(1, timing(duration.fast, reduced)),
      ),
    );
  }, [checkOpacity, reduced, scale]);

  const circleStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const checkStyle = useAnimatedStyle(() => ({
    opacity: checkOpacity.get(),
    transform: [{ scale: 0.6 + 0.4 * checkOpacity.get() }],
  }));

  return (
    <Animated.View
      style={[
        styles.circle,
        { width: size, height: size, backgroundColor: theme.colors.success },
        circleStyle,
      ]}
    >
      <Animated.View style={checkStyle}>
        <Check size={size * 0.5} color={theme.colors.surface} strokeWidth={3} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  circle: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
});
