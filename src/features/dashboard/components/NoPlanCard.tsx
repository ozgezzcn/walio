import CalendarPlus from 'lucide-react-native/icons/calendar-plus';
import Copy from 'lucide-react-native/icons/copy';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconStrokeWidth, radius, spacing } from '@/theme/tokens/layout';
import { Button } from '@/ui/components/Button';
import { Text } from '@/ui/typography/Text';

type Props = {
  copyLabel: string | null;
  onCopy: () => void;
  onCreate: () => void;
  busy: boolean;
  /** Past month (C7: past months are never rewritten): explain, offer nothing. */
  readOnly?: boolean;
};

/** B1: a month without a plan offers "copy last plan" (limits only) or "create plan". */
export function NoPlanCard({ copyLabel, onCopy, onCreate, busy, readOnly = false }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <View
      testID="no-plan"
      style={[
        styles.card,
        { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        theme.elevation.e1,
      ]}
    >
      <View style={[styles.icon, { backgroundColor: theme.colors.primarySoft }]}>
        <CalendarPlus size={26} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
      </View>
      <Text variant="headline" accessibilityRole="header">
        {t('dashboard.noPlanTitle')}
      </Text>
      <Text variant="body" color="textSecondary">
        {readOnly ? t('dashboard.noPlanPastBody') : t('dashboard.noPlanBody')}
      </Text>
      {!readOnly && copyLabel ? (
        <Button label={copyLabel} onPress={onCopy} icon={Copy} loading={busy} testID="copy-plan" />
      ) : null}
      {readOnly ? null : (
        <Button
          label={t('dashboard.createPlan')}
          onPress={onCreate}
          variant={copyLabel ? 'secondary' : 'primary'}
          testID="create-plan"
        />
      )}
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
  icon: { width: 52, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
