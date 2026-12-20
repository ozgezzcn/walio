import { useMemo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { localDayFromDate, toLocalDate, type LocalDay } from '@/domain/calculations/calendar';
import type { LocalDate } from '@/domain/models/budget';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { PressableScale } from '@/ui/components/PressableScale';
import { Text } from '@/ui/typography/Text';

/** How far back the quick date picker reaches (V7: never forward). */
const DAYS_BACK = 45;

type Props = { value: LocalDate; today: LocalDay; onChange: (date: LocalDate) => void };

/** Horizontal day picker: Today, Yesterday, then dated chips going back; future days never offered. */
export function DateChips({ value, today, onChange }: Props) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const days = useMemo(() => {
    const base = new Date(today.year, today.month - 1, today.day);
    const format = new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'tr-TR', {
      day: 'numeric',
      month: 'short',
    });
    return Array.from({ length: DAYS_BACK }, (_, i) => {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
      const date = toLocalDate(localDayFromDate(d));
      const label = i === 0 ? t('history.today') : i === 1 ? t('expense.yesterday') : format.format(d);
      return {
        date,
        label,
        full: new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'tr-TR', {
          dateStyle: 'long',
        }).format(d),
      };
    });
  }, [i18n.language, t, today.day, today.month, today.year]);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('expense.date')}
    >
      {days.map((d) => {
        const selected = d.date === value;
        return (
          <PressableScale
            key={d.date}
            testID={`date-${d.date}`}
            onPress={() => onChange(d.date)}
            accessibilityRole="radio"
            accessibilityLabel={d.full}
            accessibilityState={{ selected, checked: selected }}
            aria-checked={selected}
            style={[
              styles.chip,
              {
                backgroundColor: selected ? theme.colors.primarySoft : theme.colors.surfaceMuted,
                borderColor: selected ? theme.colors.primary : theme.colors.border,
              },
            ]}
          >
            <Text variant="label" color={selected ? 'primary' : 'textSecondary'}>
              {d.label}
            </Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  chip: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1.5,
  },
});
