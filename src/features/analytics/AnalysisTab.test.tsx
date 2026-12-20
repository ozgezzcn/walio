import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import { summarizeMonth } from '@/domain/calculations/budget';
import { moneyFormatFor } from '@/domain/calculations/formatMoney';
import type { CategoryId, ExpenseId, LocalDate, MonthKey } from '@/domain/models/budget';
import { summarizeHistory } from '@/data/repositories/expenseRepository';
import { openTestDb } from '@/data/testing/testDb';
import { ShellContext } from '@/features/app-shell/ShellContext';
import { useAppStore } from '@/store/appStore';
import { useSettingsStore } from '@/store/settingsStore';
import { ThemeProvider } from '@/theme/providers/ThemeProvider';

import { AnalysisTab } from './AnalysisTab';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));

const NOW = new Date(2026, 11, 15, 10);
const format = moneyFormatFor('tr', '₺', 2);
const openExpense = jest.fn();
const shell = { openExpense } as unknown as React.ContextType<typeof ShellContext>;
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const Providers = ({ children }: { children: ReactNode }) => (
  <GestureHandlerRootView>
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider>
        <ShellContext.Provider value={shell}>{children}</ShellContext.Provider>
      </ThemeProvider>
    </SafeAreaProvider>
  </GestureHandlerRootView>
);

const label = (testID: string) => screen.getByTestId(testID).props.accessibilityLabel as string;
const id = (name: string) => useAppStore.getState().categories.find((c) => c.name === name)?.id as CategoryId;
const add = (op: string, name: string, amountMinor: number, spentOn: string) =>
  useAppStore
    .getState()
    .addExpense(op, { amountMinor, categoryId: id(name), spentOn: spentOn as LocalDate }, NOW);
/** Spent this month as the dashboard computes it (summarizeMonth over the store's month). */
/** History's own total for December (SQL SUM over the same filters the History tab uses). */
const historyDecember = async () => {
  const db = useAppStore.getState().db;
  if (!db) throw new Error('no db');
  return (await summarizeHistory(db, { from: '2026-12-01' as LocalDate, to: '2026-12-31' as LocalDate }))
    .totalMinor;
};
const dashboardSpent = () => {
  const month = useAppStore.getState().month;
  return month?.plan ? summarizeMonth(month.plan, month.expenses).spentMinor : null;
};

beforeEach(async () => {
  openExpense.mockClear();
  useSettingsStore.setState({ reducedMotion: 'on', hapticsEnabled: false });
  const db = await openTestDb();
  await useAppStore.getState().boot(async () => db, NOW);
  await useAppStore.getState().finishOnboarding(
    {
      userName: null,
      currency: 'TRY',
      monthKey: '2026-12' as MonthKey,
      limitMinor: 4_000_000, // ₺40.000
      categories: [
        { id: 'm', name: 'Market', icon: 'shopping-cart', color: 'green', limitMinor: 800_000 },
        { id: 'u', name: 'Ulaşım', icon: 'bus-front', color: 'blue', limitMinor: 300_000 },
      ],
    },
    NOW,
  );
});

it('empty period: no charts, one add action', async () => {
  await render(<AnalysisTab format={format} active />, { wrapper: Providers });
  await waitFor(() => expect(screen.getByTestId('analysis-empty')).toBeTruthy());
  expect(screen.queryByTestId('analysis-trend')).toBeNull();
  await fireEvent.press(screen.getByText('Harcama ekle'));
  expect(openExpense).toHaveBeenCalledWith({ mode: 'create' });
});

it('R6 first month: average from the start day, no comparison with untracked days', async () => {
  await add('a', 'Market', 75_000, '2026-12-15');
  await render(<AnalysisTab format={format} active />, { wrapper: Providers });
  await waitFor(() => expect(label('analysis-total')).toBe('₺750,00'));
  expect(useAppStore.getState().settings?.firstPlanStartedOn).toBe('2026-12-15');
  expect(label('analysis-average')).toBe('Günlük ortalama: ₺750,00'); // 1 tracked day, not 15
  expect(label('analysis-change')).toMatch(/takip başlamadan önceydi/);
  expect(screen.getByTestId('forecast-not-enough')).toBeTruthy(); // < 3 tracked days
});

it('matches the dashboard and follows add → edit → move → delete, archive keeps history', async () => {
  await useAppStore.getState().updateSetting('firstPlanStartedOn', null); // pre-R6 install
  await add('n1', 'Market', 100_000, '2026-11-03'); // inside 1–15 Nov
  await add('n2', 'Market', 999_999, '2026-11-20'); // after 15 Nov: not comparable
  await add('d1', 'Market', 60_000, '2026-12-02');
  await add('d2', 'Ulaşım', 40_000, '2026-12-10');
  await render(<AnalysisTab format={format} active />, { wrapper: Providers });

  await waitFor(() => expect(label('analysis-total')).toBe('₺1.000,00'));
  expect(dashboardSpent()).toBe(100_000);
  expect(label('analysis-change')).toBe('Önceki dönemle aynı');
  expect(screen.getByTestId('analysis-previous')).toHaveTextContent(
    'Önceki dönem 1 Kas – 15 Kas 2026: ₺1.000,00',
  );
  expect(label('analysis-count')).toBe('Harcama sayısı: 2');

  const d2 = useAppStore.getState().month?.expenses.find((e) => e.amountMinor === 40_000)?.id as ExpenseId;
  await useAppStore
    .getState()
    .editExpense(
      d2,
      { amountMinor: 50_045, categoryId: id('Ulaşım'), spentOn: '2026-12-10' as LocalDate },
      NOW,
    );
  await waitFor(() => expect(label('analysis-total')).toBe('₺1.100,45'));
  expect(dashboardSpent()).toBe(110_045);
  expect(label('analysis-change')).toBe('Önceki döneme göre %10 daha fazla');
  expect(label(`distribution-row-${id('Market')}`)).toBe('Market, ₺600,00, 1 harcama · %54,5');

  await useAppStore
    .getState()
    .editExpense(
      d2,
      { amountMinor: 50_045, categoryId: id('Market'), spentOn: '2026-12-10' as LocalDate },
      NOW,
    );
  await waitFor(() =>
    expect(label(`distribution-row-${id('Market')}`)).toBe('Market, ₺1.100,45, 2 harcama · %100'),
  );
  expect(label('analysis-total')).toBe('₺1.100,45'); // same amount, only the category moved
  expect(await historyDecember()).toBe(110_045); // History (separate SQL sum) agrees

  // Moved into November: it leaves December everywhere, then comes back.
  const moveTo = (spentOn: string) =>
    useAppStore
      .getState()
      .editExpense(d2, { amountMinor: 50_045, categoryId: id('Market'), spentOn: spentOn as LocalDate }, NOW);
  await moveTo('2026-11-30');
  await waitFor(() => expect(label('analysis-total')).toBe('₺600,00'));
  expect(dashboardSpent()).toBe(60_000);
  expect(await historyDecember()).toBe(60_000);
  await moveTo('2026-12-10');
  await waitFor(() => expect(label('analysis-total')).toBe('₺1.100,45'));

  await useAppStore.getState().removeExpense(d2);
  await waitFor(() => expect(label('analysis-total')).toBe('₺600,00'));
  expect(dashboardSpent()).toBe(60_000);
  expect(await historyDecember()).toBe(60_000);
  expect(label('analysis-change')).toBe('Önceki döneme göre %40 daha az');
  await useAppStore.getState().undoRemove(d2); // undo restores it everywhere
  await waitFor(() => expect(label('analysis-total')).toBe('₺1.100,45'));
  expect(dashboardSpent()).toBe(110_045);
  expect(await historyDecember()).toBe(110_045);
  await useAppStore.getState().removeExpense(d2);
  await waitFor(() => expect(label('analysis-total')).toBe('₺600,00'));

  // Archived category: its expenses stay in the totals and the split.
  await add('d3', 'Ulaşım', 12_345, '2026-12-11');
  expect(await useAppStore.getState().removeCategory(id('Ulaşım'))).toBe('archived');
  await waitFor(() => expect(label('analysis-total')).toBe('₺723,45'));
  expect(label(`distribution-row-${id('Ulaşım')}`)).toBe('Ulaşım, ₺123,45, 1 harcama · %17');
  expect(dashboardSpent()).toBe(72_345);
  expect(await historyDecember()).toBe(72_345);
});

it('periods: last month and last three months update every number together', async () => {
  await useAppStore.getState().updateSetting('firstPlanStartedOn', null);
  await add('o1', 'Market', 10_000, '2026-10-01');
  await add('n1', 'Ulaşım', 25_050, '2026-11-30');
  await add('d1', 'Market', 5_000, '2026-12-14');
  await render(<AnalysisTab format={format} active />, { wrapper: Providers });
  await waitFor(() => expect(label('analysis-total')).toBe('₺50,00'));

  await fireEvent.press(screen.getByTestId('analysis-period-lastMonth'));
  await waitFor(() => expect(label('analysis-total')).toBe('₺250,50'));
  expect(label('analysis-average')).toBe('Günlük ortalama: ₺8,35'); // floor(25050 / 30) kuruş
  expect(screen.queryByTestId('analysis-forecast')).toBeNull(); // closed month: no estimate
  // November in full vs October in full (₺100 on 1 Oct): +150 %.
  expect(label('analysis-change')).toBe('Önceki döneme göre %150 daha fazla');
  await fireEvent.press(screen.getByTestId('analysis-period-last3Months'));
  await waitFor(() => expect(label('analysis-total')).toBe('₺400,50'));
  expect(label('analysis-count')).toBe('Harcama sayısı: 3');
  expect(screen.getByText('Haftalık')).toBeTruthy();
});
