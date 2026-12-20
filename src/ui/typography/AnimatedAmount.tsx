import { memo, useEffect, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text as RNText,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { formatMoney, formatMoneyParts, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { useFontScale, useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { duration } from '@/theme/tokens/motion';
import { typography, type TextVariant } from '@/theme/tokens/typography';
import { timing } from '@/ui/animations/motion';

import { IntrinsicWidth, fitFactor } from './IntrinsicWidth';
import { textStyleFor, type TextColor } from './Text';

const MINUS = '\u2212';
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
/** Each strip is ten rows; one row is 10 % of the strip's height. */
const ROW_PERCENT = 10;

type Props = {
  amountMinor: number;
  format: MoneyFormat;
  variant?: TextVariant;
  /** Smaller style for the decimal part, e.g. hero "₺19.240" + ",00". */
  fractionVariant?: TextVariant;
  color?: TextColor;
  /** Shrink (down to `minAmountFitScale`) instead of overflowing the available width. */
  fit?: boolean;
  align?: 'left' | 'center' | 'right';
  delayMs?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
};

/**
 * Financial amount with rolling digits (MOTION_GUIDELINES §3).
 *
 * Every character is a real `Text` laid out by the platform, so the box always matches the
 * drawn glyphs: no TextInput, no ellipsis, no clipped last digit (an earlier TextInput-based version clipped it). Each
 * digit is a column of 0–9 that slides on the UI thread; the column width is the widest digit,
 * so the amount never jitters. Screen readers get the final value immediately.
 */
export function AnimatedAmount({
  amountMinor,
  format,
  variant = 'amountM',
  fractionVariant,
  color = 'textPrimary',
  fit = false,
  align = 'left',
  delayMs = 0,
  style,
  accessibilityLabel,
  testID,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const fontScale = useFontScale(typography[variant].scaleRole);
  const [available, setAvailable] = useState(0);
  const [natural, setNatural] = useState(0);

  // natural = unconstrained width at fit 1, measured from a hidden copy (no feedback loop).
  const fitScale = fit ? fitFactor(available, natural) : 1;
  const scale = fontScale * fitScale;

  const parts = formatMoneyParts(amountMinor, format);
  const label = accessibilityLabel ?? formatMoney(amountMinor, format);
  const split = fractionVariant !== undefined;
  const main = split ? `${parts.sign}${parts.symbol}${parts.major}` : formatMoney(amountMinor, format);
  const colorValue = theme.colors[color];

  const onContainerLayout = (e: LayoutChangeEvent) => {
    const width = Math.floor(e.nativeEvent.layout.width);
    // Hidden (display: none) tabs report 0: keep the last real measurement.
    if (width > 0) setAvailable(width);
  };

  return (
    <View
      testID={testID}
      style={[styles.container, alignStyle[align], style]}
      onLayout={fit ? onContainerLayout : undefined}
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      {fit ? (
        <IntrinsicWidth
          testID={testID ? `${testID}-measure` : undefined}
          onWidth={(w) => setNatural(Math.ceil(w))}
        >
          <RNText allowFontScaling={false} style={textStyleFor(variant, fontScale)}>
            {main.replace('-', MINUS)}
            {split ? (
              <RNText style={textStyleFor(fractionVariant, fontScale)}>{` ${parts.fraction}`}</RNText>
            ) : null}
          </RNText>
        </IntrinsicWidth>
      ) : null}
      <View style={styles.row}>
        <Glyphs
          text={main}
          variant={variant}
          scale={scale}
          color={colorValue}
          delayMs={delayMs}
          reduced={reduced}
        />
        {split ? (
          <View style={[styles.fraction, { marginBottom: baselineOffset(variant, fractionVariant, scale) }]}>
            <Glyphs
              text={parts.fraction}
              variant={fractionVariant}
              scale={scale}
              color={colorValue}
              delayMs={delayMs}
              reduced={reduced}
              muted
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

type GlyphsProps = {
  text: string;
  variant: TextVariant;
  scale: number;
  color: string;
  delayMs: number;
  reduced: boolean;
  muted?: boolean;
};

function Glyphs({ text, variant, scale, color, delayMs, reduced, muted = false }: GlyphsProps) {
  const textStyle = useMemo(
    () => [textStyleFor(variant, scale), { color }, muted ? styles.muted : null],
    [color, muted, scale, variant],
  );
  const lineHeight = Math.ceil(typography[variant].lineHeight * scale);
  // Typographic minus (U+2212) is as wide as a digit; the hyphen looks detached at display sizes.
  const chars = Array.from(text.replace('-', MINUS));
  return (
    <View style={styles.row}>
      {chars.map((char, index) => {
        // Keyed from the right so units stay the same column when the length changes.
        const key = `${chars.length - index}`;
        const digit = DIGITS.indexOf(char as (typeof DIGITS)[number]);
        return digit >= 0 ? (
          <DigitColumn
            key={key}
            digit={digit}
            lineHeight={lineHeight}
            textStyle={textStyle}
            delayMs={delayMs}
            reduced={reduced}
          />
        ) : (
          <RNText key={key} allowFontScaling={false} style={textStyle}>
            {char}
          </RNText>
        );
      })}
    </View>
  );
}

type DigitColumnProps = {
  digit: number;
  lineHeight: number;
  textStyle: StyleProp<TextStyle>;
  delayMs: number;
  reduced: boolean;
};

const DigitColumn = memo(function DigitColumn({
  digit,
  lineHeight,
  textStyle,
  delayMs,
  reduced,
}: DigitColumnProps) {
  // New columns roll up from 0 on mount; existing columns roll from their current position.
  const position = useSharedValue(reduced ? digit : 0);

  useEffect(() => {
    position.set(withDelay(reduced ? 0 : delayMs, withTiming(digit, timing(duration.counter, reduced))));
  }, [delayMs, digit, position, reduced]);

  // Percent of the strip's own height (10 rows of `lineHeight`): the offset follows a `fit` rescale in
  // the same layout pass, so the window never shows a digit boundary.
  const stripStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: `${-position.get() * ROW_PERCENT}%` }],
  }));

  return (
    <View style={[styles.column, { height: lineHeight }]}>
      <Animated.View style={stripStyle}>
        {DIGITS.map((d) => (
          <RNText key={d} allowFontScaling={false} style={[textStyle, styles.digit, { height: lineHeight }]}>
            {d}
          </RNText>
        ))}
      </Animated.View>
    </View>
  );
});

/** Bottom offset that puts a smaller fraction on the main baseline (Inter descender ≈ 0.24 em). */
function baselineOffset(main: TextVariant, fraction: TextVariant, scale: number): number {
  const below = (v: TextVariant) => {
    const t = typography[v];
    const contentHeight = t.fontSize * 1.21;
    return ((t.lineHeight - contentHeight) / 2 + t.fontSize * 0.24) * scale;
  };
  return Math.round(below(main) - below(fraction));
}

const alignStyle = StyleSheet.create({
  left: { alignItems: 'flex-start' },
  center: { alignItems: 'center' },
  right: { alignItems: 'flex-end' },
});

const styles = StyleSheet.create({
  container: { flexShrink: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  fraction: { marginLeft: 1 },
  column: { overflow: 'hidden' },
  digit: { textAlign: 'center' },
  muted: { opacity: 0.55 },
});
