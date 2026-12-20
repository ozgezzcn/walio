import type { LucideIcon } from 'lucide-react-native';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { Text } from '@/ui/typography/Text';

/** Building blocks of the settings screen: titled card, label/value row, tappable action row. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <Text variant="overline" color="textMuted" accessibilityRole="header">
        {title}
      </Text>
      <View
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
      >
        {children}
      </View>
    </View>
  );
}

export function InfoRow({
  label,
  value,
  hint,
  testID,
}: {
  label: string;
  value: string;
  hint?: string;
  testID?: string;
}) {
  return (
    <View
      style={styles.info}
      accessible
      accessibilityLabel={hint ? `${label}: ${value}. ${hint}` : `${label}: ${value}`}
      testID={testID}
    >
      <View style={styles.infoLine}>
        <Text variant="body" style={styles.flex}>
          {label}
        </Text>
        <Text variant="label" color="textSecondary">
          {value}
        </Text>
      </View>
      {hint ? (
        <Text variant="caption" color="textMuted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** One data action: icon tile, title, what it does, chevron. Danger rows use the danger color. */
export function ActionRow({
  icon: Icon,
  label,
  caption,
  onPress,
  danger = false,
  disabled = false,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  caption: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
  testID: string;
}) {
  const theme = useTheme();
  const tone = danger ? theme.colors.danger : theme.colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={caption}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.action,
        { opacity: disabled ? 0.5 : 1 },
        pressed ? { backgroundColor: theme.colors.surfaceMuted } : null,
      ]}
      testID={testID}
    >
      <View
        style={[
          styles.actionIcon,
          { backgroundColor: danger ? theme.colors.dangerSoft : theme.colors.primarySoft },
        ]}
      >
        <Icon size={iconSize.md} color={tone} strokeWidth={iconStrokeWidth} />
      </View>
      <View style={styles.flex}>
        <Text variant="label" color={danger ? 'danger' : 'textPrimary'}>
          {label}
        </Text>
        <Text variant="caption" color="textMuted">
          {caption}
        </Text>
      </View>
      <ChevronRight size={iconSize.sm} color={theme.colors.textMuted} strokeWidth={iconStrokeWidth} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  section: { gap: spacing.sm },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
  },
  info: { gap: spacing.xs, minHeight: touchTarget, justifyContent: 'center' },
  infoLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchTarget,
    borderRadius: radius.md,
    paddingVertical: spacing.xs,
  },
  actionIcon: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
