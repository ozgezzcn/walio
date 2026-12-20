import type { LucideIcon } from 'lucide-react-native';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import Gauge from 'lucide-react-native/icons/gauge';
import TrendingDown from 'lucide-react-native/icons/trending-down';
import TrendingUp from 'lucide-react-native/icons/trending-up';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Insight } from '@/domain/calculations/period';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { formatPermille, type PercentLocale } from '@/domain/calculations/percent';
import type { Category, CategoryId } from '@/domain/models/budget';
import { formatRange } from '@/features/expenses/components/formatRange';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { Text } from '@/ui/typography/Text';

import { AnalysisCard } from './AnalysisCard';

type Props = {
  insights: readonly Insight[];
  weekly: boolean;
  categoryById: ReadonlyMap<CategoryId, Category>;
  format: MoneyFormat;
  language: PercentLocale;
};

/** At most three deterministic statements (period.ts `periodInsights`), each a plain sentence. */
export function InsightList({ insights, weekly, categoryById, format, language }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (insights.length === 0) return null;
  const locale = language === 'en' ? 'en-US' : 'tr-TR';
  const nameOf = (id: CategoryId) => categoryById.get(id)?.name ?? '—';

  const view = (i: Insight): { icon: LucideIcon; text: string; tone: 'danger' | 'warning' | 'primary' } => {
    switch (i.kind) {
      case 'limit':
        return {
          icon: Gauge,
          tone: i.over ? 'danger' : 'warning',
          text: t(i.over ? 'analysis.insightOver' : 'analysis.insightLimit', {
            name: nameOf(i.categoryId),
            percent: formatPermille(i.usedPermille, language, true),
          }),
        };
      case 'categoryChange':
        return {
          icon: i.changePercent > 0 ? TrendingUp : TrendingDown,
          tone: 'primary',
          text: t(i.changePercent > 0 ? 'analysis.insightUp' : 'analysis.insightDown', {
            name: nameOf(i.categoryId),
            percent: formatPermille(Math.abs(i.changePercent) * 10, language, true),
          }),
        };
      case 'peak':
        return {
          icon: CalendarDays,
          tone: 'primary',
          text: t(weekly ? 'analysis.insightPeakWeek' : 'analysis.insightPeakDay', {
            date: formatRange({ from: i.from, to: i.to }, locale),
            amount: formatMoney(i.totalMinor, format),
          }),
        };
      default: {
        const never: never = i;
        return never;
      }
    }
  };

  return (
    <AnalysisCard title={t('analysis.insights')} testID="analysis-insights">
      {insights.map((insight) => {
        const v = view(insight);
        const soft =
          v.tone === 'danger' ? 'dangerSoft' : v.tone === 'warning' ? 'warningSoft' : 'primarySoft';
        return (
          <View key={insight.kind} style={styles.row} testID={`insight-${insight.kind}`}>
            <View style={[styles.icon, { backgroundColor: theme.colors[soft] }]}>
              <v.icon size={iconSize.md} color={theme.colors[v.tone]} strokeWidth={iconStrokeWidth} />
            </View>
            <Text variant="body" style={styles.flex}>
              {v.text}
            </Text>
          </View>
        );
      })}
    </AnalysisCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  icon: {
    width: touchTarget - spacing.sm,
    height: touchTarget - spacing.sm,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1, minWidth: 0 },
});
