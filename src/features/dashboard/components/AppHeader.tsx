import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Settings from 'lucide-react-native/icons/settings';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { sectionEntrance } from '@/ui/animations/motion';
import { IconButton } from '@/ui/components/IconButton';
import { Text } from '@/ui/typography/Text';

type Props = {
  /** Short greeting ("Merhaba, Deniz") or the app name when there is no name. */
  title: string;
  monthLabel: string;
  isCurrentMonth: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onThisMonth: () => void;
  onOpenSettings: () => void;
  animateEntrance?: boolean;
};

/**
 * Compact header: greeting on a small line, the month as the title with its
 * previous/next arrows right beside it, "back to this month" when away, settings on the right.
 * Two short lines instead of a brand row plus a full-width month bar.
 */
export function AppHeader({
  title,
  monthLabel,
  isCurrentMonth,
  onPrevMonth,
  onNextMonth,
  onThisMonth,
  onOpenSettings,
  animateEntrance = true,
}: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t } = useTranslation();

  return (
    <Animated.View entering={animateEntrance ? sectionEntrance(0, reduced) : undefined} style={styles.row}>
      <View style={styles.main}>
        <Text variant="label" color="textSecondary" numberOfLines={1} testID="brand-name">
          {title}
        </Text>
        <View style={styles.month}>
          <MonthArrow icon="prev" label={t('dashboard.prevMonth')} onPress={onPrevMonth} />
          <Text
            variant="title"
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={styles.monthText}
            testID="month-label"
          >
            {monthLabel}
          </Text>
          <MonthArrow icon="next" label={t('dashboard.nextMonth')} onPress={onNextMonth} />
        </View>
      </View>
      {isCurrentMonth ? null : (
        <Pressable
          onPress={onThisMonth}
          accessibilityRole="button"
          accessibilityLabel={`${monthLabel}. ${t('dashboard.thisMonth')}`}
          style={({ pressed }) => [
            styles.today,
            { backgroundColor: theme.colors.primarySoft, opacity: pressed ? 0.7 : 1 },
          ]}
          testID="month-today"
        >
          <Text variant="label" color="primary" numberOfLines={1}>
            {t('dashboard.thisMonth')}
          </Text>
        </Pressable>
      )}
      <IconButton
        testID="open-settings"
        icon={Settings}
        accessibilityLabel={t('dashboard.settings')}
        onPress={onOpenSettings}
      />
    </Animated.View>
  );
}

function MonthArrow({ icon, label, onPress }: { icon: 'prev' | 'next'; label: string; onPress: () => void }) {
  const theme = useTheme();
  const Icon = icon === 'prev' ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      testID={`month-${icon}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={spacing.xs}
      style={({ pressed }) => [styles.arrow, { opacity: pressed ? 0.5 : 1 }]}
    >
      <Icon size={iconSize.md} color={theme.colors.textSecondary} strokeWidth={iconStrokeWidth} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  main: { flex: 1, minWidth: 0 },
  // Arrows overhang the text edge, so the month title lines up with the greeting.
  month: { flexDirection: 'row', alignItems: 'center', marginLeft: -spacing.md },
  monthText: { flexShrink: 1 },
  arrow: {
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  today: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
  },
});
