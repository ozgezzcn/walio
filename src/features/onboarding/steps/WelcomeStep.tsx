import Lock from 'lucide-react-native/icons/lock';
import Smartphone from 'lucide-react-native/icons/smartphone';
import UserRoundX from 'lucide-react-native/icons/user-round-x';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, ZoomIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import type { MoneyFormat } from '@/domain/calculations/formatMoney';
import { USER_NAME_MAX_LENGTH } from '@/domain/calculations/validation';
import { CURRENCIES, type CurrencyCode } from '@/domain/models/money';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { duration, easing } from '@/theme/tokens/motion';
import { BrandMark } from '@/ui/components/BrandMark';
import { TextField } from '@/ui/components/TextField';
import { Text } from '@/ui/typography/Text';
import { haptics } from '@/utils/haptics';

import { WelcomeDemo } from '../welcome/WelcomeDemo';
import { useAppViewport } from '@/theme/providers/useAppViewport';

const CURRENCY_CHOICES: readonly CurrencyCode[] = ['TRY', 'USD', 'EUR', 'GBP'];
/** Below this window height the illustration drops to its compact form (375×667, 320×568). */
const COMPACT_BELOW_HEIGHT = 700;
/** Below this (320×568) the title steps down too, so the currency choice stays on the first view. */
const TINY_BELOW_HEIGHT = 600;
const TINY_TITLE_FACTOR = 0.72;
const BRAND_MARK = 28;
const PRIVACY = [
  { key: 'privacyAccount', Icon: UserRoundX },
  { key: 'privacyOffline', Icon: WifiOff },
  { key: 'privacyDevice', Icon: Smartphone },
] as const;

type Props = {
  userName: string;
  currency: CurrencyCode;
  format: MoneyFormat;
  nameOf: (key: string) => string;
  onChangeName: (name: string) => void;
  onChangeCurrency: (currency: CurrencyCode) => void;
};

/** Welcome: brand, labelled sample, promise, optional name, currency (+ lock note), privacy. */
export function WelcomeStep({ userName, currency, format, nameOf, onChangeName, onChangeCurrency }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t } = useTranslation();
  const { width, height } = useAppViewport();
  const compact = height < COMPACT_BELOW_HEIGHT;
  const tiny = height < TINY_BELOW_HEIGHT;
  const ringSize = compact ? 64 : Math.round(Math.min(92, Math.max(72, width * 0.2)));
  return (
    <View style={[styles.root, compact ? styles.rootCompact : null]}>
      <View style={styles.brand}>
        <Animated.View
          entering={
            reduced
              ? undefined
              : ZoomIn.duration(duration.base).easing(Easing.bezier(...easing.emphasizedOut))
          }
        >
          <BrandMark size={BRAND_MARK} />
        </Animated.View>
        <Animated.View entering={reduced ? undefined : FadeIn.delay(duration.micro).duration(duration.fast)}>
          <Text variant="headline" accessibilityLabel={t('app.name')}>
            {t('app.wordmark')}
          </Text>
        </Animated.View>
      </View>

      <WelcomeDemo format={format} nameOf={nameOf} compact={compact} tiny={tiny} ringSize={ringSize} />

      <View style={styles.copy}>
        <Text variant="display" sizeFactor={tiny ? TINY_TITLE_FACTOR : 1} accessibilityRole="header">
          {t('onboarding.welcomeTitle')}
        </Text>
        <Text variant="body" color="textSecondary">
          {t('onboarding.welcomeBody')}
        </Text>
      </View>

      <TextField
        label={t('onboarding.nameLabel')}
        placeholder={t('onboarding.namePlaceholder')}
        value={userName}
        onChangeText={onChangeName}
        maxLength={USER_NAME_MAX_LENGTH}
        autoCapitalize="words"
        autoComplete="given-name"
        autoCorrect={false}
        returnKeyType="done"
        testID="onboarding-name"
      />

      <View style={styles.currency}>
        <Text variant="label" color="textSecondary">
          {t('onboarding.currencyLabel')}
        </Text>
        <View
          style={[styles.track, { backgroundColor: theme.colors.surfaceMuted }]}
          accessibilityRole="radiogroup"
          accessibilityLabel={t('onboarding.currencyLabel')}
        >
          {CURRENCY_CHOICES.map((code) => {
            const active = code === currency;
            return (
              <Pressable
                key={code}
                onPress={() => {
                  if (active) return;
                  haptics.selection();
                  onChangeCurrency(code);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: active, selected: active }}
                aria-checked={active}
                accessibilityLabel={`${code} ${CURRENCIES[code].symbol}`}
                testID={`currency-${code}`}
                style={({ pressed }) => [
                  styles.segment,
                  active
                    ? { backgroundColor: theme.colors.surface, borderColor: theme.colors.primary }
                    : { borderColor: 'transparent', opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Text variant="label" color={active ? 'primary' : 'textSecondary'} numberOfLines={1}>
                  {`${CURRENCIES[code].symbol} ${code}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.note}>
          <Lock size={iconSize.sm - 2} color={theme.colors.textSecondary} strokeWidth={iconStrokeWidth} />
          <Text variant="caption" color="textSecondary" style={styles.flex}>
            {t('onboarding.currencyNote')}
          </Text>
        </View>
      </View>

      <View style={[styles.privacy, { borderTopColor: theme.colors.border }]} testID="onboarding-privacy">
        {PRIVACY.map(({ key, Icon }) => (
          <View key={key} style={styles.privacyItem} accessible accessibilityLabel={t(`onboarding.${key}`)}>
            <Icon size={iconSize.md} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
            <Text variant="label" color="textSecondary" style={styles.privacyText}>
              {t(`onboarding.${key}`)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg, paddingTop: spacing.sm },
  rootCompact: { gap: spacing.md, paddingTop: 0 },
  flex: { flex: 1, minWidth: 0 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  copy: { gap: spacing.sm },
  currency: { gap: spacing.sm },
  track: { flexDirection: 'row', padding: spacing.xs, gap: spacing.xs, borderRadius: radius.md },
  segment: {
    flex: 1,
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 1.5,
  },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  privacy: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  privacyItem: { flex: 1, alignItems: 'center', gap: spacing.xs },
  privacyText: { textAlign: 'center' },
});
