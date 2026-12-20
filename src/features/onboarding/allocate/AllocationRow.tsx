import ArrowRight from 'lucide-react-native/icons/arrow-right';
import Pencil from 'lucide-react-native/icons/pencil';
import { memo } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { categoryIcons } from '@/features/categories/categoryVisuals';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { AmountSlider } from '@/ui/components/AmountSlider';
import { CategoryIcon } from '@/ui/components/CategoryIcon';
import { Text } from '@/ui/typography/Text';

import type { DraftCategory } from '../onboardingDraft';
import { shareOfLimit } from './sharePercent';

const ICON = 36;

type Props = {
  category: DraftCategory;
  limitMinor: number;
  /** Free room for this row's slider: its own amount plus what is unallocated (no auto-rebalance). */
  maxMinor: number;
  stepMinor: number;
  format: MoneyFormat;
  /** Suggested amount while a suggestion is previewed (old → new is shown, nothing applied). */
  proposedMinor: number | undefined;
  highlighted: boolean;
  onChange: (id: string, valueMinor: number) => void;
  onEdit: (id: string) => void;
  onRowLayout: (id: string, y: number) => void;
};

/** One allocation row: identity and P6 share, exact amount (tap, pencil) and slider — one state. */
export const AllocationRow = memo(function AllocationRow({
  category,
  limitMinor,
  maxMinor,
  stepMinor,
  format,
  proposedMinor,
  highlighted,
  onChange,
  onEdit,
  onRowLayout,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en' : 'tr';
  const tone = theme.categoryColors[category.color];
  const amount = formatMoney(category.limitMinor, format);
  const changes = proposedMinor !== undefined && proposedMinor !== category.limitMinor;
  const delta = changes ? proposedMinor - category.limitMinor : 0;
  const id = category.key ?? category.id;
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => onRowLayout(category.id, e.nativeEvent.layout.y)}
      style={[
        styles.row,
        { borderBottomColor: theme.colors.border },
        highlighted ? { backgroundColor: tone.bg, borderRadius: radius.md } : null,
      ]}
      testID={`alloc-row-${id}`}
    >
      <View style={styles.top}>
        <CategoryIcon icon={categoryIcons[category.icon]} colorKey={category.color} size={ICON} />
        <View style={styles.text}>
          <Text variant="label" numberOfLines={2}>
            {category.name}
          </Text>
          <Text variant="caption" color="textSecondary" style={styles.tabular} testID={`alloc-share-${id}`}>
            {shareOfLimit(category.limitMinor, limitMinor, locale)}
          </Text>
        </View>
        <Pressable
          onPress={() => onEdit(category.id)}
          accessibilityRole="button"
          accessibilityLabel={t('onboarding.editAmountA11y', { name: category.name, amount })}
          hitSlop={spacing.xs}
          style={({ pressed }) => [styles.amount, { opacity: pressed ? 0.6 : 1 }]}
          testID={`alloc-${id}`}
        >
          <View style={styles.amountRow}>
            <Text
              variant="label"
              color={changes ? 'textMuted' : 'textPrimary'}
              style={[styles.tabular, changes ? styles.struck : null]}
              numberOfLines={1}
              testID={`alloc-amount-${id}`}
            >
              {amount}
            </Text>
            <Pencil size={iconSize.sm - 4} color={theme.colors.textSecondary} strokeWidth={iconStrokeWidth} />
          </View>
          {changes ? (
            <Animated.View
              entering={reduced ? undefined : FadeIn.duration(duration.fast)}
              style={styles.amountRow}
              testID={`alloc-proposed-${id}`}
            >
              <ArrowRight size={iconSize.sm - 4} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
              <Text variant="label" color="primary" style={styles.tabular} numberOfLines={1}>
                {formatMoney(proposedMinor, format)}
              </Text>
              <Text variant="micro" color={delta > 0 ? 'success' : 'warning'} style={styles.tabular}>
                {`${delta > 0 ? '+' : '−'}${formatMoney(Math.abs(delta), format)}`}
              </Text>
            </Animated.View>
          ) : null}
        </Pressable>
      </View>
      <View style={styles.slider}>
        <AmountSlider
          valueMinor={category.limitMinor}
          maxMinor={maxMinor}
          scaleMinor={limitMinor}
          stepMinor={stepMinor}
          color={tone.fg}
          onChange={(value) => onChange(category.id, value)}
          accessibilityLabel={t('onboarding.sliderA11y', { name: category.name })}
          accessibilityValueText={amount}
          testID={`alloc-slider-${id}`}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginHorizontal: -spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  text: { flex: 1, minWidth: 0 },
  amount: { alignItems: 'flex-end', justifyContent: 'center', minHeight: touchTarget, flexShrink: 0 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  tabular: { fontVariant: ['tabular-nums'] },
  struck: { textDecorationLine: 'line-through' },
  // Half a thumb of inset, so the thumb at 0 or at the limit stays inside the row.
  slider: { paddingHorizontal: spacing.sm + spacing.xs / 2 },
});
