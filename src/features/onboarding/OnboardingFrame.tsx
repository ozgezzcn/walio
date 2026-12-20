import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import { useEffect, type ReactNode, type RefObject } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import Animated, {
  Easing,
  FadeInLeft,
  FadeInRight,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { duration, easing } from '@/theme/tokens/motion';
import { IconButton } from '@/ui/components/IconButton';
import { Text } from '@/ui/typography/Text';

/** Setup steps after the welcome screen (limit, categories, allocation). */
export const SETUP_STEPS = 3;
const PROGRESS_HEIGHT = 3;

type Props = {
  /** 0 = welcome (no header), 1..3 = setup steps. */
  step: number;
  /** Changes on every screen change; keys the entering transition. */
  screenKey: string;
  /** +1 forward, −1 back: the new screen enters from that side. */
  direction: 1 | -1;
  title?: string;
  onBack: () => void;
  footer: ReactNode;
  children: ReactNode;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  scrollY?: SharedValue<number>;
  /** Pinned under the header, above the scrolling content (sticky summary). */
  overlay?: ReactNode;
  testID: string;
};

/**
 * Onboarding shell. The header and the three-part progress stay in place
 * across the setup steps; only the content transitions, from the side of travel. The footer sits
 * in normal flow under the scrolling content, so it can never cover it; the keyboard pushes the
 * whole frame up (iOS padding, Android resize) and the scroll view keeps the focused field in view.
 */
export function OnboardingFrame({
  step,
  screenKey,
  direction,
  title,
  onBack,
  footer,
  children,
  scrollRef,
  scrollY,
  overlay,
  testID,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const onScroll = useAnimatedScrollHandler((e) => {
    if (scrollY) scrollY.set(e.contentOffset.y);
  });
  const entering = reduced
    ? undefined
    : (direction > 0 ? FadeInRight : FadeInLeft)
        .duration(duration.base)
        .easing(Easing.bezier(...easing.standard));
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, { backgroundColor: theme.colors.background, paddingTop: insets.top + spacing.sm }]}
      testID={testID}
    >
      {step > 0 ? (
        <View style={styles.header}>
          <View style={styles.headerRow}>
            <IconButton
              icon={ChevronLeft}
              accessibilityLabel={t('common.back')}
              onPress={onBack}
              testID="onboarding-back"
            />
            <Text variant="headline" numberOfLines={1} style={styles.headerTitle} accessibilityRole="header">
              {title ?? ''}
            </Text>
            <View
              style={[styles.pill, { backgroundColor: theme.colors.primarySoft }]}
              accessible
              accessibilityLabel={t('onboarding.stepOf', { step, total: SETUP_STEPS })}
              testID="onboarding-step"
            >
              <Text variant="micro" color="primary">{`${step}/${SETUP_STEPS}`}</Text>
            </View>
          </View>
          <StepProgress step={step} />
        </View>
      ) : null}
      <View style={styles.flex}>
        <Animated.ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
          onScroll={onScroll}
          scrollEventThrottle={16}
          testID="onboarding-scroll"
        >
          <Animated.View key={screenKey} entering={entering} style={styles.body}>
            {children}
          </Animated.View>
        </Animated.ScrollView>
        {overlay ? (
          <View style={styles.overlay} pointerEvents="box-none">
            {overlay}
          </View>
        ) : null}
      </View>
      <View
        style={[
          styles.footer,
          {
            paddingBottom: Math.max(insets.bottom, spacing.md),
            borderTopColor: theme.colors.border,
            backgroundColor: theme.colors.background,
          },
        ]}
      >
        {footer}
      </View>
    </KeyboardAvoidingView>
  );
}

/** Three segments; the current one fills with a short ease, earlier ones stay full. */
function StepProgress({ step }: { step: number }) {
  const indexes = Array.from({ length: SETUP_STEPS }, (_, i) => i + 1);
  return (
    <View style={styles.progress} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {indexes.map((i) => (
        <Segment key={i} filled={i <= step} />
      ))}
    </View>
  );
}

function Segment({ filled }: { filled: boolean }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const fill = useSharedValue(filled ? 1 : 0);
  useEffect(() => {
    const target = filled ? 1 : 0;
    fill.set(
      reduced
        ? target
        : withTiming(target, { duration: duration.base, easing: Easing.bezier(...easing.standard) }),
    );
  }, [fill, filled, reduced]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.get() }] }));
  return (
    <View style={[styles.segment, { backgroundColor: theme.colors.border }]}>
      <Animated.View style={[styles.segmentFill, { backgroundColor: theme.colors.primary }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerTitle: { flex: 1, textAlign: 'center' },
  pill: {
    minWidth: touchTarget,
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  progress: { flexDirection: 'row', gap: spacing.xs, paddingHorizontal: spacing.xs },
  segment: { flex: 1, height: PROGRESS_HEIGHT, borderRadius: radius.full, overflow: 'hidden' },
  segmentFill: { flex: 1, transformOrigin: 'left' },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  body: { flexGrow: 1 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0 },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
