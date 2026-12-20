import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import type { CategorySummary } from '@/domain/calculations/budget';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { CategoryBudgetRow } from '@/features/categories/components/CategoryBudgetRow';
import type { CategoryId } from '@/domain/models/budget';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { sectionEntrance } from '@/ui/animations/motion';
import { Button } from '@/ui/components/Button';
import { Text } from '@/ui/typography/Text';

import type { CategoryVisual } from '@/features/categories/categoryVisuals';

export type CategoryRowData = { summary: CategorySummary; name: string; visual: CategoryVisual };

type Props = {
  rows: readonly CategoryRowData[];
  format: MoneyFormat;
  delayMs: number;
  onPressCategory?: (id: CategoryId) => void;
  /** Show at most this many rows (rows arrive attention-sorted), with a "see all" action. */
  maxRows?: number;
  onSeeAll?: () => void;
  /** Monthly limit not given to any category (shown as one quiet line when > 0). */
  unallocatedMinor?: number;
  animateEntrance?: boolean;
};

/** Category budgets group with a single "Left" column header instead of a label per row. */
export function CategoriesCard({
  rows,
  format,
  delayMs,
  onPressCategory,
  maxRows,
  onSeeAll,
  unallocatedMinor = 0,
  animateEntrance = true,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t } = useTranslation();
  const shown = maxRows !== undefined ? rows.slice(0, maxRows) : rows;
  const hidden = rows.length - shown.length;
  return (
    <Animated.View
      entering={animateEntrance ? sectionEntrance(2, reduced) : undefined}
      style={[
        styles.card,
        { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        theme.elevation.e1,
      ]}
    >
      <View style={styles.header}>
        <Text variant="headline" accessibilityRole="header">
          {t('categories.title')}
        </Text>
        <Text variant="overline" color="textMuted" aria-hidden>
          {t('categories.remainingColumn').toLocaleUpperCase()}
        </Text>
      </View>
      {shown.map((row, index) => (
        <CategoryBudgetRow
          key={row.summary.categoryId}
          category={row.summary}
          visual={row.visual}
          name={row.name}
          index={index}
          format={format}
          delayMs={delayMs}
          showDivider={index > 0}
          onPress={onPressCategory}
          animateEntrance={animateEntrance}
        />
      ))}
      {unallocatedMinor > 0 ? (
        <View style={[styles.unallocated, { borderTopColor: theme.colors.border }]}>
          <Text variant="caption" color="textSecondary" testID="dashboard-unallocated">
            {t('dashboard.unallocated', { amount: formatMoney(unallocatedMinor, format) })}
          </Text>
        </View>
      ) : null}
      {hidden > 0 && onSeeAll ? (
        <Button
          label={t('categories.seeAll', { count: rows.length })}
          onPress={onSeeAll}
          variant="ghost"
          size="medium"
          testID="categories-see-all"
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  unallocated: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.sm },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.xs,
  },
});
