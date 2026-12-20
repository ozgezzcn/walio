import { StyleSheet, View } from 'react-native';

import type { MonthSummary } from '@/domain/calculations/budget';
import type { MoneyFormat } from '@/domain/calculations/formatMoney';
import { spacing } from '@/theme/tokens/layout';

import { BudgetHero } from '@/features/dashboard/components/BudgetHero';
import { CategoriesCard } from '@/features/dashboard/components/CategoriesCard';
import { useTranslation } from 'react-i18next';

import { previewCategoryVisuals } from '../mockData';
import { DevTools } from '../components/DevTools';

type Props = {
  summary: MonthSummary;
  dailyAvailableMinor: number;
  daysLeft: number;
  format: MoneyFormat;
  delayMs: number;
};

export function SummaryTab({ summary, dailyAvailableMinor, daysLeft, format, delayMs }: Props) {
  const { t } = useTranslation();
  const rows = summary.categories.flatMap((c) => {
    const visual = previewCategoryVisuals[c.categoryId];
    return visual ? [{ summary: c, visual, name: t(`categories.names.${visual.nameKey ?? 'other'}`) }] : [];
  });
  return (
    <View style={styles.stack}>
      <BudgetHero
        summary={summary}
        dailyAvailableMinor={dailyAvailableMinor}
        daysLeft={daysLeft}
        format={format}
        delayMs={delayMs}
      />
      <CategoriesCard rows={rows} format={format} delayMs={delayMs} />
      <DevTools />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
