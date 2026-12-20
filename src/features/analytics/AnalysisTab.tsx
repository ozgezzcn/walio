import ChartPie from 'lucide-react-native/icons/chart-pie';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { MoneyFormat } from '@/domain/calculations/formatMoney';
import { ANALYSIS_PERIODS, type AnalysisPeriod } from '@/domain/calculations/period';
import type { CategoryId } from '@/domain/models/budget';
import { useShell } from '@/features/app-shell/ShellContext';
import { useCategories } from '@/hooks/useCategories';
import { spacing } from '@/theme/tokens/layout';
import { Segmented } from '@/ui/components/Segmented';
import { EmptyState, ErrorState, LoadingState } from '@/ui/feedback/StateView';
import { Text } from '@/ui/typography/Text';

import { AnalysisCard } from './components/AnalysisCard';
import { DistributionCard } from './components/DistributionCard';
import { ForecastCard } from './components/ForecastCard';
import { InsightList } from './components/InsightList';
import { SummaryCard } from './components/SummaryCard';
import { TrendCard } from './components/TrendCard';
import { useAnalysis } from './useAnalysis';

/**
 * Analysis. One period selector drives everything below it: total (hero) with the
 * fair comparison, the interactive spending chart, the real category split, the month-end
 * estimate (running month only) and up to three provable insights. All numbers come from
 * `domain/calculations/period.ts` over SQLite rows; nothing is invented.
 */
export function AnalysisTab({ format, active }: { format: MoneyFormat; active: boolean }) {
  const { t, i18n } = useTranslation();
  const shell = useShell();
  const categories = useCategories();
  const [period, setPeriod] = useState<AnalysisPeriod>('thisMonth');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | null>(null);
  const { data, failed } = useAnalysis(period, active);
  const language = i18n.language === 'en' ? 'en' : 'tr';
  const locale = language === 'en' ? 'en-US' : 'tr-TR';
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const choose = (next: AnalysisPeriod) => {
    setSelectedCategory(null);
    setPeriod(next);
  };

  const body = (() => {
    if (failed && !data) {
      return (
        <AnalysisCard>
          <ErrorState title={t('analysis.failed')} testID="analysis-error" />
        </AnalysisCard>
      );
    }
    if (!data) return <LoadingState label={t('common.loading')} testID="analysis-loading" />;
    if (data.summary.count === 0) {
      return (
        <AnalysisCard>
          <EmptyState
            icon={ChartPie}
            title={t('analysis.emptyTitle')}
            body={t('analysis.emptyBody')}
            actionLabel={period === 'thisMonth' ? t('analysis.emptyAction') : undefined}
            onAction={period === 'thisMonth' ? () => shell.openExpense({ mode: 'create' }) : undefined}
            testID="analysis-empty"
          />
        </AnalysisCard>
      );
    }
    const selected = data.breakdown.some((r) => r.categoryId === selectedCategory) ? selectedCategory : null;
    return (
      <>
        <SummaryCard summary={data.summary} windows={data.windows} format={format} language={language} />
        <TrendCard
          key={period}
          buckets={data.buckets}
          windows={data.windows}
          summary={data.summary}
          format={format}
          locale={locale}
        />
        <DistributionCard
          rows={data.breakdown}
          totalMinor={data.summary.totalMinor}
          categoryById={categoryById}
          selectedId={selected}
          onSelect={setSelectedCategory}
          format={format}
          language={language}
        />
        {data.forecast ? (
          <ForecastCard
            forecast={data.forecast}
            averageMinor={data.summary.averageMinor}
            observedDays={data.summary.observedDays}
            hasPlan={data.plan !== null}
            format={format}
          />
        ) : null}
        <InsightList
          insights={data.insights}
          weekly={data.windows.bucket === 'week'}
          categoryById={categoryById}
          format={format}
          language={language}
        />
      </>
    );
  })();

  return (
    <View style={styles.stack} pointerEvents={active ? 'auto' : 'none'} testID="analysis-tab">
      <Text variant="title" accessibilityRole="header">
        {t('analysis.title')}
      </Text>
      <Segmented
        options={ANALYSIS_PERIODS.map((p) => ({ value: p, label: t(`analysis.periods.${p}`) }))}
        value={period}
        onChange={choose}
        testID="analysis-period"
      />
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
});
