import Plus from 'lucide-react-native/icons/plus';
import ShoppingCart from 'lucide-react-native/icons/shopping-cart';
import Trash2 from 'lucide-react-native/icons/trash';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMoneyFormat } from '@/hooks/useMoneyFormat';
import { useSettingsStore } from '@/store/settingsStore';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { BudgetRing } from '@/ui/charts/BudgetRing';
import { Button } from '@/ui/components/Button';
import { CategoryIcon } from '@/ui/components/CategoryIcon';
import { IconButton } from '@/ui/components/IconButton';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { StatusBadge } from '@/ui/components/StatusBadge';
import { Switch } from '@/ui/components/Switch';
import { TextField } from '@/ui/components/TextField';
import { ConfirmationDialog } from '@/ui/feedback/ConfirmationDialog';
import { Snackbar } from '@/ui/feedback/Snackbar';
import { EmptyState, ErrorState, LoadingState } from '@/ui/feedback/StateView';
import { AnimatedAmount } from '@/ui/typography/AnimatedAmount';
import { CurrencyText } from '@/ui/typography/CurrencyText';
import { Text } from '@/ui/typography/Text';

/**
 * Development-only component gallery (route `/gallery`, D-036). Shows each reusable component
 * in the states it actually supports, in the current theme. Never part of production bundles.
 * Labels here are fixed developer text, not product copy.
 */
export function ComponentGallery() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const format = useMoneyFormat();
  const setTheme = useSettingsStore((s) => s.setThemePreference);
  const [switchOn, setSwitchOn] = useState(true);
  const [amount, setAmount] = useState(1_924_000);
  const [dialog, setDialog] = useState(false);
  const [snack, setSnack] = useState<number | null>(null);

  return (
    <View style={styles.root}>
      <ScrollView
        testID="gallery"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing['3xl'] * 2 },
        ]}
      >
        <Text variant="display">Gallery</Text>
        <Button
          label={theme.isDark ? 'Aurora' : 'Midnight'}
          onPress={() => setTheme(theme.isDark ? 'light' : 'dark')}
          variant="secondary"
          size="medium"
          testID="gallery-theme"
        />

        <Section title="Button">
          <Button label="Primary" onPress={() => undefined} />
          <Button label="Secondary" onPress={() => undefined} variant="secondary" icon={Plus} />
          <Button label="Ghost" onPress={() => undefined} variant="ghost" size="medium" />
          <Button label="Danger" onPress={() => undefined} variant="danger" icon={Trash2} />
          <Button label="Disabled" onPress={() => undefined} disabled />
          <Button label="Loading" onPress={() => undefined} loading />
          <IconButton icon={Plus} accessibilityLabel="Icon button" onPress={() => undefined} />
        </Section>

        <Section title="TextField">
          <TextField label="Name" placeholder="Optional" />
          <TextField label="Category name" value="Market" helper="Up to 30 characters" />
          <TextField label="Category name" value="" error="Enter a name" />
        </Section>

        <Section title="Switch">
          <Switch
            label="Haptics"
            description="Vibration feedback"
            value={switchOn}
            onValueChange={setSwitchOn}
          />
          <Switch label="Disabled" value={false} onValueChange={() => undefined} disabled />
        </Section>

        <Section title="Amounts">
          <AnimatedAmount
            amountMinor={amount}
            format={format}
            variant="amountXL"
            fractionVariant="title"
            fit
          />
          <View style={styles.row}>
            <Button
              label="−1.000"
              onPress={() => setAmount((a) => a - 100_000)}
              variant="secondary"
              size="medium"
            />
            <Button
              label="+1.000"
              onPress={() => setAmount((a) => a + 100_000)}
              variant="secondary"
              size="medium"
            />
          </View>
          <CurrencyText amountMinor={-576_000} format={format} color="danger" />
          <CurrencyText amountMinor={9_999_999_999} format={format} variant="amountL" fit />
        </Section>

        <Section title="Category, progress, status">
          <View style={styles.row}>
            <CategoryIcon icon={ShoppingCart} colorKey="green" />
            <CategoryIcon icon={ShoppingCart} colorKey="violet" />
            <CategoryIcon icon={ShoppingCart} colorKey="rose" size={32} />
          </View>
          <ProgressBar progress={0.4} color={theme.colors.primary} />
          <ProgressBar progress={0.9} color={theme.colors.warning} />
          <ProgressBar progress={1} color={theme.colors.danger} />
          <View style={styles.row}>
            <StatusBadge status="warning" label="Near limit" />
            <StatusBadge status="over" label="Over" />
          </View>
        </Section>

        <Section title="BudgetRing">
          <View style={styles.row}>
            <BudgetRing
              permille={0}
              status="healthy"
              size={84}
              strokeWidth={8}
              accessibilityLabel="Ring"
              accessibilityValueText="0 %"
            />
            <BudgetRing
              permille={519}
              status="healthy"
              size={84}
              strokeWidth={8}
              accessibilityLabel="Ring"
              accessibilityValueText="51.9 %"
            />
            <BudgetRing
              permille={850}
              status="warning"
              size={84}
              strokeWidth={8}
              accessibilityLabel="Ring"
              accessibilityValueText="85 %"
            />
            <BudgetRing
              permille={1144}
              status="over"
              size={84}
              strokeWidth={8}
              accessibilityLabel="Ring"
              accessibilityValueText="114 %"
            />
          </View>
        </Section>

        <Section title="States">
          <EmptyState
            title="No expenses yet"
            body="Add your first expense with +."
            actionLabel="Add"
            onAction={() => undefined}
          />
          <ErrorState
            title="Could not load"
            body="Your data is safe. Try again."
            actionLabel="Retry"
            onAction={() => undefined}
          />
          <LoadingState label="Loading" />
        </Section>

        <Section title="Dialog & snackbar">
          <Button
            label="Open dialog"
            onPress={() => setDialog(true)}
            variant="secondary"
            testID="gallery-dialog"
          />
          <Button
            label="Show snackbar"
            onPress={() => setSnack(Date.now())}
            variant="secondary"
            testID="gallery-snack"
          />
        </Section>
      </ScrollView>

      <ConfirmationDialog
        visible={dialog}
        title="Reset all data?"
        body="This removes budgets and expenses on this device."
        confirmLabel="Reset"
        cancelLabel="Cancel"
        destructive
        onConfirm={() => setDialog(false)}
        onCancel={() => setDialog(false)}
        testID="gallery-confirm"
      />
      {snack !== null ? (
        <Snackbar
          id={snack}
          message="Expense deleted"
          actionLabel="Undo"
          onAction={() => undefined}
          onDismiss={() => setSnack(null)}
          bottomOffset={insets.bottom + spacing.lg}
        />
      ) : null}
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={[styles.section, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
    >
      <Text variant="overline" color="textMuted">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  section: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, alignItems: 'center' },
});
