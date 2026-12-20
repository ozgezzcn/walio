import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Forecast } from '@/domain/calculations/analytics';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { FitText } from '@/ui/typography/FitText';
import { Text } from '@/ui/typography/Text';

import { AnalysisCard } from './AnalysisCard';

type Props = {
  forecast: Forecast;
  averageMinor: number | null;
  observedDays: number;
  hasPlan: boolean;
  format: MoneyFormat;
};

/**
 * Month-end estimate for the running month only (R2, R6, R7). Always labelled as an estimate and
 * kept visually below real totals (outlined badge, smaller muted "≈" amount); without enough data it
 * says so instead of guessing.
 */
export function ForecastCard({ forecast, averageMinor, observedDays, hasPlan, format }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (forecast.kind !== 'estimate') {
    return (
      <AnalysisCard title={t('analysis.forecast')} testID="analysis-forecast">
        <Text variant="body" color="textSecondary" testID="forecast-not-enough">
          {t('analysis.notEnough')}
        </Text>
      </AnalysisCard>
    );
  }
  const over = forecast.remainingMinor !== null && forecast.remainingMinor < 0;
  return (
    <AnalysisCard
      title={t('analysis.forecast')}
      right={
        <View style={[styles.badge, { borderColor: theme.colors.border }]}>
          <Text variant="micro" color="textSecondary">
            {t('analysis.forecastBadge')}
          </Text>
        </View>
      }
      testID="analysis-forecast"
    >
      <View style={styles.line}>
        <Text variant="caption" color="textSecondary">
          {t('analysis.forecastSpend')}
        </Text>
        <FitText
          variant="amountM"
          color="textSecondary"
          testID="forecast-spend"
          containerStyle={styles.amount}
        >
          {`≈ ${formatMoney(forecast.spentMinor, format)}`}
        </FitText>
      </View>
      {hasPlan && forecast.remainingMinor !== null ? (
        <Text variant="label" color={over ? 'danger' : 'success'} testID="forecast-result">
          {over
            ? t('analysis.forecastOver', { amount: formatMoney(-forecast.remainingMinor, format) })
            : t('analysis.forecastUnder', { amount: formatMoney(forecast.remainingMinor, format) })}
        </Text>
      ) : null}
      {averageMinor !== null ? (
        <Text variant="caption" color="textMuted">
          {t('analysis.forecastBasis', { amount: formatMoney(averageMinor, format), days: observedDays })}
        </Text>
      ) : null}
    </AnalysisCard>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  line: { gap: spacing.xs },
  amount: { alignItems: 'flex-start' },
});
