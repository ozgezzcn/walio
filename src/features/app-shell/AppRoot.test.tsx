/**
 * Integration test of the real app on a real SQLite database (node:sqlite, in memory):
 * onboarding → dashboard → add expense → edit → delete + undo, all through the UI.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import { openTestDb } from '@/data/testing/testDb';
import { useAppStore } from '@/store/appStore';
import { useSettingsStore } from '@/store/settingsStore';
import { ThemeProvider } from '@/theme/providers/ThemeProvider';

import { AppRoot } from './AppRoot';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));

const NOW = new Date(2026, 11, 15, 10);
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function Providers({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={metrics}>
        <ThemeProvider>{children}</ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const press = async (testID: string) => {
  const element = screen.getByTestId(testID);
  await fireEvent(element, 'pressIn');
  await fireEvent(element, 'pressOut');
  await fireEvent.press(element);
};
const type = async (digits: string) => {
  for (const ch of digits) await press(`keypad-${ch === ',' ? 'decimal' : ch}`);
};
/** Create the plan, skip the success animation ("Geç"), then open the dashboard. */
const finishAndSkipSuccess = async () => {
  await press('onboarding-finish');
  await waitFor(() => screen.getByTestId('onboarding-success'));
  if (screen.queryByTestId('success-skip')) await press('success-skip');
  await waitFor(() => screen.getByTestId('success-continue'));
  await press('success-continue');
};
const hero = () => screen.getByTestId('hero-remaining').props.accessibilityLabel as string;

beforeEach(async () => {
  useSettingsStore.setState({ themePreference: 'light', reducedMotion: 'on', hapticsEnabled: false });
  const db = await openTestDb();
  await useAppStore.getState().boot(async () => db, NOW);
});

it('onboards and runs the expense lifecycle on a real database', async () => {
  await render(<AppRoot />, { wrapper: Providers });

  await waitFor(() => screen.getByTestId('onboarding-welcome'));
  expect(screen.getByTestId('currency-TRY').props.accessibilityState.checked).toBe(true); // name + currency live here
  await press('onboarding-next');
  await type('40000');
  await press('onboarding-next');
  // Phase 9.6.2: eight starters are preselected for a new user.
  expect(screen.getByTestId('selected-count')).toHaveTextContent('8 kategori seçildi');
  await press('onboarding-next');

  await press('alloc-market');
  await type('8000');
  await press('amount-sheet-save');
  await waitFor(() => expect(screen.getByTestId('alloc-amount-market')).toHaveTextContent('₺8.000,00'));
  // V4: an amount above the free room is never silently rebalanced: the over state blocks "create".
  await press('alloc-food');
  await type('33000');
  await press('amount-sheet-save');
  await waitFor(() => expect(screen.getByTestId('alloc-status-over')).toHaveTextContent(/₺1\.000,00/));
  expect(screen.getByTestId('onboarding-finish').props.accessibilityState.disabled).toBe(true);
  await press('alloc-food');
  for (let i = 0; i < 8; i += 1) await press('keypad-backspace');
  await type('0');
  await press('amount-sheet-save');

  expect(screen.getByTestId('alloc-unallocated').props.accessibilityLabel).toBe('₺32.000,00');
  await finishAndSkipSuccess();

  await waitFor(() => expect(hero()).toBe('₺40.000,00'));
  // R6: the first budget records its start day.
  expect(useAppStore.getState().settings?.firstPlanStartedOn).toBe('2026-12-15');

  // Add 750 to Market
  await press('nav-add');
  await type('750');
  const market = useAppStore.getState().categories.find((c) => c.name === 'Market');
  await press(`chip-${market?.id}`);
  expect(screen.getByTestId('preview-month')).toBeTruthy();
  await press('save-expense');
  await waitFor(() => expect(hero()).toBe('₺39.250,00'));

  // Edit it to 1.000 from the recent list
  const expense = useAppStore.getState().month?.expenses[0];
  await press(`expense-row-${expense?.id}`);
  await waitFor(() => expect(screen.getByTestId('amount-display')).toHaveTextContent('₺750'));
  await press('keypad-backspace');
  await press('keypad-backspace');
  await press('keypad-backspace');
  await type('1000');
  await press('save-expense');
  await waitFor(() => expect(hero()).toBe('₺39.000,00'));

  // Delete (two-step confirm), then undo from the snackbar
  await press(`expense-row-${expense?.id}`);
  await press('delete-expense');
  expect(useAppStore.getState().month?.expenses).toHaveLength(1); // first tap only arms the delete
  await press('delete-expense-confirm');
  await waitFor(() => expect(hero()).toBe('₺40.000,00'));
  await act(async () => {
    await fireEvent.press(screen.getByTestId('snackbar-action'));
  });
  await waitFor(() => expect(hero()).toBe('₺39.000,00'));
  // A whole user journey through real SQLite: well above Jest's 5 s default under parallel load.
}, 30_000);

/** Walks to the allocation step with the default eight categories and a 20.000 limit. */
async function toAllocation() {
  await render(<AppRoot />, { wrapper: Providers });
  await waitFor(() => screen.getByTestId('onboarding-welcome'));
  await press('onboarding-next');
  await type('20000');
  await press('onboarding-next');
  await press('onboarding-next');
  await waitFor(() => screen.getByTestId('onboarding-finish'));
}

it('a failed save keeps every input, shows the error and the retry creates exactly one budget', async () => {
  const real = useAppStore.getState().finishOnboarding;
  const finish = jest.fn(real).mockRejectedValueOnce(new Error('disk full'));
  useAppStore.setState({ finishOnboarding: finish });
  await toAllocation();
  await press('alloc-market');
  await type('5000');
  await press('amount-sheet-save');

  await press('onboarding-finish');
  await waitFor(() => screen.getByTestId('onboarding-error'));
  expect(screen.queryByTestId('onboarding-success')).toBeNull();
  expect(useAppStore.getState().settings?.onboardingCompletedAt ?? null).toBeNull();
  expect(screen.getByTestId('alloc-amount-market')).toHaveTextContent('₺5.000,00');

  await finishAndSkipSuccess();
  await waitFor(() => expect(hero()).toBe('₺20.000,00'));
  expect(finish).toHaveBeenCalledTimes(2);
  expect(useAppStore.getState().categories.filter((c) => c.archivedAt === null)).toHaveLength(8);
}, 30_000);

it('a double tap on create saves once; the success screen leads to the dashboard', async () => {
  const real = useAppStore.getState().finishOnboarding;
  const finish = jest.fn(real);
  useAppStore.setState({ finishOnboarding: finish });
  await toAllocation();
  const button = screen.getByTestId('onboarding-finish');
  await act(async () => {
    fireEvent.press(button);
    fireEvent.press(button);
  });
  await waitFor(() => screen.getByTestId('onboarding-success'));
  expect(finish).toHaveBeenCalledTimes(1);
  // Without a skip the animation settles by itself (~1.25 s).
  await waitFor(() => expect(screen.getByTestId('success-title')).toHaveTextContent('Bütçen hazır!'), {
    timeout: 3000,
  });
  await press('success-continue');
  await waitFor(() => expect(hero()).toBe('₺20.000,00'));
  expect(useAppStore.getState().onboardingSuccess).toBeNull();
}, 30_000);

it('default eight-category onboarding lands on a consistent dashboard that updates live', async () => {
  await toAllocation(); // 20.000, the eight preselected starters
  await press('alloc-suggest');
  await press('alloc-preview-apply');
  await finishAndSkipSuccess();
  await waitFor(() => expect(hero()).toBe('₺20.000,00'));

  const state = useAppStore.getState();
  expect(state.categories.filter((c) => c.archivedAt === null)).toHaveLength(8);
  const plan = state.month?.plan;
  const allocated = plan?.categoryBudgets.reduce((sum, b) => sum + b.limitMinor, 0) ?? 0;
  expect(allocated).toBeLessThanOrEqual(2_000_000); // V4
  // Four attention-sorted rows on the dashboard; the rest one tap away.
  expect(screen.getAllByTestId(/^category-row-/, { includeHiddenElements: true })).toHaveLength(4);
  expect(screen.getByTestId('categories-see-all')).toHaveTextContent('Tüm kategoriler (8)');
  if (allocated < 2_000_000) expect(screen.getByTestId('dashboard-unallocated')).toBeTruthy();
  // No expense yet: empty state with a direct "add" action, no pace claim.
  expect(screen.getByTestId('recent-empty')).toBeTruthy();
  expect(screen.queryByTestId(/^hero-pace-/)).toBeNull();

  await press('recent-empty-action');
  await type('750');
  const market = useAppStore.getState().categories.find((c) => c.name === 'Market');
  await press(`chip-${market?.id}`);
  await press('save-expense');
  await waitFor(() => expect(hero()).toBe('₺19.250,00'));
  // 15 Dec: 17 days left including today → floor(19.250 / 17) = 1.132,35.
  expect(screen.getByTestId('hero-daily').props.accessibilityLabel).toBe('₺1.132,35');
  expect(screen.getByTestId('hero-spent').props.accessibilityLabel).toBe('₺750,00');
  const marketLimit = plan?.categoryBudgets.find((b) => b.categoryId === market?.id)?.limitMinor ?? 0;
  expect(screen.getByTestId(`category-remaining-${market?.id}`).props.accessibilityLabel).toBe(
    `₺${((marketLimit - 75_000) / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2 })}`,
  );
  expect(screen.queryByTestId('recent-empty')).toBeNull();
  expect(screen.getByTestId('see-all')).toBeTruthy();
}, 30_000);

/** Phase 9.8/9.9 acceptance: 40.000 / Market 8.000 / Ulaşım 3.000 through the real UI and SQLite. */
it('add → edit → move category → delete keeps month and category balances exact, and persists', async () => {
  await render(<AppRoot />, { wrapper: Providers });
  await waitFor(() => screen.getByTestId('onboarding-welcome'));
  await press('onboarding-next');
  await type('40000');
  await press('onboarding-next');
  await press('onboarding-next');
  for (const [key, amount] of [
    ['market', '8000'],
    ['transport', '3000'],
  ] as const) {
    await press(`alloc-${key}`);
    await type(amount);
    await press('amount-sheet-save');
  }
  await finishAndSkipSuccess();
  await waitFor(() => expect(hero()).toBe('₺40.000,00'));

  const state = () => useAppStore.getState();
  const idOf = (name: string) => state().categories.find((c) => c.name === name)?.id ?? '';
  const market = idOf('Market');
  const transport = idOf('Ulaşım');
  const remainingOf = (id: string) => {
    const plan = state().month?.plan;
    const spent = (state().month?.expenses ?? [])
      .filter((e) => e.categoryId === id)
      .reduce((a, e) => a + e.amountMinor, 0);
    return (plan?.categoryBudgets.find((b) => b.categoryId === id)?.limitMinor ?? 0) - spent;
  };
  const line = (id: string) => screen.getByTestId(id).props.accessibilityLabel as string;

  // 1. Add 750 to Market — preview first, then the saved truth; a double tap saves once.
  await press('nav-add');
  await type('750');
  await press(`chip-${market}`);
  expect(screen.getByTestId('preview-delta')).toHaveTextContent('Bu işlem: ₺750,00');
  expect(line('preview-month')).toBe('Aylık kalan: ₺40.000,00 iken ₺39.250,00 olacak');
  expect(line('preview-category')).toBe('Market kalan: ₺8.000,00 iken ₺7.250,00 olacak');
  await act(async () => {
    fireEvent.press(screen.getByTestId('save-expense'));
    fireEvent.press(screen.getByTestId('save-expense'));
  });
  await waitFor(() => expect(hero()).toBe('₺39.250,00'));
  expect(state().month?.expenses).toHaveLength(1);
  expect(remainingOf(market)).toBe(725_000);
  const expenseId = state().month?.expenses[0]?.id ?? '';
  await waitFor(() => expect(screen.queryByTestId('expense-sheet')).toBeNull(), { timeout: 3_000 });

  // 2. Edit 750 → 1.000: current remaining + old − new (7.250 + 750 − 1.000 = 7.000), never −750 twice.
  await press(`expense-row-${expenseId}`);
  await waitFor(() => expect(screen.getByTestId('amount-display')).toHaveTextContent('₺750'));
  for (let i = 0; i < 3; i += 1) await press('keypad-backspace');
  await type('1000');
  expect(screen.getByTestId('preview-delta')).toHaveTextContent('Fark: +₺250,00');
  expect(line('preview-month')).toBe('Aylık kalan: ₺39.250,00 iken ₺39.000,00 olacak');
  expect(line('preview-category')).toBe('Market kalan: ₺7.250,00 iken ₺7.000,00 olacak');
  await press('save-expense');
  await waitFor(() => expect(hero()).toBe('₺39.000,00'));
  expect(remainingOf(market)).toBe(700_000);
  await waitFor(() => expect(screen.queryByTestId('expense-sheet')).toBeNull(), { timeout: 3_000 });

  // 3. Same amount, Market → Ulaşım: month unchanged, Market restored, Ulaşım charged.
  await press(`expense-row-${expenseId}`);
  await press(`chip-${transport}`);
  expect(screen.getByTestId('preview-delta')).toHaveTextContent('Aylık toplam değişmiyor');
  expect(line('preview-month')).toBe('Aylık kalan: ₺39.000,00 iken ₺39.000,00 olacak');
  expect(line('preview-category')).toBe('Ulaşım kalan: ₺3.000,00 iken ₺2.000,00 olacak');
  expect(line('preview-previous-category')).toBe('Market kalan: ₺7.000,00 iken ₺8.000,00 olacak');
  await press('save-expense');
  await waitFor(() => expect(remainingOf(transport)).toBe(200_000));
  expect(remainingOf(market)).toBe(800_000);
  await waitFor(() => expect(screen.queryByTestId('expense-sheet')).toBeNull(), { timeout: 3_000 });
  expect(hero()).toBe('₺39.000,00');

  // 4. Delete (confirmed): everything back to the plan.
  await press(`expense-row-${expenseId}`);
  await press('delete-expense');
  await press('delete-expense-confirm');
  await waitFor(() => expect(hero()).toBe('₺40.000,00'));
  expect(remainingOf(market)).toBe(800_000);
  expect(remainingOf(transport)).toBe(300_000);
  // A second delete of the same expense changes nothing (idempotent).
  await act(async () => {
    await state().removeExpense(expenseId as never);
  });
  expect(hero()).toBe('₺40.000,00');

  // Reopen: a fresh boot on the same database shows the same truth.
  const db = state().db;
  await act(async () => {
    await state().addExpense('persist-1', {
      amountMinor: 12_345 as never,
      categoryId: market as never,
      spentOn: '2026-12-15' as never,
      note: 'Kuruşlu',
    });
  });
  await waitFor(() => expect(hero()).toBe('₺39.876,55'));
  await act(async () => {
    await state().boot(async () => db as never, NOW);
  });
  expect(state().month?.expenses.map((e) => e.amountMinor)).toEqual([12_345]);
  expect(remainingOf(market)).toBe(800_000 - 12_345);
}, 60_000);
