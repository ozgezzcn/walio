import CalendarRange from 'lucide-react-native/icons/calendar-range';
import Search from 'lucide-react-native/icons/search';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { toLocalDate } from '@/domain/calculations/calendar';
import type { DateRange } from '@/domain/calculations/dateRange';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import type { CategoryId, ExpenseRecord } from '@/domain/models/budget';
import { visualOf } from '@/features/categories/categoryVisuals';
import { useShell } from '@/features/app-shell/ShellContext';
import { categoryVisualOrFallback, useMonthView } from '@/features/app-shell/useMonthView';
import { useAppStore } from '@/store/appStore';
import { useCategories } from '@/hooks/useCategories';
import { useFontScale, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTarget } from '@/theme/tokens/layout';
import { Button } from '@/ui/components/Button';
import { Segmented } from '@/ui/components/Segmented';
import { EmptyState, ErrorState, LoadingState } from '@/ui/feedback/StateView';
import { inputTextStyle, Text } from '@/ui/typography/Text';

import { CategoryChip } from './components/CategoryChip';
import { ExpenseRow } from './components/ExpenseRow';
import { formatRange } from './components/formatRange';
import { useHistory, type HistoryScope } from './useHistory';

/** `totalMinor` is null while the day may continue on a page that is not loaded yet. */
type Section = { date: string; title: string; totalMinor: number | null; data: ExpenseRecord[] };

type Props = {
  format: MoneyFormat;
  bottomPadding: number;
  topPadding: number;
  /** Another tab is active. */
  hidden: boolean;
  /** A sheet covers the screen: stays visible, hidden from screen readers. */
  obscured?: boolean;
};

/**
 * Transaction history: day groups (Bugün / Dün / date) with day totals, search,
 * category and date-range filters (inclusive local dates), the total of all matches, swipe delete
 * with undo, tap to see / edit / delete an expense.
 */
export function HistoryTab({ format, bottomPadding, topPadding, hidden, obscured = false }: Props) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const shell = useShell();
  const view = useMonthView();
  const categories = useCategories();
  const removeExpense = useAppStore((s) => s.removeExpense);
  const undoRemove = useAppStore((s) => s.undoRemove);
  const scale = useFontScale('text');
  const storeToday = useAppStore((s) => s.today);
  const selectedMonth = useAppStore((s) => s.selectedMonth);
  const [range, setRange] = useState<DateRange | null>(null);
  const openRange = () =>
    shell.openDateRange({
      initial: range,
      onApply: (next) => {
        setRange(next);
        setScope('range');
      },
      // Closing without a range leaves nothing to filter by: back to the month.
      onDismiss: () => setScope((s) => (s === 'range' && range === null ? 'month' : s)),
    });
  const [text, setText] = useState('');
  const deferredText = useDeferredValue(text);
  const [categoryId, setCategoryId] = useState<CategoryId | null>(null);
  const [scope, setScope] = useState<HistoryScope>('month');
  const filters = useMemo(
    () => ({ text: deferredText, categoryId, scope, range }),
    [categoryId, deferredText, range, scope],
  );
  const { items, totals, hasMore, loading, failed, loadMore, retry } = useHistory(filters, selectedMonth);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const sections = useMemo<Section[]>(() => {
    // The app's day (rolls over at local midnight), built from date parts: no time-zone shift.
    const today = toLocalDate(storeToday);
    const prev = new Date(storeToday.year, storeToday.month - 1, storeToday.day - 1);
    const yesterday = toLocalDate({
      year: prev.getFullYear(),
      month: prev.getMonth() + 1,
      day: prev.getDate(),
    });
    const fmt = new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'tr-TR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    const groups = new Map<string, Section>();
    for (const e of items) {
      let group = groups.get(e.spentOn);
      if (!group) {
        const [y, m, d] = e.spentOn.split('-').map(Number);
        const title =
          e.spentOn === today
            ? t('history.today')
            : e.spentOn === yesterday
              ? t('history.yesterday')
              : fmt.format(new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1));
        group = { date: e.spentOn, title, totalMinor: 0, data: [] };
        groups.set(e.spentOn, group);
      }
      group.data.push(e);
      group.totalMinor = (group.totalMinor ?? 0) + e.amountMinor;
    }
    const result = [...groups.values()];
    // Pages end mid-day: the last day's sum is only complete once every page is loaded.
    const last = result.at(-1);
    if (hasMore && last) last.totalMinor = null;
    return result;
  }, [hasMore, i18n.language, items, storeToday, t]);

  const onDelete = useCallback(
    (expense: ExpenseRecord) =>
      removeExpense(expense.id).then(
        () => {
          shell.showSnack(t('expense.deleted'), () =>
            undoRemove(expense.id).catch(() => shell.showSnack(t('errors.generic'))),
          );
          return true;
        },
        () => {
          shell.showSnack(t('errors.generic'));
          return false;
        },
      ),
    [removeExpense, shell, t, undoRemove],
  );
  const onPress = useCallback(
    (expense: ExpenseRecord) => shell.openExpense({ mode: 'edit', expense }),
    [shell],
  );
  const ranged = scope === 'range' && range !== null;
  const filtered = text.length > 0 || categoryId !== null || ranged;
  const clearFilters = () => {
    setText('');
    setCategoryId(null);
    setRange(null);
    setScope('month');
  };
  const onScope = (next: HistoryScope) => {
    setScope(next);
    if (next === 'range' && range === null) openRange();
  };
  const totalsLabel = filtered
    ? t('history.filteredTotal')
    : scope !== 'all'
      ? t('history.monthTotal')
      : t('history.allTotal');

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          {t('history.title')}
        </Text>
        <Text variant="label" color="textSecondary">
          {scope === 'all'
            ? t('history.allTime')
            : range && scope === 'range'
              ? formatRange(range, i18n.language === 'en' ? 'en-US' : 'tr-TR')
              : view?.monthLabel}
        </Text>
      </View>
      <View
        style={[styles.search, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}
      >
        <Search size={iconSize.md} color={theme.colors.textMuted} strokeWidth={iconStrokeWidth} />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('history.searchPlaceholder')}
          placeholderTextColor={theme.colors.textMuted}
          accessibilityLabel={t('history.search')}
          allowFontScaling={false}
          style={[inputTextStyle(scale), styles.searchInput, { color: theme.colors.textPrimary }]}
          testID="history-search"
          returnKeyType="search"
        />
      </View>
      <Segmented
        options={[
          { value: 'month', label: t('history.thisMonth') },
          { value: 'range', label: t('history.range') },
          { value: 'all', label: t('history.allTime') },
        ]}
        value={scope}
        onChange={onScope}
        testID="history-scope"
        accessibilityLabel={t('history.scope')}
      />
      {scope === 'range' ? (
        <Pressable
          onPress={openRange}
          accessibilityRole="button"
          accessibilityLabel={`${t('history.rangeTitle')}: ${range ? formatRange(range, i18n.language === 'en' ? 'en-US' : 'tr-TR') : t('history.rangeHint')}`}
          style={[styles.rangeChip, { backgroundColor: theme.colors.primarySoft }]}
          testID="history-range"
        >
          <CalendarRange size={iconSize.sm} color={theme.colors.primary} strokeWidth={iconStrokeWidth} />
          <Text variant="label" color="primary" style={styles.flex}>
            {range ? formatRange(range, i18n.language === 'en' ? 'en-US' : 'tr-TR') : t('history.rangeHint')}
          </Text>
          <Text variant="caption" color="primary">
            {t('history.rangeChange')}
          </Text>
        </Pressable>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {categories
          .filter((c) => c.archivedAt === null || c.id === categoryId)
          .map((c) => (
            <CategoryChip
              key={c.id}
              testID={`history-filter-${c.id}`}
              visual={visualOf(c)}
              label={c.name}
              selected={categoryId === c.id}
              onPress={() => setCategoryId((current) => (current === c.id ? null : c.id))}
            />
          ))}
      </ScrollView>
      {totals && totals.count > 0 ? (
        <View
          style={[styles.totals, { borderColor: theme.colors.border }]}
          testID="history-totals"
          accessible
          accessibilityLabel={`${totalsLabel}: ${formatMoney(totals.totalMinor, format)}, ${t('history.count', { count: totals.count })}`}
        >
          <View style={styles.flex}>
            <Text variant="caption" color="textSecondary">
              {totalsLabel}
            </Text>
            <Text variant="caption" color="textMuted">
              {t('history.count', { count: totals.count })}
            </Text>
          </View>
          <Text variant="amountS" testID="history-total">
            {formatMoney(totals.totalMinor, format)}
          </Text>
        </View>
      ) : null}
      {filtered ? (
        <Button
          label={t('history.clearFilters')}
          onPress={clearFilters}
          variant="ghost"
          size="medium"
          testID="history-clear"
        />
      ) : null}
    </View>
  );

  return (
    <>
      <SectionList
        testID="tab-history"
        style={[StyleSheet.absoluteFill, hidden ? styles.hidden : null]}
        aria-hidden={hidden || obscured}
        sections={sections}
        keyExtractor={(e) => e.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.content, { paddingTop: topPadding, paddingBottom: bottomPadding }]}
        scrollIndicatorInsets={{ bottom: bottomPadding - spacing.lg }}
        ListHeaderComponent={header}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader} accessibilityRole="header">
            <Text variant="label" color="textSecondary" style={styles.flex}>
              {section.title}
            </Text>
            {section.totalMinor === null ? null : (
              <Text variant="caption" color="textMuted" testID={`day-total-${section.date}`}>
                {t('history.dayTotal', { amount: formatMoney(section.totalMinor, format) })}
              </Text>
            )}
          </View>
        )}
        renderItem={({ item }) => {
          const category = categoryById.get(item.categoryId);
          return (
            <ExpenseRow
              expense={item}
              categoryName={category?.name ?? '—'}
              visual={categoryVisualOrFallback(category)}
              format={format}
              onPress={onPress}
              onDelete={onDelete}
              backdrop="background"
            />
          );
        }}
        ListEmptyComponent={
          failed ? (
            <ErrorState
              title={t('errors.generic')}
              actionLabel={t('error.retry')}
              onAction={retry}
              testID="history-error"
            />
          ) : loading ? (
            <LoadingState label={t('common.loading')} />
          ) : filtered ? (
            <EmptyState
              title={t('history.noResults')}
              actionLabel={t('history.clearFilters')}
              onAction={clearFilters}
              testID="history-no-results"
            />
          ) : (
            <EmptyState
              title={t('dashboard.emptyTitle')}
              body={t('dashboard.emptyBody')}
              testID="history-empty"
            />
          )
        }
        ListFooterComponent={
          failed && items.length > 0 ? (
            <Button
              label={t('error.retry')}
              onPress={retry}
              variant="ghost"
              size="medium"
              testID="history-retry"
            />
          ) : hasMore ? (
            <Button
              label={t('history.loadMore')}
              onPress={loadMore}
              variant="ghost"
              size="medium"
              testID="history-more"
            />
          ) : undefined
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        initialNumToRender={16}
        windowSize={9}
        keyboardShouldPersistTaps="handled"
      />
    </>
  );
}

const styles = StyleSheet.create({
  hidden: { display: 'none' },
  content: { paddingHorizontal: spacing.lg },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    minHeight: touchTarget + 4,
  },
  searchInput: { flex: 1, paddingVertical: spacing.sm },
  filters: { gap: spacing.sm, alignItems: 'center' },
  rangeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
  },
  totals: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
});
