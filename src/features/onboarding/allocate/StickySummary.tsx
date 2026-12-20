import { StyleSheet, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { spacing } from '@/theme/tokens/layout';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { Text } from '@/ui/typography/Text';

/** Scroll distance over which the bar fades in once the donut has left the screen. */
const REVEAL_PX = 24;
const SLIDE_PX = 8;

type Props = {
  limitMinor: number;
  allocatedMinor: number;
  format: MoneyFormat;
  scrollY: SharedValue<number>;
  threshold: number;
};

/** Pinned under the header while the rows scroll: unallocated (or over), allocated / limit, bar. */
export function StickySummary({ limitMinor, allocatedMinor, format, scrollY, threshold }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const unallocated = limitMinor - allocatedMinor;
  const over = unallocated < 0;
  const style = useAnimatedStyle(() => {
    const shown =
      threshold > 0
        ? interpolate(scrollY.get(), [threshold - REVEAL_PX, threshold], [0, 1], Extrapolation.CLAMP)
        : 0;
    return { opacity: shown, transform: [{ translateY: (shown - 1) * SLIDE_PX }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.bar,
        { backgroundColor: theme.colors.background, borderBottomColor: theme.colors.border },
        style,
      ]}
      testID="alloc-sticky"
    >
      <View style={styles.row}>
        <Text variant="label" color={over ? 'danger' : 'textPrimary'} style={styles.tabular}>
          {over
            ? `${t('onboarding.over')} ${formatMoney(-unallocated, format)}`
            : t('onboarding.sticky', { amount: formatMoney(unallocated, format) })}
        </Text>
        <Text variant="caption" color="textSecondary" style={[styles.tabular, styles.right]}>
          {`${formatMoney(allocatedMinor, format)} / ${formatMoney(limitMinor, format)}`}
        </Text>
      </View>
      <ProgressBar
        progress={limitMinor > 0 ? Math.min(1, allocatedMinor / limitMinor) : 0}
        color={over ? theme.colors.danger : theme.colors.primary}
        height={3}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.sm,
  },
  right: { textAlign: 'right' },
  tabular: { fontVariant: ['tabular-nums'] },
});
