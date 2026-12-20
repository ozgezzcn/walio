import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { parseLocalDate } from '@/domain/calculations/calendar';
import {
  chartRange,
  type Bucket,
  type PeriodSummary,
  type PeriodWindows,
} from '@/domain/calculations/period';
import type { LocalDate } from '@/domain/models/budget';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { formatRange } from '@/features/expenses/components/formatRange';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { spacing } from '@/theme/tokens/layout';
import { DailyBars } from '@/ui/charts/DailyBars';
import { Text } from '@/ui/typography/Text';

import { AnalysisCard } from './AnalysisCard';

const CHART_HEIGHT = 150;

type Props = {
  buckets: readonly Bucket[];
  windows: PeriodWindows;
  summary: PeriodSummary;
  format: MoneyFormat;
  locale: string;
};

/**
 * The main chart: daily bars (one month) or weekly bars (three months), y from 0. Days after today
 * and before tracking (R6) have no bar — they are not "spent nothing". Tap or drag selects a bar;
 * the exact date and amount print above the chart, so nothing has to fit inside it. The dashed
 * line is the daily average of the observed days (day view only).
 */
export function TrendCard({ buckets: allBuckets, windows, summary, format, locale }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [selected, setSelected] = useState<number | null>(null);
  // Default view: the tracked days (≥ 7 slots), not the empty rest of the running month.
  const range = chartRange(allBuckets);
  const buckets = range ? allBuckets.slice(range.start, range.end + 1) : allBuckets;
  const firstIndex = Math.max(
    0,
    buckets.findIndex((b) => b.state === 'observed'),
  );
  let lastIndex = -1;
  buckets.forEach((b, i) => {
    if (b.state === 'observed') lastIndex = i;
  });
  const pick = selected !== null && selected <= lastIndex ? buckets[selected] : undefined;
  const labelOf = (b: Bucket) => formatRange({ from: b.from, to: b.to }, locale);
  const weekly = windows.bucket === 'week';
  const shortDay = (date: LocalDate) => {
    const d = parseLocalDate(date);
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(
      new Date(d.year, d.month - 1, d.day),
    );
  };
  const first = buckets[0];
  const last = buckets[buckets.length - 1];

  return (
    <AnalysisCard
      title={t('analysis.trend')}
      right={
        <Text variant="caption" color="textMuted">
          {weekly ? t('analysis.trendWeekly') : t('analysis.trendDaily')}
        </Text>
      }
      testID="analysis-trend"
    >
      <View style={styles.readout} accessibilityLiveRegion="polite">
        {pick ? (
          <>
            <Text variant="caption" color="textSecondary" testID="trend-selected-date">
              {labelOf(pick)}
            </Text>
            <Text variant="amountM" testID="trend-selected-amount">
              {formatMoney(pick.totalMinor, format)}
            </Text>
          </>
        ) : (
          <Text variant="label" color="textMuted" testID="trend-hint">
            {t('analysis.selectHint')}
          </Text>
        )}
      </View>
      <DailyBars
        bars={buckets.map((b) => ({ key: b.from, valueMinor: b.totalMinor }))}
        height={CHART_HEIGHT}
        firstIndex={firstIndex}
        lastIndex={lastIndex}
        referenceMinor={!weekly && summary.averageMinor ? summary.averageMinor : undefined}
        selectedIndex={pick ? selected : null}
        onSelect={setSelected}
        accessibilityLabel={t('analysis.chartA11y', {
          range: windows.observed ? formatRange(windows.observed, locale) : '',
          amount: formatMoney(summary.totalMinor, format),
        })}
        accessibilityHint={t('analysis.chartHint')}
        animationKey={`${windows.period}|${first?.from ?? ''}`}
        testID="trend-bars"
      />
      <View style={styles.axis}>
        <Text variant="caption" color="textMuted">
          {first ? shortDay(first.from) : ''}
        </Text>
        {!weekly && summary.averageMinor ? (
          <View style={styles.legend}>
            <View style={[styles.dash, { borderColor: theme.colors.textMuted }]} />
            <Text variant="caption" color="textMuted">
              {t('analysis.average', { amount: formatMoney(summary.averageMinor, format) })}
            </Text>
          </View>
        ) : null}
        <Text variant="caption" color="textMuted">
          {last ? shortDay(last.to) : ''}
        </Text>
      </View>
    </AnalysisCard>
  );
}

const styles = StyleSheet.create({
  readout: { minHeight: spacing['3xl'], justifyContent: 'center' },
  axis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dash: { width: spacing.lg, borderTopWidth: 1, borderStyle: 'dashed' },
});
