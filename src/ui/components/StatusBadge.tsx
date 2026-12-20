import CircleAlert from 'lucide-react-native/icons/circle-exclamation-point';
import TriangleAlert from 'lucide-react-native/icons/triangle-exclamation-point';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconStrokeWidth, radius, spacing } from '@/theme/tokens/layout';
import { fontFamily } from '@/theme/tokens/typography';
import { Text } from '@/ui/typography/Text';

export type BadgeStatus = 'warning' | 'over';

type Props = { status: BadgeStatus; label: string; testID?: string };

const BADGE_ICON_SIZE = 12;

/** Budget state as icon + text + color — never color alone (ui-ux rule). */
export function StatusBadge({ status, label, testID }: Props) {
  const theme = useTheme();
  const over = status === 'over';
  const Icon = over ? CircleAlert : TriangleAlert;
  const fg = over ? theme.colors.danger : theme.colors.warning;
  return (
    <View
      testID={testID}
      style={[styles.badge, { backgroundColor: over ? theme.colors.dangerSoft : theme.colors.warningSoft }]}
    >
      <Icon size={BADGE_ICON_SIZE} color={fg} strokeWidth={iconStrokeWidth + 0.5} />
      <Text variant="caption" color={over ? 'danger' : 'warning'} style={styles.label}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  label: { fontFamily: fontFamily.semibold },
});
