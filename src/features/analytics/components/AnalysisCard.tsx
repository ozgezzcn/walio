import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { Text } from '@/ui/typography/Text';

/** Analysis section: a surface card with a header line (title + optional right slot). */
export function AnalysisCard({
  title,
  right,
  children,
  testID,
}: {
  title?: string;
  right?: ReactNode;
  children: ReactNode;
  testID?: string;
}) {
  const theme = useTheme();
  return (
    <View
      style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
      testID={testID}
    >
      {title ? (
        <View style={styles.head}>
          <Text variant="headline" accessibilityRole="header" style={styles.flex}>
            {title}
          </Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
});
