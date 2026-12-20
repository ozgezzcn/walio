import ChartPie from 'lucide-react-native/icons/chart-pie';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { Text } from '@/ui/typography/Text';

const EMPTY_ICON_SIZE = 32;

/** Placeholder that says plainly the feature is not built yet (no fake charts). */
export function AnalysisTab() {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <View style={styles.stack}>
      <Text variant="title" accessibilityRole="header">
        {t('analysis.title')}
      </Text>
      <View
        style={[styles.empty, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
        testID="analysis-soon"
      >
        <View style={[styles.iconWrap, { backgroundColor: theme.colors.primarySoft }]}>
          <ChartPie size={EMPTY_ICON_SIZE} color={theme.colors.primary} strokeWidth={1.5} />
        </View>
        <Text variant="headline">{t('analysis.emptyTitle')}</Text>
        <Text variant="body" color="textSecondary" style={styles.center}>
          {t('analysis.emptyBody')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  empty: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: { padding: spacing.lg, borderRadius: radius.full },
  center: { textAlign: 'center' },
});
