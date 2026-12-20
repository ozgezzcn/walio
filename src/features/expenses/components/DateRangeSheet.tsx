import X from 'lucide-react-native/icons/x';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { monthKeyOfLocalDate } from '@/domain/calculations/calendar';
import {
  completeRange,
  nextRangeDraft,
  type DateRange,
  type RangeDraft,
} from '@/domain/calculations/dateRange';
import type { LocalDate } from '@/domain/models/budget';
import { spacing } from '@/theme/tokens/layout';
import { Button, PrimaryButton } from '@/ui/components/Button';
import { IconButton } from '@/ui/components/IconButton';
import { RangeCalendar } from '@/ui/components/RangeCalendar';
import { BottomSheet } from '@/ui/layout/BottomSheet';
import { Text } from '@/ui/typography/Text';

import { formatRange } from './formatRange';

type Props = {
  visible: boolean;
  initial: DateRange | null;
  today: LocalDate;
  onApply: (range: DateRange) => void;
  /** `applied` is true when the sheet closes because a range was applied. */
  onClose: (applied: boolean) => void;
};

/** Picks an inclusive date range for the history filter: tap the first day, then the last. */
export function DateRangeSheet({ visible, initial, today, onApply, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'en' ? 'en-US' : 'tr-TR';
  const [draft, setDraft] = useState<RangeDraft>(() => initial ?? { from: null, to: null });
  const [monthKey, setMonthKey] = useState(() => monthKeyOfLocalDate(initial?.to ?? today));
  const range = completeRange(draft);

  return (
    <BottomSheet
      visible={visible}
      onRequestClose={() => onClose(false)}
      closeLabel={t('common.close')}
      testID="range-sheet"
    >
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="title" accessibilityRole="header">
            {t('history.rangeTitle')}
          </Text>
          <Text
            variant="caption"
            color="textSecondary"
            testID="range-summary"
            accessibilityLiveRegion="polite"
          >
            {range ? formatRange(range, locale) : t('history.rangeHint')}
          </Text>
        </View>
        <IconButton
          icon={X}
          accessibilityLabel={t('common.close')}
          onPress={() => onClose(false)}
          testID="range-close"
        />
      </View>
      <RangeCalendar
        monthKey={monthKey}
        onMonthChange={setMonthKey}
        draft={draft}
        onPressDay={(day) => setDraft((d) => nextRangeDraft(d, day))}
        maxDate={today}
        locale={locale}
        labels={{
          previous: t('history.previousMonth'),
          next: t('history.nextMonth'),
          weekdays: t('history.weekdays', { returnObjects: true }) as string[],
        }}
      />
      <View style={styles.actions}>
        <Button
          label={t('history.rangeClear')}
          onPress={() => setDraft({ from: null, to: null })}
          variant="secondary"
          disabled={draft.from === null}
          testID="range-clear"
        />
        <View style={styles.flex}>
          <PrimaryButton
            label={t('history.rangeApply')}
            onPress={() => {
              if (!range) return;
              onApply(range);
              onClose(true);
            }}
            disabled={!range}
            testID="range-apply"
          />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
});
