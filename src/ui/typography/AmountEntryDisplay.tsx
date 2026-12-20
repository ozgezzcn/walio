import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { formatAmountInput } from '@/domain/calculations/amountInput';
import type { MoneyFormat } from '@/domain/calculations/formatMoney';
import { useFontScale, useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { duration } from '@/theme/tokens/motion';
import { textStyleFor } from './Text';

type Props = {
  input: string;
  format: MoneyFormat;
  /** Horizontal room; the font shrinks to fit (never clips, never ellipsizes). */
  maxWidth: number;
  baseSize: number;
  testID?: string;
};

/** Advance of one tabular digit relative to the font size (Inter, measured on web). */
const DIGIT_WIDTH_RATIO = 0.62;
const MIN_SCALE = 0.45;
const LINE_HEIGHT_RATIO = 1.2;

type Glyph = { key: string; char: string };

/**
 * Stable identity per glyph: symbol, n-th digit, n-th group separator, decimal separator.
 * Typing appends digits, so earlier digits keep their key; a group separator that moves keeps
 * its key and glides sideways. Only the new digit appears, by opacity: nothing moves vertically.
 */
export function glyphsOf(text: string, format: MoneyFormat): Glyph[] {
  let digit = 0;
  let group = 0;
  return Array.from(text).map((char) => {
    if (char >= '0' && char <= '9') return { key: `d${digit++}`, char };
    if (char === format.groupSeparator) return { key: `g${group++}`, char };
    if (char === format.decimalSeparator) return { key: 'dec', char };
    if (char === ' ') return { key: 'space', char };
    return { key: 'sym', char };
  });
}

/**
 * Typed amount (onboarding limit): centred, tabular; a new digit only fades in and neighbours
 * glide sideways, so nothing ever moves vertically.
 */
export function AmountEntryDisplay({ input, format, maxWidth, baseSize, testID }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const fontScale = useFontScale('amount');
  const empty = input.length === 0;
  const text = formatAmountInput(input, format);
  const natural = baseSize * fontScale;
  const fitted = Math.min(natural, maxWidth / Math.max(1, text.length * DIGIT_WIDTH_RATIO));
  const size = Math.max(natural * MIN_SCALE, fitted);
  const style = [
    textStyleFor('amountXL'),
    {
      fontSize: size,
      lineHeight: Math.ceil(size * LINE_HEIGHT_RATIO),
      color: empty ? theme.colors.textMuted : theme.colors.textPrimary,
    },
  ];
  const glyphs = glyphsOf(text, format);
  return (
    <View
      style={[styles.row, { minHeight: Math.ceil(natural * LINE_HEIGHT_RATIO) }]}
      accessible
      accessibilityLabel={text}
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      {glyphs.map((g) => (
        <Animated.Text
          key={g.key}
          allowFontScaling={false}
          entering={reduced ? undefined : FadeIn.duration(duration.micro)}
          layout={reduced ? undefined : LinearTransition.duration(duration.fast)}
          style={style}
        >
          {g.char}
        </Animated.Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
});
