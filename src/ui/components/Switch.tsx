import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { springConfig } from '@/ui/animations/motion';
import { Text } from '@/ui/typography/Text';
import { haptics } from '@/utils/haptics';

type Props = {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  testID?: string;
};

const TRACK_WIDTH = 48;
const TRACK_HEIGHT = 28;
const THUMB = 22;
const TRAVEL = TRACK_WIDTH - THUMB - (TRACK_HEIGHT - THUMB);

/** Full-row switch: the whole row is the touch target, state is role + checked, not color alone. */
export function Switch({ label, description, value, onValueChange, disabled = false, testID }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const progress = useSharedValue(value ? 1 : 0);
  const off = theme.colors.borderStrong;
  const on = theme.colors.primary;

  useEffect(() => {
    progress.set(withSpring(value ? 1 : 0, springConfig('snappy', reduced)));
  }, [progress, reduced, value]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1], [off, on]),
  }));
  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: progress.get() * TRAVEL }] }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onValueChange(!value);
      }}
      style={[styles.row, disabled ? styles.disabled : null]}
    >
      <View style={styles.text}>
        <Text variant="body">{label}</Text>
        {description ? (
          <Text variant="caption" color="textMuted">
            {description}
          </Text>
        ) : null}
      </View>
      <Animated.View style={[styles.track, trackStyle]}>
        <Animated.View style={[styles.thumb, { backgroundColor: theme.colors.surface }, thumbStyle]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, minWidth: 0 },
  disabled: { opacity: 0.5 },
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: radius.full,
    padding: (TRACK_HEIGHT - THUMB) / 2,
  },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.full },
});
