import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { formatMoney } from '@/domain/calculations/formatMoney';
import { isWholeAmount, wholeUnits } from '@/domain/calculations/onboardingPlan';
import type { OnboardingInput } from '@/data/repositories/appRepository';
import { CATEGORY_COLOR_KEYS } from '@/features/categories/categoryVisuals';
import { useMoneyFormat } from '@/hooks/useMoneyFormat';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import type { CategoryColorKey } from '@/theme/tokens/colors';
import { spacing, touchTarget } from '@/theme/tokens/layout';
import { duration, easing } from '@/theme/tokens/motion';
import { SegmentRing } from '@/ui/charts/SegmentRing';
import { Button, PrimaryButton } from '@/ui/components/Button';
import { Text } from '@/ui/typography/Text';
import { haptics } from '@/utils/haptics';
import { useAppViewport } from '@/theme/providers/useAppViewport';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/**
 * 0 segments draw · 1 they merge into one ring · 2 the check draws (+ success haptic) ·
 * 3 the personal text. Settles at ~1.25 s; "Geç" or a tap jumps to the end.
 */
const STAGE_AT = [0, 480, 760, 980] as const;
const FINAL = STAGE_AT.length - 1;
const DRAW_MS = 440;
const CHECK_MS = 260;
const STROKE = 6;
const RING_GAP_DEG = 8;
/** Check path in a 24-unit box: (5,12.5) → (10,17.5) → (19,7.5). */
const CHECK_PATH = 'M5 12.5 L10 17.5 L19 7.5';
const CHECK_LENGTH = Math.hypot(5, 5) + Math.hypot(9, 10);

type Props = { plan: OnboardingInput; onDone: () => void };

function isColorKey(value: string): value is CategoryColorKey {
  return (CATEGORY_COLOR_KEYS as readonly string[]).includes(value);
}

/**
 * Onboarding completion. Rendered only after the plan transaction committed (the
 * store sets `onboardingSuccess` together with the saved settings), so it never claims a save
 * that did not happen. The ring is the user's own plan in true shares; "Özete git" opens the
 * real dashboard. Leaving is purely visual: nothing is written here.
 */
export function OnboardingSuccess({ plan, onDone }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { width } = useAppViewport();
  const format = useMoneyFormat(plan.currency);
  const [animatedStage, setStage] = useState(0);
  // Reduced motion (also when the preference resolves after mount) shows the final state at once.
  const stage = reduced ? FINAL : animatedStage;
  useEffect(() => {
    if (reduced) {
      haptics.success();
      return;
    }
    const timers = STAGE_AT.slice(1).map((at, i) =>
      setTimeout(() => setStage((s) => Math.max(s, i + 1)), at),
    );
    return () => timers.forEach(clearTimeout);
  }, [reduced]);
  const skip = () => setStage(FINAL);

  const size = Math.round(Math.min(200, width * 0.46));
  const allocated = plan.categories.reduce((sum, c) => sum + c.limitMinor, 0);
  const free = plan.limitMinor - allocated;
  const parts = [
    ...plan.categories
      .filter((c) => c.limitMinor > 0)
      .map((c) => ({
        key: c.id,
        color: isColorKey(c.color) ? theme.categoryColors[c.color].fg : theme.colors.primary,
        weight: c.limitMinor,
      })),
    ...(free > 0 ? [{ key: 'free', color: theme.colors.border, weight: free }] : []),
  ];
  const amount = isWholeAmount(plan.limitMinor, format.exponent)
    ? formatMoney(wholeUnits(plan.limitMinor, format.exponent), { ...format, exponent: 0 })
    : formatMoney(plan.limitMinor, format);
  const name = plan.userName?.trim() ?? '';

  return (
    <Pressable
      onPress={stage < FINAL ? skip : undefined}
      accessible={false}
      style={[
        styles.root,
        {
          backgroundColor: theme.colors.background,
          paddingTop: insets.top + spacing.sm,
          paddingBottom: Math.max(insets.bottom, spacing.md),
        },
      ]}
      testID="onboarding-success"
    >
      <View style={styles.skipRow}>
        {stage < FINAL ? (
          <Button label={t('onboarding.successSkip')} variant="ghost" onPress={skip} testID="success-skip" />
        ) : null}
      </View>
      <View style={styles.center}>
        <SegmentRing
          key={stage === FINAL && !reduced ? 'final' : 'draw'}
          parts={parts}
          size={size}
          strokeWidth={STROKE}
          gapDeg={RING_GAP_DEG}
          drawMs={stage === FINAL ? 0 : DRAW_MS}
          merged={stage >= 1}
          track={false}
        >
          <Check size={size * 0.34} drawn={stage >= 2} color={theme.colors.primary} />
        </SegmentRing>
        {stage >= FINAL ? (
          <Animated.View
            entering={
              reduced
                ? undefined
                : FadeInDown.duration(duration.fast).easing(Easing.bezier(...easing.standard))
            }
            style={styles.copy}
          >
            <Text variant="display" style={styles.text} accessibilityRole="header" testID="success-title">
              {name ? t('onboarding.successTitleNamed', { name }) : t('onboarding.successTitle')}
            </Text>
            <Text variant="body" color="textSecondary" style={styles.text} testID="success-body">
              {t('onboarding.successBody', { amount })}
            </Text>
          </Animated.View>
        ) : null}
      </View>
      <View style={styles.footer}>
        {stage >= FINAL ? (
          <Animated.View entering={reduced ? undefined : FadeIn.duration(duration.fast)}>
            <PrimaryButton
              label={t('onboarding.successContinue')}
              onPress={onDone}
              testID="success-continue"
            />
          </Animated.View>
        ) : null}
      </View>
    </Pressable>
  );
}

function Check({ size, drawn, color }: { size: number; drawn: boolean; color: string }) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(drawn && reduced ? 1 : 0);
  useEffect(() => {
    if (!drawn) return;
    progress.set(
      reduced ? 1 : withTiming(1, { duration: CHECK_MS, easing: Easing.bezier(...easing.emphasizedOut) }),
    );
    if (!reduced) haptics.success();
  }, [drawn, progress, reduced]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LENGTH * (1 - progress.get()) }));
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <AnimatedPath
        d={CHECK_PATH}
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        strokeDasharray={`${CHECK_LENGTH} ${CHECK_LENGTH}`}
        animatedProps={props}
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: spacing.lg },
  skipRow: { minHeight: touchTarget, alignItems: 'flex-end' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl },
  copy: { gap: spacing.sm, alignItems: 'center' },
  text: { textAlign: 'center' },
  footer: { minHeight: touchTarget + spacing.sm },
});
