import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';

import i18n from '@/i18n';
import { aurora, midnight } from '@/theme/themes';
import { radius, spacing, touchTargetLarge } from '@/theme/tokens/layout';

type Props = { message?: string; onRetry: () => Promise<void> | void };

/**
 * Rendered by the root ErrorBoundary, outside ThemeProvider — reads theme objects directly
 * so it works even if a provider is what failed. No raw error text in production.
 */
export function ErrorScreen({ message, onRetry }: Props) {
  const theme = useColorScheme() === 'dark' ? midnight : aurora;
  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <Text style={[styles.title, { color: theme.colors.textPrimary }]}>{i18n.t('error.title')}</Text>
      {message ? (
        <Text style={[styles.message, { color: theme.colors.textSecondary }]}>{message}</Text>
      ) : null}
      <Pressable
        onPress={() => void onRetry()}
        accessibilityRole="button"
        style={[styles.button, { backgroundColor: theme.colors.primary }]}
      >
        <Text style={{ color: theme.colors.onPrimary }}>{i18n.t('error.retry')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  title: { fontSize: 20, fontWeight: '600' },
  message: { textAlign: 'center' },
  button: {
    minHeight: touchTargetLarge,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
