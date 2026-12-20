import CircleAlert from 'lucide-react-native/icons/circle-exclamation-point';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import PiggyBank from 'lucide-react-native/icons/piggy-bank';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, spacing } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { Text } from '@/ui/typography/Text';

type Kind = 'error' | 'over' | 'reserve' | 'full';

type Props = { unallocatedMinor: number; failed: boolean; format: MoneyFormat };

/** One line above the create button: a save failure, why it is blocked, or what the reserve is. */
export function AllocationStatus({ unallocatedMinor, failed, format }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t } = useTranslation();
  const kind: Kind = failed
    ? 'error'
    : unallocatedMinor < 0
      ? 'over'
      : unallocatedMinor > 0
        ? 'reserve'
        : 'full';
  const Icon = kind === 'full' ? CircleCheck : kind === 'reserve' ? PiggyBank : CircleAlert;
  const tone = kind === 'full' ? 'success' : kind === 'reserve' ? 'textSecondary' : 'danger';
  const text =
    kind === 'error'
      ? t('onboarding.failed')
      : kind === 'over'
        ? t('onboarding.overBy', { amount: formatMoney(-unallocatedMinor, format) })
        : kind === 'reserve'
          ? t('onboarding.reserve', { amount: formatMoney(unallocatedMinor, format) })
          : t('onboarding.full');
  return (
    <Animated.View
      key={kind}
      entering={reduced ? undefined : FadeIn.duration(duration.fast)}
      style={styles.row}
      accessibilityLiveRegion={kind === 'error' ? 'assertive' : 'polite'}
      testID={kind === 'error' ? 'onboarding-error' : `alloc-status-${kind}`}
    >
      <Icon size={iconSize.sm} color={theme.colors[tone]} strokeWidth={iconStrokeWidth} />
      <Text variant="caption" color={tone} style={styles.text}>
        {text}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  text: { flex: 1, minWidth: 0 },
});
