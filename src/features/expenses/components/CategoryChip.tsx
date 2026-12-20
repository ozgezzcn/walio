import { useEffect, useRef } from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { categoryIcons, type CategoryVisual } from '@/features/categories/categoryVisuals';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { duration, selectPopScale } from '@/theme/tokens/motion';
import { springConfig } from '@/ui/animations/motion';
import { PressableScale } from '@/ui/components/PressableScale';
import { Text } from '@/ui/typography/Text';

type Props = {
  visual: CategoryVisual;
  label: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
  onLayout?: (e: LayoutChangeEvent) => void;
};

/** Category selector chip with a bounce on selection (MOTION_GUIDELINES §3). */
export function CategoryChip({ visual, label, selected, onPress, testID, onLayout }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const color = theme.categoryColors[visual.color];
  const Icon = categoryIcons[visual.icon];
  const scale = useSharedValue(1);
  const wasSelected = useRef(selected);

  useEffect(() => {
    if (selected && !wasSelected.current && !reduced) {
      scale.set(
        withSequence(
          withTiming(selectPopScale, { duration: duration.pop }),
          withSpring(1, springConfig('bouncy', reduced)),
        ),
      );
    }
    wasSelected.current = selected;
  }, [reduced, scale, selected]);

  const bounceStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Animated.View style={bounceStyle} onLayout={onLayout}>
      <PressableScale
        testID={testID}
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ selected, checked: selected }}
        aria-checked={selected}
        style={[
          styles.chip,
          {
            backgroundColor: selected ? color.bg : theme.colors.surfaceMuted,
            borderColor: selected ? color.fg : theme.colors.border,
          },
        ]}
      >
        <Icon size={iconSize.sm} color={color.fg} strokeWidth={iconStrokeWidth} />
        <Text variant="label" color={selected ? 'textPrimary' : 'textSecondary'}>
          {label}
        </Text>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1.5,
  },
});
