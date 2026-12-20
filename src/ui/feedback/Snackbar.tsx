import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from 'react-native-reanimated';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { Text } from '@/ui/typography/Text';

type Props = {
  /** Changing the id restarts the timer (a new message replaces the old one). */
  id: string | number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
  /** Lifetime in ms; undo snackbars stay long enough to react (MOTION_GUIDELINES §5). */
  durationMs?: number;
  bottomOffset: number;
};

export const SNACKBAR_DURATION = 5000;
/** With a screen reader on, reaching the action takes longer (WCAG 2.2.1): triple the time. */
export const SCREEN_READER_DURATION_FACTOR = 3;

/** Bottom snackbar with one optional action (Undo). Announced once to screen readers. */
export function Snackbar({
  id,
  message,
  actionLabel,
  onAction,
  onDismiss,
  durationMs = SNACKBAR_DURATION,
  bottomOffset,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(actionLabel ? `${message}. ${actionLabel}` : message);
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void AccessibilityInfo.isScreenReaderEnabled()
      .catch(() => false)
      .then((screenReader) => {
        if (!alive) return;
        timer = setTimeout(onDismiss, screenReader ? durationMs * SCREEN_READER_DURATION_FACTOR : durationMs);
      });
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restart only for a new message
  }, [id]);

  const motion = reduced ? ReduceMotion.Always : ReduceMotion.Never;
  return (
    <Animated.View
      key={id}
      entering={FadeInDown.duration(duration.fast).reduceMotion(motion)}
      exiting={FadeOutDown.duration(duration.micro).reduceMotion(motion)}
      style={[styles.wrap, { bottom: bottomOffset }]}
      testID="snackbar"
    >
      <View style={[styles.bar, { backgroundColor: theme.colors.textPrimary }, theme.elevation.e2]}>
        <Text variant="label" style={[styles.message, { color: theme.colors.background }]}>
          {message}
        </Text>
        {actionLabel && onAction ? (
          <Pressable
            testID="snackbar-action"
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            onPress={() => {
              onAction();
              onDismiss();
            }}
            hitSlop={spacing.sm}
            style={styles.action}
          >
            <Text
              variant="label"
              style={{ color: theme.isDark ? theme.colors.primary : theme.colors.secondary }}
            >
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg },
  bar: {
    minHeight: touchTarget + spacing.sm,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    gap: spacing.sm,
  },
  message: { flex: 1, paddingVertical: spacing.sm },
  action: { minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: spacing.md },
});
