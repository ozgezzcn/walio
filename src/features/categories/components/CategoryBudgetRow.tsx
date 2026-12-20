import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import type { CategorySummary } from '@/domain/calculations/budget';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { usedPermille } from '@/domain/calculations/percent';
import { useReducedMotion, useStackedRows, useTheme } from '@/theme/providers/ThemeProvider';
import { spacing } from '@/theme/tokens/layout';
import { stagger } from '@/theme/tokens/motion';
import { listEntrance } from '@/ui/animations/motion';
import { CategoryIcon } from '@/ui/components/CategoryIcon';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { StatusBadge } from '@/ui/components/StatusBadge';
import { AnimatedAmount } from '@/ui/typography/AnimatedAmount';
import { Text } from '@/ui/typography/Text';

import { categoryIcons, type CategoryVisual } from '../categoryVisuals';

type Props = {
  category: CategorySummary;
  visual: CategoryVisual;
  name: string;
  index: number;
  format: MoneyFormat;
  delayMs: number;
  showDivider: boolean;
  /** Opens the category detail; the whole row becomes one button. */
  onPress?: (id: CategorySummary['categoryId']) => void;
  /** List entrance (false on revisits: values update in place, nothing replays). */
  animateEntrance?: boolean;
};

/**
 * One category budget: icon · name · remaining (right) / thin progress / spent of limit + state.
 * The name may wrap to two lines; the remaining amount never shrinks or truncates.
 */
export const CategoryBudgetRow = memo(function CategoryBudgetRow({
  category,
  visual,
  name,
  index,
  format,
  delayMs,
  showDivider,
  onPress,
  animateEntrance = true,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t } = useTranslation();
  const stacked = useStackedRows();
  const over = category.status === 'over' || category.status === 'unbudgeted';
  const warning = category.status === 'warning';
  const permille =
    category.limitMinor > 0
      ? usedPermille(category.limitMinor, category.spentMinor)
      : category.spentMinor > 0
        ? 1000
        : 0;
  const barColor = over
    ? theme.colors.danger
    : warning
      ? theme.colors.warning
      : theme.categoryColors[visual.color].fg;
  const statusText = t(`categories.status.${category.status}`);
  // D: a category without a budget never reads "₺0,00 / ₺0,00".
  const noBudget = category.limitMinor <= 0;
  const idle = noBudget && category.spentMinor <= 0;

  return (
    <Animated.View
      entering={animateEntrance ? listEntrance(index, reduced) : undefined}
      style={[
        styles.row,
        showDivider
          ? { borderTopColor: theme.colors.border, borderTopWidth: StyleSheet.hairlineWidth }
          : null,
      ]}
      accessible
      accessibilityRole={onPress ? 'button' : 'progressbar'}
      // Screen readers activate the row itself (the touch layer below is hidden from them).
      accessibilityActions={onPress ? [{ name: 'activate' }] : undefined}
      onAccessibilityAction={onPress ? () => onPress(category.categoryId) : undefined}
      accessibilityLabel={
        idle
          ? `${name}: ${t('categories.notAllocated')}`
          : t('categories.progressA11y', {
              name,
              spent: formatMoney(category.spentMinor, format),
              limit: formatMoney(category.limitMinor, format),
              remaining: formatMoney(category.remainingMinor, format),
              status: statusText,
            })
      }
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.min(100, Math.floor(permille / 10)),
        text: statusText,
      }}
    >
      <CategoryIcon icon={categoryIcons[visual.icon]} colorKey={visual.color} />
      <View style={styles.body}>
        <View style={stacked ? styles.topStacked : styles.top}>
          {/* The state badge sits under the name, at the top of the row: on small phones the row's
              lower part can start behind the add button, a critical state must stay readable. */}
          <View style={styles.nameColumn}>
            <Text variant="label" numberOfLines={2}>
              {name}
            </Text>
            {over || warning ? (
              <StatusBadge
                status={over ? 'over' : 'warning'}
                label={statusText}
                testID={`category-status-${category.categoryId}`}
              />
            ) : null}
          </View>
          {idle ? (
            <Text
              variant="label"
              color="textMuted"
              style={styles.amount}
              testID={`category-remaining-${category.categoryId}`}
            >
              {t('categories.notAllocated')}
            </Text>
          ) : (
            <AnimatedAmount
              testID={`category-remaining-${category.categoryId}`}
              amountMinor={category.remainingMinor}
              format={format}
              variant="amountM"
              color={over ? 'danger' : 'textPrimary'}
              align={stacked ? 'left' : 'right'}
              delayMs={delayMs}
              style={styles.amount}
            />
          )}
        </View>
        {idle ? null : (
          <ProgressBar
            progress={permille / 1000}
            color={barColor}
            delayMs={delayMs + Math.min(index, stagger.maxItems) * stagger.step}
          />
        )}
        {idle ? null : (
          <Text variant="caption" color="textMuted">
            {noBudget
              ? t('categories.spentNoBudget', { spent: formatMoney(category.spentMinor, format) })
              : t('categories.ofLimit', {
                  spent: formatMoney(category.spentMinor, format),
                  limit: formatMoney(category.limitMinor, format),
                })}
          </Text>
        )}
      </View>
      {/* Last child: the transparent press layer must sit above the row content to receive taps. */}
      {onPress ? (
        <Pressable
          testID={`category-row-${category.categoryId}`}
          onPress={() => onPress(category.categoryId)}
          style={StyleSheet.absoluteFill}
          aria-hidden
        />
      ) : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
    paddingVertical: spacing.sm + spacing.xs,
  },
  body: { flex: 1, minWidth: 0, gap: spacing.sm },
  // Wraps: when name + amount don't fit (huge amounts, narrow phones) the amount moves to its
  // own line instead of splitting a word of the name.
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.md },
  topStacked: { gap: spacing.xs },
  nameColumn: { flexShrink: 1, alignItems: 'flex-start', gap: spacing.xs },
  amount: { flexShrink: 0, marginLeft: 'auto' },
});
