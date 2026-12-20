import { useState, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { useFontScale, useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing, touchTargetLarge } from '@/theme/tokens/layout';
import { inputTextStyle, Text } from '@/ui/typography/Text';

type Props = Omit<TextInputProps, 'style' | 'allowFontScaling'> & {
  label: string;
  /** Validation message; also turns the border red and is announced with the field. */
  error?: string | null;
  helper?: string;
  testID?: string;
  ref?: Ref<TextInputInstance>;
};

/** Labelled single-line text input with helper / error text (font scaled like `Text`, D-030). */
export function TextField({ label, error, helper, testID, onFocus, onBlur, ref, ...rest }: Props) {
  const theme = useTheme();
  const scale = useFontScale('text');
  const [focused, setFocused] = useState(false);
  const borderColor = error ? theme.colors.danger : focused ? theme.colors.primary : theme.colors.border;
  const message = error ?? helper;

  return (
    <View style={styles.field}>
      <Text variant="label" color="textSecondary">
        {label}
      </Text>
      <TextInput
        ref={ref}
        {...rest}
        testID={testID}
        allowFontScaling={false}
        accessibilityLabel={label}
        accessibilityHint={message ?? undefined}
        aria-invalid={Boolean(error)}
        placeholderTextColor={theme.colors.textMuted}
        selectionColor={theme.colors.primary}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          inputTextStyle(scale),
          styles.input,
          { color: theme.colors.textPrimary, backgroundColor: theme.colors.surface, borderColor },
        ]}
      />
      {message ? (
        <Text
          variant="caption"
          color={error ? 'danger' : 'textMuted'}
          testID={testID ? `${testID}-message` : undefined}
          accessibilityLiveRegion={error ? 'polite' : undefined}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  input: {
    minHeight: touchTargetLarge,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
