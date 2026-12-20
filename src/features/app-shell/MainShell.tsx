import ChartPie from 'lucide-react-native/icons/chart-pie';
import History from 'lucide-react-native/icons/rotate-ccw-clock';
import House from 'lucide-react-native/icons/house';
import Wallet from 'lucide-react-native/icons/wallet';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AnalysisTab } from '@/features/analytics/AnalysisTab';
import { AmountSheet } from '@/features/budget/components/AmountSheet';
import { CategoryEditorSheet } from '@/features/budget/components/CategoryEditorSheet';
import { BudgetTab } from '@/features/budget/BudgetTab';
import { DashboardTab } from '@/features/dashboard/DashboardTab';
import { DateRangeSheet } from '@/features/expenses/components/DateRangeSheet';
import { PwaNotice } from '@/features/pwa/PwaNotice';
import { ExpenseSheet, type ExpenseRequest } from '@/features/expenses/ExpenseSheet';
import { toLocalDate } from '@/domain/calculations/calendar';
import { HistoryTab } from '@/features/expenses/HistoryTab';
import { useMoneyFormat } from '@/hooks/useMoneyFormat';
import { useAppStore } from '@/store/appStore';
import { useCategories } from '@/hooks/useCategories';
import { spacing } from '@/theme/tokens/layout';
import { duration } from '@/theme/tokens/motion';
import { Snackbar } from '@/ui/feedback/Snackbar';
import { BOTTOM_NAV_ADD_OVERHANG, BOTTOM_NAV_HEIGHT, BottomNav, type NavItem } from '@/ui/layout/BottomNav';
import { haptics } from '@/utils/haptics';

import {
  ShellContext,
  type AmountRequest,
  type CategoryEditorRequest,
  type DateRangeRequest,
  type Shell,
  type TabKey,
} from './ShellContext';

const SCROLL_TABS: readonly TabKey[] = ['summary', 'budget', 'analysis'];

type Snack = { id: number; message: string; undo?: () => void };

/**
 * The real app (after onboarding): four tabs kept mounted (no entrance replays, scroll kept),
 * the + action, and every sheet. Sheets get a fresh `key` per open so drafts never leak between
 * different expenses; a create draft survives a dismiss (D-038) until it is saved.
 */
export function MainShell() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const currency = useAppStore((s) => s.settings?.currency ?? 'TRY');
  const format = useMoneyFormat(currency);
  const [tab, setTab] = useState<TabKey>('summary');
  const [valueDelay, setValueDelay] = useState(0);
  const scrollRefs = useRef<Partial<Record<TabKey, ScrollViewInstance | null>>>({});

  const [expense, setExpense] = useState<{ key: number; request: ExpenseRequest; visible: boolean }>({
    key: 0,
    request: { mode: 'create' },
    visible: false,
  });
  const createSaved = useRef(false);
  const [amount, setAmount] = useState<{ key: number; request: AmountRequest | null; visible: boolean }>({
    key: 0,
    request: null,
    visible: false,
  });
  const [editor, setEditor] = useState<{
    key: number;
    request: CategoryEditorRequest | null;
    visible: boolean;
  }>({
    key: 0,
    request: null,
    visible: false,
  });
  const [range, setRange] = useState<{ key: number; request: DateRangeRequest | null; visible: boolean }>({
    key: 0,
    request: null,
    visible: false,
  });
  const today = useAppStore((s) => s.today);
  const [snack, setSnack] = useState<Snack | null>(null);
  const categories = useCategories();

  const openExpense = useCallback((request: ExpenseRequest) => {
    haptics.impact();
    setValueDelay(0);
    setExpense((current) => {
      // Re-open of an unsaved create keeps its draft (same key); anything else starts fresh.
      const keepDraft =
        request.mode === 'create' &&
        current.request.mode === 'create' &&
        !createSaved.current &&
        request.categoryId === undefined;
      createSaved.current = false;
      return { key: keepDraft ? current.key : current.key + 1, request, visible: true };
    });
  }, []);

  const showSnack = useCallback((message: string, undo?: () => void) => {
    setSnack((current) => ({ id: (current?.id ?? 0) + 1, message, undo }));
  }, []);

  // The current tab is read through a ref so `selectTab` (and the shell context) stays stable
  // across tab switches: consumers and their memoized rows do not re-render on every switch.
  const tabRef = useRef(tab);
  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);
  const selectTab = useCallback((key: TabKey) => {
    haptics.selection();
    if (key === tabRef.current) scrollRefs.current[key]?.scrollTo({ y: 0, animated: true });
    setTab(key);
  }, []);

  const shell = useMemo<Shell>(
    () => ({
      openExpense,
      openAmount: (request) => setAmount((c) => ({ key: c.key + 1, request, visible: true })),
      openCategoryEditor: (request) => setEditor((c) => ({ key: c.key + 1, request, visible: true })),
      openDateRange: (request) => setRange((c) => ({ key: c.key + 1, request, visible: true })),
      showSnack,
      selectTab,
      valueDelay,
    }),
    [openExpense, selectTab, showSnack, valueDelay],
  );

  const navItems = useMemo(
    () =>
      [
        { key: 'summary', label: t('nav.summary'), icon: House },
        { key: 'budget', label: t('nav.budget'), icon: Wallet },
        { key: 'analysis', label: t('nav.analysis'), icon: ChartPie },
        { key: 'history', label: t('nav.history'), icon: History },
      ] as const satisfies readonly NavItem<TabKey>[],
    [t],
  );

  const sheetOpen = expense.visible || amount.visible || editor.visible || range.visible;
  const navSpace = BOTTOM_NAV_HEIGHT + BOTTOM_NAV_ADD_OVERHANG + Math.max(insets.bottom, spacing.md);
  const bottomPadding = navSpace + spacing.lg;
  const undoRemove = useAppStore((s) => s.undoRemove);
  const editing = editor.request?.category ?? null;

  return (
    <ShellContext.Provider value={shell}>
      <View style={styles.root}>
        {SCROLL_TABS.map((key) => (
          <ScrollView
            key={key}
            ref={(node) => {
              scrollRefs.current[key] = node;
            }}
            testID={`tab-${key}`}
            style={[StyleSheet.absoluteFill, key === tab ? null : styles.hidden]}
            aria-hidden={key !== tab || sheetOpen}
            scrollIndicatorInsets={{ bottom: bottomPadding - spacing.lg }}
            contentContainerStyle={[
              styles.content,
              { paddingTop: insets.top + spacing.md, paddingBottom: bottomPadding },
            ]}
            keyboardShouldPersistTaps="handled"
          >
            {key === 'summary' ? <DashboardTab format={format} /> : null}
            {key === 'budget' ? <BudgetTab format={format} /> : null}
            {key === 'analysis' ? <AnalysisTab format={format} active={tab === 'analysis'} /> : null}
          </ScrollView>
        ))}
        <HistoryTab
          format={format}
          hidden={tab !== 'history'}
          obscured={sheetOpen}
          topPadding={insets.top + spacing.md}
          bottomPadding={bottomPadding}
        />

        <View style={styles.navLayer} aria-hidden={sheetOpen}>
          <BottomNav
            items={navItems}
            active={tab}
            onSelect={selectTab}
            onAdd={() => openExpense({ mode: 'create' })}
            addLabel={t('nav.add')}
            accessibilityLabel={t('nav.label')}
            bottomInset={insets.bottom}
          />
        </View>

        <PwaNotice bottomOffset={navSpace + spacing.sm} busy={sheetOpen || snack !== null} />

        {snack ? (
          <Snackbar
            id={snack.id}
            message={snack.message}
            actionLabel={snack.undo ? t('common.undo') : undefined}
            onAction={snack.undo}
            onDismiss={() => setSnack(null)}
            bottomOffset={navSpace + spacing.sm}
          />
        ) : null}

        <ExpenseSheet
          key={`expense-${expense.key}`}
          visible={expense.visible}
          request={expense.request}
          format={format}
          onClose={() => setExpense((c) => ({ ...c, visible: false }))}
          onSaved={() => {
            createSaved.current = true;
            setValueDelay(duration.afterSaveDelay);
          }}
          onDeleted={(id) =>
            showSnack(t('expense.deleted'), () => undoRemove(id).catch(() => showSnack(t('errors.generic'))))
          }
        />
        {amount.request ? (
          <AmountSheet
            key={`amount-${amount.key}`}
            visible={amount.visible}
            format={format}
            {...amount.request}
            onClose={() => setAmount((c) => ({ ...c, visible: false }))}
          />
        ) : null}
        {editor.request ? (
          <CategoryEditorSheet
            key={`editor-${editor.key}`}
            visible={editor.visible}
            category={editing}
            takenNames={categories
              .filter((c) => c.archivedAt === null && c.id !== editing?.id)
              .map((c) => c.name)}
            onSubmit={editor.request.onSubmit}
            onRemove={editor.request.onRemove}
            onClose={() => setEditor((c) => ({ ...c, visible: false }))}
          />
        ) : null}
        {range.request ? (
          <DateRangeSheet
            key={`range-${range.key}`}
            visible={range.visible}
            initial={range.request.initial}
            today={toLocalDate(today)}
            onApply={range.request.onApply}
            onClose={(applied) => {
              setRange((c) => ({ ...c, visible: false }));
              if (!applied) range.request?.onDismiss();
            }}
          />
        ) : null}
      </View>
    </ShellContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hidden: { display: 'none' },
  navLayer: { ...StyleSheet.absoluteFill, pointerEvents: 'box-none' },
  content: { paddingHorizontal: spacing.lg, gap: spacing.lg },
});
