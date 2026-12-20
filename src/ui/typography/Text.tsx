import { Platform, Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { useFontScale, useTheme } from '@/theme/providers/ThemeProvider';
import type { ThemeColors } from '@/theme/themes';
import { typography, webMinInputFontSize, type TextVariant } from '@/theme/tokens/typography';

export type TextColor = Extract<
  keyof ThemeColors,
  'textPrimary' | 'textSecondary' | 'textMuted' | 'primary' | 'onPrimary' | 'success' | 'warning' | 'danger'
>;

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  color?: TextColor;
  /** Extra factor on top of font scaling, e.g. fit-to-width amounts. */
  sizeFactor?: number;
};

/**
 * Resolved text style. Font scaling is applied here, in JS, with `allowFontScaling={false}` on
 * the native side (D-030): measurement and drawing then use one and the same font size on iOS,
 * Android and web, which removes the class of "measured narrow, drawn wide" clipping bugs.
 */
export function textStyleFor(variant: TextVariant, scale = 1): TextStyle {
  const t = typography[variant];
  return {
    fontFamily: t.fontFamily,
    fontSize: t.fontSize * scale,
    lineHeight: Math.ceil(t.lineHeight * scale),
    letterSpacing: t.letterSpacing === undefined ? undefined : t.letterSpacing * scale,
    fontVariant: t.tabular ? ['tabular-nums'] : undefined,
  };
}

/** Text style for editable fields: on the web never below 16 px, so iOS Safari does not zoom on focus. */
export function inputTextStyle(scale = 1): TextStyle {
  const style = textStyleFor('body', scale);
  if (Platform.OS !== 'web' || (style.fontSize ?? 0) >= webMinInputFontSize) return style;
  const lineHeight = Math.max(style.lineHeight ?? 0, Math.ceil(webMinInputFontSize * 1.4));
  return { ...style, fontSize: webMinInputFontSize, lineHeight };
}

export function Text({ variant = 'body', color = 'textPrimary', sizeFactor = 1, style, ...rest }: TextProps) {
  const theme = useTheme();
  const scale = useFontScale(typography[variant].scaleRole) * sizeFactor;
  return (
    <RNText
      {...rest}
      allowFontScaling={false}
      style={[textStyleFor(variant, scale), { color: theme.colors[color] }, style]}
    />
  );
}
