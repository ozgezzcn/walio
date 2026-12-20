import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import type { Expense } from '@/domain/models/budget';
import { categoryIcons } from '@/features/categories/categoryVisuals';
import { useStackedRows, useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { CategoryIcon } from '@/ui/components/CategoryIcon';
import { Text } from '@/ui/typography/Text';

import { previewCategoryVisuals } from '../mockData';

type Props = { expenses: readonly Expense[]; format: MoneyFormat };

/**
 * Demo expense list for this month, newest first. The preview holds at most a few dozen rows,
 * so a plain map is fine here; the real History screen (Phase 7) uses a SectionList.
 */
export function HistoryTab({ expenses, format }: Props) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const stacked = useStackedRows();
  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'tr-TR', { day: 'numeric', month: 'short' }),
    [i18n.language],
  );
  const sorted = useMemo(
    () => [...expenses].sort((a, b) => (a.spentOn < b.spentOn ? 1 : a.spentOn > b.spentOn ? -1 : 0)),
    [expenses],
  );

  return (
    <View style={styles.stack}>
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header">
          {t('history.title')}
        </Text>
        <Text variant="caption" color="textMuted">
          {t('history.count', { count: sorted.length })}
        </Text>
      </View>
      <View
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
      >
        {sorted.length === 0 ? (
          <Text variant="body" color="textSecondary">
            {t('history.empty')}
          </Text>
        ) : (
          sorted.map((expense, index) => {
            const visual = previewCategoryVisuals[expense.categoryId];
            if (!visual) return null;
            const [y, m, d] = expense.spentOn.split('-').map(Number);
            const amount = <Text variant="amountM">{formatMoney(-expense.amountMinor, format)}</Text>;
            return (
              <View
                key={expense.id}
                style={[
                  styles.row,
                  index > 0
                    ? { borderTopColor: theme.colors.border, borderTopWidth: StyleSheet.hairlineWidth }
                    : null,
                ]}
                testID={`history-row-${expense.id}`}
              >
                <CategoryIcon icon={categoryIcons[visual.icon]} colorKey={visual.color} />
                <View style={styles.body}>
                  <Text variant="headline" numberOfLines={2}>
                    {t(`categories.names.${visual.nameKey}`)}
                  </Text>
                  <Text variant="caption" color="textMuted">
                    {dateFormat.format(new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1))}
                  </Text>
                  {stacked ? amount : null}
                </View>
                {stacked ? null : amount}
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  body: { flex: 1, minWidth: 0 },
});
