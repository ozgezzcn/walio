import Check from 'lucide-react-native/icons/check';
import { memo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { IconComponent } from '@/ui/components/IconButton';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import type { CategoryColorKey } from '@/theme/tokens/colors';
import { iconSize, iconStrokeWidth, radius, spacing } from '@/theme/tokens/layout';
import { duration, spring } from '@/theme/tokens/motion';
import { PressableScale } from '@/ui/components/PressableScale';
import { Text } from '@/ui/typography/Text';

export const DISC = 56;
const CHECK = 20;
const BORDER = 1.5;

type Props = {
  id: string;
  name: string;
  icon: IconComponent;
  color: CategoryColorKey;
  selected: boolean;
  width: number;
  onToggle: (id: string) => void;
  /** Custom categories only: long press (or the a11y action) opens the editor. */
  onEdit?: (id: string) => void;
  testID: string;
};

/**
 * One category: disc + name, one touch target. Selection cross-fades the disc to the category's
 * soft colour with a thin border in its colour, and a check springs in at the top right.
 */
export const CategoryTile = memo(function CategoryTile({
  id,
  name,
  icon: Icon,
  color,
  selected,
  width,
  onToggle,
  onEdit,
  testID,
}: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const tone = theme.categoryColors[color];
  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    const target = selected ? 1 : 0;
    on.set(reduced ? target : withTiming(target, { duration: duration.fast }));
  }, [on, reduced, selected]);
  const check = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    const target = selected ? 1 : 0;
    check.set(
      reduced
        ? target
        : selected
          ? withSpring(1, spring.bouncy)
          : withTiming(0, { duration: duration.micro }),
    );
  }, [check, reduced, selected]);

  const discStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.get(), [0, 1], [theme.colors.surface, tone.bg]),
    borderColor: interpolateColor(on.get(), [0, 1], [theme.colors.border, tone.fg]),
  }));
  const checkStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, check.get()),
    transform: [{ scale: check.get() }],
  }));

  return (
    <PressableScale
      onPress={() => onToggle(id)}
      onLongPress={onEdit ? () => onEdit(id) : undefined}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityActions={onEdit ? [{ name: 'longpress', label: t('common.edit') }] : undefined}
      onAccessibilityAction={onEdit ? () => onEdit(id) : undefined}
      accessibilityLabel={name}
      testID={testID}
      containerStyle={{ width }}
      style={styles.tile}
    >
      <View>
        <Animated.View style={[styles.disc, discStyle]}>
          <Icon
            size={iconSize.lg}
            color={selected ? tone.fg : theme.colors.textSecondary}
            strokeWidth={iconStrokeWidth}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.check,
            { backgroundColor: tone.fg, borderColor: theme.colors.background },
            checkStyle,
          ]}
          aria-hidden
        >
          <Check size={CHECK - 8} color={theme.colors.background} strokeWidth={3} />
        </Animated.View>
      </View>
      <Text
        variant="caption"
        color={selected ? 'textPrimary' : 'textSecondary'}
        numberOfLines={2}
        style={styles.name}
      >
        {name}
      </Text>
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  tile: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: radius.full,
    borderWidth: BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: CHECK,
    height: CHECK,
    borderRadius: radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { textAlign: 'center' },
});
