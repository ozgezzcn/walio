import CircleAlert from 'lucide-react-native/icons/circle-exclamation-point';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { amountInputFromMinor, applyAmountKey, type AmountKey } from '@/domain/calculations/amountInput';
import { dailyAvailable } from '@/domain/calculations/budget';
import { remainingDaysIncludingToday, type LocalDay } from '@/domain/calculations/calendar';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { dayStrip, QUICK_PICKS, wholeUnits } from '@/domain/calculations/onboardingPlan';
import { parseAmount } from '@/domain/calculations/parseAmount';
import { MAX_AMOUNT_MINOR, toMinor, type CurrencyCode } from '@/domain/models/money';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { DayStrip } from '@/ui/charts/DayStrip';
import { Keypad } from '@/ui/components/Keypad';
import { AmountEntryDisplay } from '@/ui/typography/AmountEntryDisplay';
import { Text } from '@/ui/typography/Text';
import { haptics } from '@/utils/haptics';
import { useAppViewport } from '@/theme/providers/useAppViewport';

/** Height bands: keys grow on tall phones instead of leaving empty space; never below 48 pt. */
const TINY_HEIGHT = 600;
const SHORT_HEIGHT = 700;
const MEDIUM_HEIGHT = 780;
const TALL_HEIGHT = 880;
const KEY_HEIGHT = { tiny: 48, short: 50, regular: 58, medium: 66, tall: 70 } as const;
const AMOUNT_SIZE = { tiny: 36, short: 44, regular: 52, large: 60 } as const;

type Props = {
  initialMinor: number;
  currency: CurrencyCode;
  format: MoneyFormat;
  today: LocalDay;
  userName: string;
  monthName: string;
  onChange: (amountMinor: number) => void;
};

/**
 * Monthly budget. The first budget covers today and the rest of the
 * month (R6, no proration), so the question names the month end and the daily figure divides by
 * the days left including today — the same formula as the dashboard (DailyAvailable).
 */
export function LimitStep({ initialMinor, currency, format, today, userName, monthName, onChange }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { width, height } = useAppViewport();
  const [input, setInput] = useState(() => amountInputFromMinor(initialMinor, format.exponent));
  const parsed = parseAmount(input.length === 0 ? '0' : input, format.exponent);
  const valueMinor = parsed.ok ? parsed.value : 0;
  const tooLarge = !parsed.ok || valueMinor > MAX_AMOUNT_MINOR;
  const valid = !tooLarge && valueMinor > 0;
  useEffect(() => onChange(valid ? valueMinor : 0), [onChange, valid, valueMinor]);

  const onKey = useCallback(
    (key: AmountKey) => {
      haptics.selection();
      setInput((current) => applyAmountKey(current, key, format.exponent));
    },
    [format.exponent],
  );

  const tiny = height < TINY_HEIGHT;
  const short = height < SHORT_HEIGHT;
  const band = tiny
    ? 'tiny'
    : short
      ? 'short'
      : height < MEDIUM_HEIGHT
        ? 'regular'
        : height < TALL_HEIGHT
          ? 'medium'
          : 'tall';
  const daysLeft = remainingDaysIncludingToday(today);
  const name = userName.trim();
  const shortcutFormat: MoneyFormat = { ...format, exponent: 0 };
  const days = dayStrip(today);

  return (
    <View style={[styles.root, short ? styles.rootShort : null]}>
      <View style={styles.lead} />
      <View style={styles.question}>
        <Text
          variant={short ? 'headline' : 'title'}
          style={styles.center}
          accessibilityRole="header"
          testID="limit-title"
        >
          {name
            ? t('onboarding.limitTitleNamed', { name, month: monthName })
            : t('onboarding.limitTitle', { month: monthName })}
        </Text>
        <Text
          variant={short ? 'caption' : 'body'}
          color="textSecondary"
          style={styles.center}
          testID="limit-body"
        >
          {daysLeft === 1 ? t('onboarding.limitBodyLastDay') : t('onboarding.limitBody', { count: daysLeft })}
        </Text>
      </View>

      <View style={styles.gap} />
      <View style={styles.amount}>
        <AmountEntryDisplay
          input={input}
          format={format}
          maxWidth={width - 2 * spacing.xl}
          baseSize={AMOUNT_SIZE[tiny ? 'tiny' : short ? 'short' : band === 'regular' ? 'regular' : 'large']}
          testID="limit-display"
        />
        {tooLarge ? (
          <View style={styles.error} accessibilityLiveRegion="polite">
            <CircleAlert size={iconSize.sm} color={theme.colors.danger} strokeWidth={iconStrokeWidth} />
            <Text variant="caption" color="danger">
              {t('onboarding.limitTooLarge')}
            </Text>
          </View>
        ) : (
          <Text
            variant="label"
            color={valid ? 'textSecondary' : 'textMuted'}
            style={styles.center}
            testID="limit-daily"
          >
            {valid
              ? t('onboarding.limitDaily', {
                  amount: formatMoney(dailyAvailable(toMinor(valueMinor), today), format),
                })
              : input.length > 0
                ? t('onboarding.limitError')
                : ' '}
          </Text>
        )}
        <DayStrip
          days={days}
          accessibilityLabel={t('onboarding.dayStripA11y', { total: days.length, left: daysLeft })}
          testID="limit-day-strip"
        />
      </View>

      {/* 320×568: the keypad, amount and day info take the whole height; shortcuts would push
          the question off screen, so they are left out there. */}
      {tiny ? null : (
        <View style={styles.picks} accessibilityLabel={t('onboarding.quickPicks')} testID="limit-quick-picks">
          {QUICK_PICKS[currency].map((minor) => {
            const active = valid && valueMinor === minor;
            return (
              <Pressable
                key={minor}
                onPress={() => {
                  haptics.selection();
                  setInput(amountInputFromMinor(minor, format.exponent));
                }}
                accessibilityRole="button"
                aria-selected={active}
                accessibilityState={{ selected: active }}
                testID={`limit-pick-${minor}`}
                style={({ pressed }) => [
                  styles.pick,
                  {
                    backgroundColor: active ? theme.colors.primarySoft : 'transparent',
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Text variant="label" color={active ? 'primary' : 'textSecondary'} numberOfLines={1}>
                  {formatMoney(wholeUnits(minor, format.exponent), shortcutFormat)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Keypad
        onKey={onKey}
        decimalSeparator={format.decimalSeparator}
        keyHeight={KEY_HEIGHT[band]}
        dense={short}
        holdToDelete
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, gap: spacing.md },
  rootShort: { gap: spacing.sm },
  question: { gap: spacing.xs, paddingTop: spacing.sm },
  center: { textAlign: 'center' },
  amount: { gap: spacing.sm, alignItems: 'center', paddingBottom: spacing.xs },
  error: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  // The question sits under the header; spare height goes between it and the amount, so amount,
  // day strip, shortcuts and keypad stay one block near the thumb (taller phones get taller keys,
  // so this gap stays small).
  gap: { flexGrow: 3, minHeight: 0 },
  // A smaller share of the spare height above the question: no empty band under the header.
  lead: { flexGrow: 1, minHeight: 0 },
  picks: { flexDirection: 'row', gap: spacing.sm },
  pick: {
    flex: 1,
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: spacing.xs,
  },
});
