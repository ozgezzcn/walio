import type { ComponentType } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/providers/ThemeProvider';
import type { ThemeColors } from '@/theme/themes';
import {
  iconSize,
  iconStrokeWidth,
  radius,
  spacing,
  touchTarget,
  touchTargetLarge,
} from '@/theme/tokens/layout';
import { Text, type TextColor } from '@/ui/typography/Text';

import { PressableScale } from './PressableScale';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

type Props = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Shows a spinner and ignores presses; the label stays for screen readers. */
  loading?: boolean;
  icon?: ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  /** `large` = 52 pt primary action, `medium` = 44 pt inline action. */
  size?: 'large' | 'medium';
  accessibilityHint?: string;
  /** Full name for screen readers when the visible label is shortened (narrow screens). */
  accessibilityLabel?: string;
  testID?: string;
};

type Look = { background: keyof ThemeColors | 'transparent'; text: TextColor };

const LOOKS: Record<ButtonVariant, Look> = {
  primary: { background: 'primary', text: 'onPrimary' },
  secondary: { background: 'primarySoft', text: 'primary' },
  ghost: { background: 'transparent', text: 'primary' },
  danger: { background: 'dangerSoft', text: 'danger' },
};

/** Text button in four variants (DESIGN_SYSTEM §6). Disabled and loading never fire `onPress`. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon: Icon,
  accessibilityLabel,
  size = 'large',
  accessibilityHint,
  testID,
}: Props) {
  const theme = useTheme();
  const look = LOOKS[variant];
  const inactive = disabled || loading;
  const textColor: TextColor = disabled ? 'textMuted' : look.text;
  const background =
    disabled && variant !== 'ghost'
      ? theme.colors.surfaceMuted
      : look.background === 'transparent'
        ? 'transparent'
        : theme.colors[look.background];

  return (
    <PressableScale
      testID={testID}
      onPress={inactive ? undefined : onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={[
        styles.button,
        { minHeight: size === 'large' ? touchTargetLarge + 4 : touchTarget, backgroundColor: background },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={theme.colors[textColor]} />
      ) : (
        <View style={styles.content}>
          {Icon ? (
            <Icon size={iconSize.md} color={theme.colors[textColor]} strokeWidth={iconStrokeWidth} />
          ) : null}
          <Text variant={size === 'large' ? 'headline' : 'label'} color={textColor} style={styles.label}>
            {label}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

/** Primary action button (kept as the short name used across features). */
export function PrimaryButton(props: Omit<Props, 'variant'>) {
  return <Button {...props} variant="primary" />;
}

const styles = StyleSheet.create({
  button: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  label: { textAlign: 'center', flexShrink: 1 },
});
