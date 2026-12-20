import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { addMonths, toMonthKey } from '@/domain/calculations/calendar';
import type { MoneyFormat } from '@/domain/calculations/formatMoney';
import type { CategoryId, ExpenseRecord } from '@/domain/models/budget';
import { categoryVisualOrFallback, formatMonthLabel, useMonthView } from '@/features/app-shell/useMonthView';
import { useShell } from '@/features/app-shell/ShellContext';
import { ExpenseRow } from '@/features/expenses/components/ExpenseRow';
import { useAppStore } from '@/store/appStore';
import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { radius, spacing } from '@/theme/tokens/layout';
import { rowEnter, rowExit, rowLayout, sectionEntrance } from '@/ui/animations/motion';
import { Button } from '@/ui/components/Button';
import { EmptyState } from '@/ui/feedback/StateView';
import { Text } from '@/ui/typography/Text';

import { AppHeader } from './components/AppHeader';
import { BudgetHero } from './components/BudgetHero';
import { CategoriesCard } from './components/CategoriesCard';
import { NoPlanCard } from './components/NoPlanCard';

/** Rows on the dashboard (attention-sorted, DA-5); the rest are one tap away in Bütçe. */
const DASHBOARD_CATEGORY_ROWS = 4;

const RECENT_COUNT = 5;

/**
 * Section entrances play on the first dashboard visit of the session only; afterwards values
 * update in place (rolling amounts, sliding bars) and nothing replays on tab or month changes.
 */
let entrancePlayed = false;

/** Dashboard of the selected month, from SQLite data. */
export function DashboardTab({ format }: { format: MoneyFormat }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { t, i18n } = useTranslation();
  const shell = useShell();
  const view = useMonthView();
  const today = useAppStore((s) => s.today);
  const userName = useAppStore((s) => s.settings?.userName ?? null);
  const selectMonth = useAppStore((s) => s.selectMonth);
  const copyPlanFrom = useAppStore((s) => s.copyPlanFrom);
  const setLimitForNewPlan = useAppStore((s) => s.createPlanForSelectedMonth);
  const [copying, setCopying] = useState(false);
  const [animateEntrance] = useState(() => !entrancePlayed);
  useEffect(() => {
    entrancePlayed = true;
  }, []);

  const openExpense = useCallback(
    (expense: ExpenseRecord) => shell.openExpense({ mode: 'edit', expense }),
    [shell],
  );
  const openCategory = useCallback(
    (id: CategoryId) => router.push({ pathname: '/category/[id]', params: { id } }),
    [],
  );

  const recent = useMemo(() => view?.expenses.slice(0, RECENT_COUNT) ?? [], [view?.expenses]);
  const goToMonth = (key: Parameters<typeof selectMonth>[0]) => {
    selectMonth(key).catch(() => shell.showSnack(t('errors.generic')));
  };

  if (!view) return null;
  const currentKey = toMonthKey(today);

  return (
    <View style={styles.stack}>
      <AppHeader
        title={userName ? t('dashboard.greetingShort', { name: userName }) : t('app.wordmark')}
        monthLabel={view.monthLabel}
        isCurrentMonth={view.monthKey === currentKey}
        onPrevMonth={() => goToMonth(addMonths(view.monthKey, -1))}
        onNextMonth={() => goToMonth(addMonths(view.monthKey, 1))}
        onThisMonth={() => goToMonth(currentKey)}
        onOpenSettings={() => router.push('/settings')}
        animateEntrance={animateEntrance}
      />

      {view.hasPlan ? (
        <>
          <BudgetHero
            summary={view.summary}
            dailyAvailableMinor={view.dailyMinor}
            daysLeft={view.daysLeft}
            format={format}
            delayMs={shell.valueDelay}
            period={view.period}
            pace={view.pace}
            animateEntrance={animateEntrance}
          />
          {view.rows.length > 0 ? (
            <CategoriesCard
              rows={view.rows}
              format={format}
              delayMs={shell.valueDelay}
              onPressCategory={openCategory}
              maxRows={DASHBOARD_CATEGORY_ROWS}
              onSeeAll={() => shell.selectTab('budget')}
              // G: the unallocated share is a planning gap, not spendable money. Once the month is
              // used up it would read like an extra balance, so it is only shown while money is left.
              unallocatedMinor={view.summary.remainingMinor > 0 ? view.summary.unallocatedMinor : 0}
              animateEntrance={animateEntrance}
            />
          ) : null}
        </>
      ) : (
        <NoPlanCard
          copyLabel={
            view.copySource
              ? t('dashboard.copyPlan', { month: formatMonthLabel(view.copySource, i18n.language) })
              : null
          }
          busy={copying}
          readOnly={view.period === 'past'}
          onCopy={() => {
            if (!view.copySource) return;
            setCopying(true);
            copyPlanFrom(view.copySource)
              .catch(() => shell.showSnack(t('errors.generic')))
              .finally(() => setCopying(false));
          }}
          onCreate={() =>
            shell.openAmount({
              title: t('budgetEdit.createPlanTitle'),
              subtitle: view.monthLabel,
              initialMinor: 0,
              onSubmit: (amount) => setLimitForNewPlan(amount),
            })
          }
        />
      )}

      <Animated.View
        entering={animateEntrance ? sectionEntrance(3, reduced) : undefined}
        style={[
          styles.card,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          theme.elevation.e1,
        ]}
        testID="recent-expenses"
      >
        <View style={styles.cardHeader}>
          <Text variant="headline" accessibilityRole="header">
            {t('dashboard.recent')}
          </Text>
          {view.expenses.length > 0 ? (
            // The ghost button's own padding would push its label off the card's right edge.
            <View style={styles.headerAction}>
              <Button
                label={t('dashboard.seeAll')}
                onPress={() => shell.selectTab('history')}
                variant="ghost"
                size="medium"
                testID="see-all"
              />
            </View>
          ) : null}
        </View>
        {recent.length === 0 ? (
          <EmptyState
            title={t('dashboard.emptyTitle')}
            body={view.period === 'past' ? t('dashboard.emptyBodyPast') : t('dashboard.emptyBodyCurrent')}
            // Past months are read-only (no new expenses there from the dashboard).
            actionLabel={view.period === 'past' ? undefined : t('dashboard.emptyCta')}
            onAction={view.period === 'past' ? undefined : () => shell.openExpense({ mode: 'create' })}
            testID="recent-empty"
          />
        ) : (
          // Rows already there on first show (or after a month switch) don't animate; a new
          // expense fades in and the others slide down; a removed one fades out.
          <LayoutAnimationConfig key={view.monthKey} skipEntering>
            {recent.map((e) => {
              const category = view.categoryById.get(e.categoryId);
              return (
                <Animated.View
                  key={e.id}
                  entering={rowEnter(reduced)}
                  exiting={rowExit(reduced)}
                  layout={rowLayout(reduced)}
                >
                  <ExpenseRow
                    key={e.id}
                    expense={e}
                    categoryName={category?.name ?? '—'}
                    visual={categoryVisualOrFallback(category)}
                    dateLabel={shortDate(e.spentOn, i18n.language)}
                    format={format}
                    onPress={openExpense}
                  />
                </Animated.View>
              );
            })}
          </LayoutAnimationConfig>
        )}
      </Animated.View>
    </View>
  );
}

export function shortDate(date: string, language: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'tr-TR', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1));
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  headerAction: { marginRight: -spacing.md },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
});
