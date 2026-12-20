import Delete from 'lucide-react-native/icons/delete';
import { memo, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import type { AmountKey } from '@/domain/calculations/amountInput';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTargetLarge } from '@/theme/tokens/layout';
import { duration, pressScale } from '@/theme/tokens/motion';
import { springConfig, timing } from '@/ui/animations/motion';
import { Text } from '@/ui/typography/Text';

const ROWS: readonly (readonly AmountKey[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['decimal', '0', 'backspace'],
];

type Props = {
  onKey: (key: AmountKey) => void;
  decimalSeparator: string;
  /** Key height; never below the 48 pt keypad target. */
  keyHeight?: number;
  /** Tighter gaps (short screens). */
  dense?: boolean;
  /** Holding delete keeps deleting until release (onboarding limit). */
  holdToDelete?: boolean;
};

/** Hold-to-delete: the first repeat after the long-press delay, then a steady fast rate. */
const HOLD_DELAY_MS = 320;
const HOLD_REPEAT_MS = 70;

/**
 * Custom amount keypad (D-008): canonical keys, locale separator, 48pt+ targets.
 * The pressed surface fills on press-in (instant feedback); the key applies on press, once per
 * tap. The parent applies keys with a functional state update, so fast bursts never lose digits.
 */
export function Keypad({
  onKey,
  decimalSeparator,
  keyHeight = touchTargetLarge + 4,
  dense = false,
  holdToDelete = false,
}: Props) {
  const height = Math.max(keyHeight, touchTargetLarge);
  const { t } = useTranslation();

  return (
    <View style={[styles.grid, dense ? styles.dense : null]}>
      {ROWS.map((row, rowIndex) => (
        <View key={rowIndex} style={[styles.row, dense ? styles.dense : null]}>
          {row.map((key) => (
            <KeypadKey
              key={key}
              amountKey={key}
              height={height}
              label={
                key === 'decimal' ? t('keypad.decimal') : key === 'backspace' ? t('keypad.backspace') : key
              }
              glyph={key === 'decimal' ? decimalSeparator : key}
              hint={holdToDelete && key === 'backspace' ? t('keypad.holdToDelete') : undefined}
              repeat={holdToDelete && key === 'backspace'}
              onKey={onKey}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

type KeyProps = {
  amountKey: AmountKey;
  height: number;
  label: string;
  glyph: string;
  hint?: string;
  repeat?: boolean;
  onKey: (key: AmountKey) => void;
};

const KeypadKey = memo(function KeypadKey({
  amountKey,
  height,
  label,
  glyph,
  hint,
  repeat = false,
  onKey,
}: KeyProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const pressed = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopRepeat = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stopRepeat, []);
  const rest = theme.colors.surfaceMuted;
  const active = theme.colors.primarySoft;

  const animatedStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(pressed.get(), [0, 1], [rest, active]),
    transform: [{ scale: reduced ? 1 : 1 - (1 - pressScale) * pressed.get() }],
  }));

  return (
    <Pressable
      testID={`keypad-${amountKey}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={styles.keyContainer}
      onPressIn={() => pressed.set(withTiming(1, timing(duration.micro / 2, reduced)))}
      onPress={() => onKey(amountKey)}
      onLongPress={
        repeat
          ? () => {
              stopRepeat();
              onKey(amountKey);
              timer.current = setInterval(() => onKey(amountKey), HOLD_REPEAT_MS);
            }
          : undefined
      }
      delayLongPress={HOLD_DELAY_MS}
      onPressOut={() => {
        stopRepeat();
        pressed.set(withSpring(0, springConfig('press', reduced)));
      }}
    >
      <Animated.View style={[styles.key, { height }, animatedStyle]}>
        {amountKey === 'backspace' ? (
          <Delete size={iconSize.lg} color={theme.colors.textPrimary} strokeWidth={iconStrokeWidth} />
        ) : (
          <Text variant="keypad">{glyph}</Text>
        )}
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  grid: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  dense: { gap: spacing.xs },
  keyContainer: { flex: 1 },
  key: {
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
