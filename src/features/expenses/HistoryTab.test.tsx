import { render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import { moneyFormatFor } from '@/domain/calculations/formatMoney';
import type { CategoryId, LocalDate, MonthKey } from '@/domain/models/budget';
import { openTestDb } from '@/data/testing/testDb';
import { ShellContext } from '@/features/app-shell/ShellContext';
import { useAppStore } from '@/store/appStore';
import { useSettingsStore } from '@/store/settingsStore';
import { ThemeProvider } from '@/theme/providers/ThemeProvider';

import { HistoryTab } from './HistoryTab';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));

const NOW = new Date(2026, 11, 15, 10);
const format = moneyFormatFor('tr', '₺', 2);
const shell = { openExpense: jest.fn(), showSnack: jest.fn() } as unknown as React.ContextType<
  typeof ShellContext
>;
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

async function addOnDay(count: number, spentOn: string) {
  const categoryId = useAppStore.getState().categories[0]?.id as CategoryId;
  for (let i = 0; i < count; i += 1) {
    await useAppStore
      .getState()
      .addExpense(
        `${spentOn}-${i}`,
        { amountMinor: 100 as never, categoryId, spentOn: spentOn as LocalDate },
        NOW,
      );
  }
}

beforeEach(async () => {
  useSettingsStore.setState({ reducedMotion: 'on', hapticsEnabled: false });
  const db = await openTestDb();
  await useAppStore.getState().boot(async () => db, NOW);
  await useAppStore.getState().finishOnboarding(
    {
      userName: null,
      currency: 'TRY',
      monthKey: '2026-12' as MonthKey,
      limitMinor: 4_000_000,
      categories: [{ id: 'm', name: 'Market', icon: 'shopping-cart', color: 'green', limitMinor: 800_000 }],
    },
    NOW,
  );
});

const renderHistory = () =>
  render(<HistoryTab format={format} bottomPadding={0} topPadding={0} hidden={false} />, {
    wrapper: Providers,
  });

it('a day fully on the loaded page shows its exact total', async () => {
  await addOnDay(3, '2026-12-15');
  await renderHistory();
  await waitFor(() => expect(screen.getByTestId('day-total-2026-12-15')).toHaveTextContent('Toplam ₺3,00'));
});

it('a day that continues on the next page shows no partial total; the overall total stays exact', async () => {
  await addOnDay(41, '2026-12-15'); // one page holds 40 rows
  await renderHistory();
  await waitFor(() => expect(screen.getByTestId('history-total')).toHaveTextContent('₺41,00'));
  expect(screen.queryByTestId('day-total-2026-12-15')).toBeNull(); // never "₺40,00"
});
