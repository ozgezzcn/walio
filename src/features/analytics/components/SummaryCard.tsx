import Minus from 'lucide-react-native/icons/minus';
import TrendingDown from 'lucide-react-native/icons/trending-down';
import TrendingUp from 'lucide-react-native/icons/trending-up';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { PeriodSummary, PeriodWindows } from '@/domain/calculations/period';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { formatPermille, type PercentLocale } from '@/domain/calculations/percent';
import { formatRange } from '@/features/expenses/components/formatRange';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing } from '@/theme/tokens/layout';
import { AnimatedAmount } from '@/ui/typography/AnimatedAmount';
import { FitText } from '@/ui/typography/FitText';
import { Text } from '@/ui/typography/Text';

import { AnalysisCard } from './AnalysisCard';

type Props = {
  summary: PeriodSummary;
  windows: PeriodWindows;
  format: MoneyFormat;
  language: PercentLocale;
};

/**
 * Period hero: the total spent (the one number that matters most), then daily average and count,
 * then the change against the same days of the previous period — or why there is none.
 */
export function SummaryCard({ summary, windows, format, language }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const locale = language === 'en' ? 'en-US' : 'tr-TR';
  const observed = windows.observed ? formatRange(windows.observed, locale) : null;

  const change = (() => {
    if (windows.previous === null) return { text: t('analysis.noComparisonUntracked'), dir: 0 };
    if (summary.changePercent === null) return { text: t('analysis.noComparisonZero'), dir: 0 };
    const percent = formatPermille(Math.abs(summary.changePercent) * 10, language);
    if (summary.changePercent > 0) return { text: t('analysis.changeMore', { percent }), dir: 1 };
    if (summary.changePercent < 0) return { text: t('analysis.changeLess', { percent }), dir: -1 };
    return {
      text:
        summary.totalMinor === summary.previousTotalMinor
          ? t('analysis.changeSame')
          : t('analysis.changeNear'),
      dir: 0,
    };
  })();
  // No comparable window: a quiet note, not a status chip (nothing went up or down).
  const comparable = windows.previous !== null && summary.changePercent !== null;
  const Icon = change.dir > 0 ? TrendingUp : change.dir < 0 ? TrendingDown : Minus;
  const tone = change.dir > 0 ? 'warning' : change.dir < 0 ? 'success' : 'textSecondary';

  return (
    <AnalysisCard testID="analysis-summary">
      <View style={styles.top}>
        <Text variant="label" color="textSecondary">
          {t('analysis.total')}
        </Text>
        {observed ? (
          <Text variant="caption" color="textMuted" testID="analysis-range">
            {observed}
          </Text>
        ) : null}
      </View>
      <AnimatedAmount
        amountMinor={summary.totalMinor}
        format={format}
        variant="amountXL"
        fractionVariant="title"
        fit
        testID="analysis-total"
      />
      <View style={styles.stats}>
        <Stat
          label={t('analysis.avgDaily')}
          value={summary.averageMinor === null ? '—' : formatMoney(summary.averageMinor, format)}
          testID="analysis-average"
        />
        <Stat label={t('analysis.count')} value={String(summary.count)} testID="analysis-count" />
      </View>
      {comparable ? (
        <View
          style={[
            styles.change,
            { backgroundColor: change.dir > 0 ? theme.colors.warningSoft : theme.colors.surfaceMuted },
          ]}
          accessible
          accessibilityLabel={change.text}
          testID="analysis-change"
        >
          <Icon size={iconSize.md} color={theme.colors[tone]} strokeWidth={iconStrokeWidth} />
          <View style={styles.flex}>
            <Text variant="label" color={tone}>
              {change.text}
            </Text>
            {windows.previous && summary.previousTotalMinor !== null ? (
              <Text variant="caption" color="textSecondary" testID="analysis-previous">
                {t('analysis.compareWith', {
                  range: formatRange(windows.previous, locale),
                  amount: formatMoney(summary.previousTotalMinor, format),
                })}
              </Text>
            ) : null}
          </View>
        </View>
      ) : (
        <Text variant="caption" color="textMuted" accessibilityLabel={change.text} testID="analysis-change">
          {change.text}
        </Text>
      )}
    </AnalysisCard>
  );
}

function Stat({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`} testID={testID}>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
      {/* Amounts never wrap mid-number: they shrink to fit (huge totals, narrow phones, large text). */}
      <FitText variant="amountS" containerStyle={styles.statValue}>
        {value}
      </FitText>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
  stats: { flexDirection: 'row', gap: spacing.lg },
  stat: { flex: 1, minWidth: 0, gap: spacing.xs },
  statValue: { alignItems: 'flex-start' },
  change: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  flex: { flex: 1, minWidth: 0 },
});
