import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { Text } from '@/ui/typography/Text';

export type ImpactLine = { label: string; before: string; after: string; negative?: boolean; testID: string };

/** "What changes" lines (before → after) shown live while an amount is edited; nothing is saved yet. */
export function ImpactPanel({ lines, testID }: { lines: ImpactLine[]; testID: string }) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[styles.panel, { backgroundColor: theme.colors.surfaceMuted }]} testID={testID}>
      {lines.map((line) => (
        <View
          key={line.testID}
          style={styles.line}
          testID={line.testID}
          accessible
          accessibilityLabel={t('expense.previewA11y', line)}
        >
          <Text variant="label" color="textSecondary" style={styles.label}>
            {line.label}
          </Text>
          <Text variant="label" color="textMuted" style={styles.value}>
            {line.before} →{' '}
            <Text variant="amountS" color={line.negative ? 'danger' : 'textPrimary'}>
              {line.after}
            </Text>
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: spacing.sm,
  },
  label: { flexGrow: 1 },
  value: { flexShrink: 0, marginLeft: 'auto' },
});
