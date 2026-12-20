import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated from 'react-native-reanimated';

import type { CategoryShare } from '@/domain/calculations/period';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { formatPermille, type PercentLocale } from '@/domain/calculations/percent';
import type { Category, CategoryId } from '@/domain/models/budget';
import { categoryVisualOrFallback } from '@/features/app-shell/useMonthView';
import { categoryIcons } from '@/features/categories/categoryVisuals';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { fadeIn } from '@/ui/animations/motion';
import { radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { AllocationDonut } from '@/ui/charts/AllocationDonut';
import { donutModel } from '@/ui/charts/donutGeometry';
import { CategoryIcon } from '@/ui/components/CategoryIcon';
import { FitText } from '@/ui/typography/FitText';
import { Text } from '@/ui/typography/Text';

import { AnalysisCard } from './AnalysisCard';
import { useAppViewport } from '@/theme/providers/useAppViewport';

const DONUT_MIN = 132;
const DONUT_MAX = 188;
const DONUT_RATIO = 0.46;
const DONUT_STROKE = 16;
const ICON = 36;

type Props = {
  rows: readonly CategoryShare[];
  totalMinor: number;
  categoryById: ReadonlyMap<CategoryId, Category>;
  selectedId: CategoryId | null;
  onSelect: (id: CategoryId | null) => void;
  format: MoneyFormat;
  language: PercentLocale;
};

/**
 * Real spending by category (not plan shares): the shared allocation donut with true ratios and
 * the same category colours as everywhere else, synced with a list sorted by amount. Selecting a
 * segment or a row shows name, amount, share and number of expenses. Archived categories keep
 * their history here.
 */
export function DistributionCard({
  rows,
  totalMinor,
  categoryById,
  selectedId,
  onSelect,
  format,
  language,
}: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { width } = useAppViewport();
  const size = Math.round(Math.min(DONUT_MAX, Math.max(DONUT_MIN, width * DONUT_RATIO)));
  const model = donutModel(
    rows.map((r) => ({ id: r.categoryId, amountMinor: r.totalMinor })),
    totalMinor,
  );
  const nameOf = (id: CategoryId) => categoryById.get(id)?.name ?? '—';
  const colorOf = (id: string) =>
    theme.categoryColors[categoryVisualOrFallback(categoryById.get(id as CategoryId)).color].fg;
  const selected = selectedId ? rows.find((r) => r.categoryId === selectedId) : undefined;
  const share = (permille: number) => formatPermille(permille, language, true);
  const meta = (r: CategoryShare) =>
    t('analysis.categoryMeta', { count: r.count, share: share(r.sharePermille) });

  return (
    <AnalysisCard title={t('analysis.distribution')} testID="analysis-distribution">
      <View style={styles.donut}>
        <AllocationDonut
          model={model}
          size={size}
          strokeWidth={DONUT_STROKE}
          colorOf={colorOf}
          selectedId={selectedId}
          onSelect={(id) => onSelect(id as CategoryId | null)}
          accessibilityLabel={t('analysis.donutA11y', {
            items: rows
              .map(
                (r) =>
                  `${nameOf(r.categoryId)} ${formatMoney(r.totalMinor, format)}, ${share(r.sharePermille)}`,
              )
              .join('; '),
          })}
          testID="distribution-donut"
        >
          <Animated.View
            // Re-keyed per selection: the new centre values cross-fade in (instant when reduced).
            key={selected?.categoryId ?? 'total'}
            entering={fadeIn(reduced)}
            style={styles.center}
            accessibilityLiveRegion="polite"
            testID={selected ? 'distribution-selected' : undefined}
          >
            <Text variant="micro" color="textSecondary" numberOfLines={1}>
              {selected ? nameOf(selected.categoryId) : t('analysis.distributionTotal')}
            </Text>
            <FitText variant="label" testID="distribution-center">
              {formatMoney(selected ? selected.totalMinor : totalMinor, format)}
            </FitText>
            {selected ? (
              <Text variant="micro" color="textSecondary" numberOfLines={1}>
                {meta(selected)}
              </Text>
            ) : null}
          </Animated.View>
        </AllocationDonut>
      </View>
      <View>
        {rows.map((r) => (
          <Row
            key={r.categoryId}
            row={r}
            category={categoryById.get(r.categoryId)}
            name={nameOf(r.categoryId)}
            meta={meta(r)}
            amount={formatMoney(r.totalMinor, format)}
            selected={selectedId === r.categoryId}
            onPress={() => onSelect(selectedId === r.categoryId ? null : r.categoryId)}
          />
        ))}
      </View>
    </AnalysisCard>
  );
}

const Row = memo(function Row({
  row,
  category,
  name,
  meta,
  amount,
  selected,
  onPress,
}: {
  row: CategoryShare;
  category: Category | undefined;
  name: string;
  meta: string;
  amount: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const visual = categoryVisualOrFallback(category);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${name}, ${amount}, ${meta}`}
      style={[styles.row, selected ? { backgroundColor: theme.colors.primarySoft } : null]}
      testID={`distribution-row-${row.categoryId}`}
    >
      <CategoryIcon icon={categoryIcons[visual.icon]} colorKey={visual.color} size={ICON} />
      <View style={styles.rowText}>
        <Text variant="label" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption" color="textMuted">
          {meta}
        </Text>
      </View>
      {/* The name column keeps its room; a huge amount shrinks to fit instead of squeezing it. */}
      <View style={styles.rowAmount}>
        <FitText variant="amountS" containerStyle={styles.rowAmountText}>
          {amount}
        </FitText>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  donut: { alignItems: 'center', paddingVertical: spacing.xs },
  // Inside the ring: stroke + padding on both sides, so the total never touches the arcs.
  center: { alignSelf: 'stretch', alignItems: 'center', paddingHorizontal: DONUT_STROKE + spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchTarget + spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
  },
  flex: { flex: 1, minWidth: 0 },
  rowText: { flex: 1, minWidth: '40%' },
  rowAmount: { flexShrink: 1, minWidth: 0 },
  rowAmountText: { alignItems: 'flex-end' },
});
