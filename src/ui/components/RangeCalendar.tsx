import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { addMonths, daysInMonth, parseMonthKey, toLocalDate } from '@/domain/calculations/calendar';
import { inRange, type RangeDraft } from '@/domain/calculations/dateRange';
import type { LocalDate, MonthKey } from '@/domain/models/budget';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { IconButton } from '@/ui/components/IconButton';
import { Text } from '@/ui/typography/Text';

const WEEK = 7;

type Props = {
  monthKey: MonthKey;
  onMonthChange: (key: MonthKey) => void;
  draft: RangeDraft;
  onPressDay: (day: LocalDate) => void;
  /** Days after this one are disabled (expenses cannot be in the future). */
  maxDate: LocalDate;
  locale: string;
  /** weekdays: Monday-first short names from i18n ("Pzt" … "Paz"), same on every JS engine. */
  labels: { previous: string; next: string; weekdays: readonly string[] };
  testID?: string;
};

/**
 * Month grid for picking an inclusive date range. Weeks start on Monday; days are built from
 * year/month/day numbers only (no Date parsing), so nothing shifts across time zones.
 */
export function RangeCalendar({
  monthKey,
  onMonthChange,
  draft,
  onPressDay,
  maxDate,
  locale,
  labels,
  testID = 'range-calendar',
}: Props) {
  const theme = useTheme();
  const { year, month } = parseMonthKey(monthKey);
  const title = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  );
  const weekdays = labels.weekdays;
  const leading = (new Date(year, month - 1, 1).getDay() + WEEK - 1) % WEEK;
  const count = daysInMonth(year, month);
  const cells: (LocalDate | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: count }, (_, i) => toLocalDate({ year, month, day: i + 1 })),
  ];
  while (cells.length % WEEK !== 0) cells.push(null);
  const lastMonth = maxDate.slice(0, 7) as MonthKey;
  const fullFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <View testID={testID}>
      <View style={styles.header}>
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel={labels.previous}
          onPress={() => onMonthChange(addMonths(monthKey, -1))}
          testID={`${testID}-prev`}
        />
        <Text variant="headline" style={styles.title} accessibilityRole="header" testID={`${testID}-title`}>
          {title}
        </Text>
        {monthKey < lastMonth ? (
          <IconButton
            icon={ChevronRight}
            accessibilityLabel={labels.next}
            onPress={() => onMonthChange(addMonths(monthKey, 1))}
            testID={`${testID}-next`}
          />
        ) : (
          <View style={styles.navSpacer} />
        )}
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants">
        {weekdays.map((w, i) => (
          <Text key={i} variant="caption" color="textMuted" style={styles.weekday}>
            {w}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {cells.map((day, i) =>
          day === null ? (
            <View key={`e${i}`} style={styles.cell} />
          ) : (
            <Day
              key={day}
              day={day}
              disabled={day > maxDate}
              selected={inRange(day, draft)}
              edge={day === draft.from || day === draft.to}
              onPress={onPressDay}
              label={fullFmt.format(new Date(year, month - 1, Number(day.slice(8))))}
              colors={theme.colors}
            />
          ),
        )}
      </View>
    </View>
  );
}

const Day = memo(function Day({
  day,
  disabled,
  selected,
  edge,
  onPress,
  label,
  colors,
}: {
  day: LocalDate;
  disabled: boolean;
  selected: boolean;
  edge: boolean;
  onPress: (day: LocalDate) => void;
  label: string;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  return (
    <Pressable
      onPress={() => onPress(day)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      style={[styles.cell, selected ? { backgroundColor: edge ? colors.primary : colors.primarySoft } : null]}
      testID={`day-${day}`}
    >
      <Text
        variant="label"
        color={disabled ? 'textMuted' : edge ? 'onPrimary' : selected ? 'primary' : 'textPrimary'}
      >
        {Number(day.slice(8))}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, textAlign: 'center' },
  navSpacer: { width: touchTarget },
  week: { flexDirection: 'row', marginTop: spacing.xs },
  weekday: { width: `${100 / WEEK}%`, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.xs },
  cell: {
    width: `${100 / WEEK}%`,
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
});
