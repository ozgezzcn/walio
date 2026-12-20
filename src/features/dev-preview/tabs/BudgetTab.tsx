import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { MonthSummary } from '@/domain/calculations/budget';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { formatPermille, usedPermille } from '@/domain/calculations/percent';
import { categoryIcons } from '@/features/categories/categoryVisuals';
import { useStackedRows, useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { CategoryIcon } from '@/ui/components/CategoryIcon';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { Text } from '@/ui/typography/Text';

import { previewCategoryVisuals } from '../mockData';

type Props = { summary: MonthSummary; format: MoneyFormat };

/** Read-only allocation of the demo plan; editing arrives with Budget Management (Phase 5). */
export function BudgetTab({ summary, format }: Props) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en' : 'tr';
  const stacked = useStackedRows();
  const allocatedMinor = summary.limitMinor - summary.unallocatedMinor;
  const card = [styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }];

  return (
    <View style={styles.stack}>
      <Text variant="title" accessibilityRole="header">
        {t('budget.title')}
      </Text>
      <View style={card}>
        <Line label={t('budget.limit')} value={formatMoney(summary.limitMinor, format)} strong />
        <Line label={t('budget.allocated')} value={formatMoney(allocatedMinor, format)} />
        <Line label={t('budget.unallocated')} value={formatMoney(summary.unallocatedMinor, format)} />
      </View>
      <View style={card}>
        {summary.categories.map((c) => {
          const visual = previewCategoryVisuals[c.categoryId];
          if (!visual) return null;
          const share = usedPermille(summary.limitMinor, c.limitMinor);
          return (
            <View key={c.categoryId} style={styles.row} testID={`budget-row-${c.categoryId}`}>
              <CategoryIcon icon={categoryIcons[visual.icon]} colorKey={visual.color} />
              <View style={styles.rowBody}>
                <View style={stacked ? styles.rowTopStacked : styles.rowTop}>
                  <Text variant="headline" numberOfLines={2} style={styles.flex}>
                    {t(`categories.names.${visual.nameKey}`)}
                  </Text>
                  <Text variant="amountM">{formatMoney(c.limitMinor, format)}</Text>
                </View>
                <ProgressBar
                  progress={share / 1000}
                  color={theme.categoryColors[visual.color].fg}
                  height={4}
                />
                <Text variant="caption" color="textMuted">
                  {t('budget.share', { percent: formatPermille(share, locale) })}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.line}>
      <Text variant="body" color="textSecondary" style={styles.flex}>
        {label}
      </Text>
      <Text variant={strong ? 'amountM' : 'amountS'}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
  },
  note: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    alignItems: 'flex-start',
  },
  noteText: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  rowBody: { flex: 1, minWidth: 0, gap: spacing.xs },
  rowTop: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  rowTopStacked: { gap: spacing.xs },
});
