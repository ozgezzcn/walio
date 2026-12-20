import Trash2 from 'lucide-react-native/icons/trash';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTranslation } from 'react-i18next';

import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import type { ExpenseRecord } from '@/domain/models/budget';
import { categoryIcons, type CategoryVisual } from '@/features/categories/categoryVisuals';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, spacing, touchTargetLarge } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { springConfig, timing } from '@/ui/animations/motion';
import { CategoryIcon } from '@/ui/components/CategoryIcon';
import { Text } from '@/ui/typography/Text';

type Props = {
  expense: ExpenseRecord;
  categoryName: string;
  visual: CategoryVisual;
  dateLabel?: string;
  format: MoneyFormat;
  onPress: (expense: ExpenseRecord) => void;
  /** Enables swipe-left-to-delete plus the screen-reader "delete" action. */
  /** Resolves false when the delete failed: the swiped-away row then springs back. */
  onDelete?: (expense: ExpenseRecord) => Promise<boolean> | void;
  /** Matches the container so the row covers the swipe action cleanly ('surface' inside cards). */
  backdrop?: 'surface' | 'background';
};

const DELETE_DISTANCE = 96;

/**
 * Expense list row: icon · category / note · amount. Swipe left reveals Delete (soft delete with
 * Undo, C4); the same actions exist as accessibility actions, and tapping opens the editor.
 */
export const ExpenseRow = memo(function ExpenseRow({
  expense,
  categoryName,
  visual,
  dateLabel,
  format,
  onPress,
  onDelete,
  backdrop = 'surface',
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t } = useTranslation();
  const x = useSharedValue(0);
  const amount = formatMoney(expense.amountMinor, format);

  const requestDelete = (target: ExpenseRecord) => {
    void onDelete?.(target)?.then((ok) => {
      if (!ok) x.set(withSpring(0, springConfig('snappy', reduced)));
    });
  };

  const pan = usePanGesture({
    enabled: Boolean(onDelete),
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onUpdate: (e) => {
      'worklet';
      x.set(Math.min(0, e.translationX));
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.translationX < -DELETE_DISTANCE || e.velocityX < -900) {
        x.set(withTiming(-600, timing(duration.fast, reduced)));
        if (onDelete) scheduleOnRN(requestDelete, expense);
      } else {
        x.set(withSpring(0, springConfig('snappy', reduced)));
      }
    },
  });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const actionStyle = useAnimatedStyle(() => ({
    opacity: interpolate(-x.get(), [0, DELETE_DISTANCE], [0, 1], 'clamp'),
  }));

  return (
    <View style={styles.wrap}>
      {onDelete ? (
        <Animated.View
          style={[styles.action, { backgroundColor: theme.colors.dangerSoft }, actionStyle]}
          aria-hidden
        >
          <Trash2 size={iconSize.md} color={theme.colors.danger} strokeWidth={iconStrokeWidth} />
          <Text variant="label" color="danger">
            {t('history.deleteA11y')}
          </Text>
        </Animated.View>
      ) : null}
      <GestureDetector gesture={pan}>
        <Animated.View style={[{ backgroundColor: theme.colors[backdrop] }, rowStyle]}>
          <Pressable
            testID={`expense-row-${expense.id}`}
            onPress={() => onPress(expense)}
            accessibilityRole="button"
            accessibilityLabel={t('history.rowA11y', {
              category: categoryName,
              amount,
              date: dateLabel ?? expense.spentOn,
              note: expense.note ? `, ${expense.note}` : '',
            })}
            accessibilityHint={onDelete ? t('history.swipeHint') : undefined}
            accessibilityActions={
              onDelete
                ? [
                    { name: 'activate', label: t('history.editA11y') },
                    { name: 'delete', label: t('history.deleteA11y') },
                  ]
                : undefined
            }
            onAccessibilityAction={(e) => {
              if (e.nativeEvent.actionName === 'delete') onDelete?.(expense);
              else onPress(expense);
            }}
            style={styles.row}
          >
            <CategoryIcon icon={categoryIcons[visual.icon]} colorKey={visual.color} size={36} />
            <View style={styles.text}>
              <Text variant="label" numberOfLines={1}>
                {categoryName}
              </Text>
              {expense.note || dateLabel ? (
                <Text variant="caption" color="textMuted" numberOfLines={1}>
                  {[dateLabel, expense.note].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
            </View>
            <Text variant="amountS" testID={`expense-amount-${expense.id}`}>
              {amount}
            </Text>
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  action: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    paddingRight: spacing.lg,
  },
  row: {
    minHeight: touchTargetLarge + spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  text: { flex: 1, minWidth: 0 },
});
