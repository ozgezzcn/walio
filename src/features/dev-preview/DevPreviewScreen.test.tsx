import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import { toMinor } from '@/domain/models/money';
import { useSettingsStore } from '@/store/settingsStore';
import { ThemeProvider, useTheme } from '@/theme/providers/ThemeProvider';

import { DevPreviewScreen } from './DevPreviewScreen';
import { PREVIEW_CATEGORY_IDS } from './mockData';
import { usePreviewStore } from './previewStore';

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

function ThemeName() {
  return <Text>{useTheme().name}</Text>;
}

beforeEach(() => {
  jest.useFakeTimers();
  usePreviewStore.getState().reset();
  useSettingsStore.setState({ themePreference: 'light', reducedMotion: 'on', hapticsEnabled: true });
});

afterEach(() => {
  // Drop this test's pending animation/snackbar timers so none can fire into the next test.
  jest.clearAllTimers();
  jest.useRealTimers();
});

/** A full tap: keypad keys act on press-in, other controls on press. */
const press = async (testID: string) => {
  const element = screen.getByTestId(testID);
  await fireEvent(element, 'pressIn');
  await fireEvent(element, 'pressOut');
  await fireEvent.press(element);
};
const pressAll = async (ids: string[]) => {
  for (const id of ids) await press(id);
};

describe('DevPreviewScreen quick expense flow', () => {
  it('shows the seeded totals with final values available to screen readers', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    expect(screen.getByTestId('hero-remaining').props.accessibilityLabel).toBe('₺19.240,00');
    expect(
      screen.getByTestId(`category-remaining-${PREVIEW_CATEGORY_IDS.market}`).props.accessibilityLabel,
    ).toBe('₺4.750,00');
  });

  it('previews and saves a 750 TL market expense, updating both remaining amounts at once', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    await press('nav-add');
    await pressAll(['keypad-7', 'keypad-5', 'keypad-0']);
    expect(screen.getByTestId('amount-display')).toHaveTextContent('₺750');
    expect(screen.getByTestId('save-expense')).toBeDisabled();

    await press(`chip-${PREVIEW_CATEGORY_IDS.market}`);
    expect(screen.getByTestId('preview-month').props.accessibilityLabel).toContain('₺18.490,00');
    expect(screen.getByTestId('preview-category').props.accessibilityLabel).toContain('₺4.000,00');

    // Double tap: the second press must not add another expense.
    await press('save-expense');
    await press('save-expense');
    expect(usePreviewStore.getState().expenses).toHaveLength(12);
    // The dashboard behind the open sheet is hidden from screen readers (modal), yet already
    // holds the new truth; the animation only displays it.
    const hidden = { includeHiddenElements: true };
    expect(screen.queryByTestId('hero-remaining')).toBeNull();
    expect(screen.getByTestId('hero-remaining', hidden).props.accessibilityLabel).toBe('₺18.490,00');
    expect(
      screen.getByTestId(`category-remaining-${PREVIEW_CATEGORY_IDS.market}`, hidden).props
        .accessibilityLabel,
    ).toBe('₺4.000,00');
    // The saved expense is already in the summary: the preview must not apply it a second time.
    expect(screen.queryByTestId('preview-month')).toBeNull();

    // Success hold (650 ms) → close animation → unmount.
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
    }
    expect(screen.queryByTestId('save-expense')).toBeNull(); // sheet closed after success
    expect(screen.getByTestId('hero-remaining')).toBeTruthy(); // dashboard readable again
  });

  it('keeps the draft when the sheet is dismissed without saving', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    await press('nav-add');
    await pressAll(['keypad-4', 'keypad-2']);
    await press(`chip-${PREVIEW_CATEGORY_IDS.food}`);
    await press('sheet-close');
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByTestId('save-expense')).toBeNull();
    await press('nav-add');
    expect(screen.getByTestId('amount-display')).toHaveTextContent('₺42');
    expect(screen.getByTestId('preview-month')).toBeTruthy(); // category kept too
    expect(screen.getByText(/Önceki girişin korundu/)).toBeTruthy();
    expect(usePreviewStore.getState().expenses).toHaveLength(11); // nothing saved
  });

  it('applies every key of a fast burst exactly once', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    await press('nav-add');
    await act(async () => {
      for (const key of ['1', '2', '3', '4', '5', 'backspace', '6']) {
        fireEvent.press(screen.getByTestId(`keypad-${key}`));
      }
    });
    expect(screen.getByTestId('amount-display')).toHaveTextContent('₺12.346');
  });

  it('starts a new entry session (new idempotency key) each time the sheet opens', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    for (let i = 0; i < 2; i += 1) {
      await press('nav-add');
      await press('keypad-1');
      await press(`chip-${PREVIEW_CATEGORY_IDS.food}`);
      await press('save-expense');
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    }
    expect(usePreviewStore.getState().expenses).toHaveLength(13);
    // Two full open → type → save cycles (~0.9 s alone); like the AppRoot journeys it gets a
    // journey budget so CPU contention from other suites cannot fail it (timers are cleared per test).
  }, 15_000);

  it('resets preview data from the developer tools', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    await act(async () => {
      usePreviewStore.getState().saveExpense({
        operationId: 'manual',
        amountMinor: toMinor(100_000), // 1.000,00 TL
        categoryId: PREVIEW_CATEGORY_IDS.fun,
      });
    });
    await press('dev-reset');
    expect(usePreviewStore.getState().expenses).toHaveLength(11);
    expect(screen.getByTestId('hero-remaining').props.accessibilityLabel).toBe('₺19.240,00');
  });
});

describe('theme selection', () => {
  it('switches between Aurora and Midnight from the header toggle', async () => {
    await render(
      <>
        <DevPreviewScreen />
        <ThemeName />
      </>,
      { wrapper: Providers },
    );
    expect(screen.getByText('aurora')).toBeTruthy();
    await press('theme-toggle');
    expect(useSettingsStore.getState().themePreference).toBe('dark');
    expect(screen.getByText('midnight')).toBeTruthy();
  });
});

describe('Phase 3A regressions', () => {
  it('shows the share left and announces the used share, both floored per-mille (20.760 / 40.000)', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    // Phase 9.7: the pill shows what is left (19.240 / 40.000 = 48,1 %); the bar announces the used share.
    expect(screen.getByTestId('hero-percent', { includeHiddenElements: true })).toHaveTextContent('%48,1');
    expect(screen.getByRole('progressbar', { name: /Aylık bütçe/ }).props.accessibilityValue).toEqual(
      expect.objectContaining({ now: 51, text: 'Bütçenin %51,9 kısmı kullanıldı' }),
    );
  });

  it('marks a near-limit category with icon + text, and an overspent one as over', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    // Food: 5.380 / 6.000 = 89,6 % → warning.
    expect(screen.getByTestId(`category-status-${PREVIEW_CATEGORY_IDS.food}`)).toHaveTextContent(
      'Limite yakın',
    );
    expect(screen.queryByTestId(`category-status-${PREVIEW_CATEGORY_IDS.market}`)).toBeNull();

    await act(async () => {
      usePreviewStore.getState().saveExpense({
        operationId: 'over',
        amountMinor: toMinor(250_050), // 2.500,50 TL → transport 4.330,50 / 3.000
        categoryId: PREVIEW_CATEGORY_IDS.transport,
      });
    });
    expect(screen.getByTestId(`category-status-${PREVIEW_CATEGORY_IDS.transport}`)).toHaveTextContent(
      'Limit aşıldı',
    );
    expect(
      screen.getByTestId(`category-remaining-${PREVIEW_CATEGORY_IDS.transport}`).props.accessibilityLabel,
    ).toBe('-₺1.330,50');
  });

  it('switches tabs without unmounting the summary (no entrance replay) and keeps quick add', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    await press('nav-history');
    expect(screen.getByTestId('nav-history')).toBeSelected();
    expect(screen.getByTestId('history-row-seed-0')).toBeTruthy();
    // Still mounted, only hidden from view and from screen readers.
    expect(screen.getByTestId('hero-remaining', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('hero-remaining')).toBeNull();
    await press('nav-analysis');
    expect(screen.getByTestId('analysis-soon')).toBeTruthy();
    await press('nav-add');
    expect(screen.getByTestId('save-expense')).toBeTruthy();
  });

  it('labels the not-yet-built Insights tab as coming soon for screen readers', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    expect(screen.getByTestId('nav-analysis').props.accessibilityLabel).toBe('Analiz, Yakında');
  });

  it('shows one hint instead of an empty preview box, and the amount on the save button', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    await press('nav-add');
    expect(screen.queryByTestId('expense-preview')).toBeNull();
    expect(screen.getByTestId('expense-hint')).toHaveTextContent('Tutarı gir, sonra kategori seç');
    await pressAll(['keypad-1', 'keypad-2', 'keypad-decimal', 'keypad-5']);
    expect(screen.getByTestId('expense-hint')).toHaveTextContent('Kategori seç');
    expect(screen.getByTestId('save-expense')).toHaveTextContent('₺12,50 kaydet');
  });

  it('keeps the active tab and data when the theme changes', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    await press('nav-budget');
    await act(async () => {
      useSettingsStore.getState().setThemePreference('dark');
    });
    expect(screen.getByTestId('nav-budget')).toBeSelected();
    expect(
      screen.getByTestId('hero-remaining', { includeHiddenElements: true }).props.accessibilityLabel,
    ).toBe('₺19.240,00');
  });

  it('cycles the dev text-size override used for visual QA', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    await press('dev-font-scale');
    expect(useSettingsStore.getState().fontScaleOverride).toBe(1.15);
    await act(async () => {
      useSettingsStore.getState().setFontScaleOverride(null);
    });
  });
});

describe('budget states (Phase 3B)', () => {
  const load = async (
    scenario: Parameters<ReturnType<typeof usePreviewStore.getState>['loadScenario']>[0],
  ) => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    await act(async () => {
      usePreviewStore.getState().loadScenario(scenario);
    });
  };

  it('over budget: explains the overage instead of a zero daily allowance', async () => {
    await load('over');
    expect(screen.getByTestId('hero-notice')).toHaveTextContent(/Aylık bütçeni ₺5\.760,00 aştın\./);
    expect(screen.getByTestId('hero-notice')).toHaveTextContent(/Ayın bitmesine \d+ gün kaldı\./);
    expect(screen.queryByTestId('hero-daily')).toBeNull();
    expect(screen.getByTestId('hero-percent', { includeHiddenElements: true })).toHaveTextContent('%14,4'); // 5.760 above 40.000 (P6a), not the used %114,4
  });

  it('more than 200 %: says spending passed twice the budget', async () => {
    await load('extreme');
    expect(screen.getByTestId('hero-notice')).toHaveTextContent(/iki katını geçti/);
    expect(screen.getByTestId('hero-percent', { includeHiddenElements: true })).toHaveTextContent('%125'); // over share (P6a); used would be %225
  });

  it('exactly 100 %: limit used up, no overage text', async () => {
    await load('exact');
    expect(screen.getByTestId('hero-notice')).toHaveTextContent(/tamamını kullandın/);
    expect(screen.getByTestId('hero-percent', { includeHiddenElements: true })).toHaveTextContent('%100');
  });

  it('no spending and normal states keep the daily allowance', async () => {
    await load('empty');
    expect(screen.queryByTestId('hero-notice')).toBeNull();
    expect(screen.getByTestId('hero-daily')).toBeTruthy();
  });

  it('budget tab shows shares without trailing zeros', async () => {
    await render(<DevPreviewScreen />, { wrapper: Providers });
    expect(screen.getAllByText('Bütçe payı · %20', { includeHiddenElements: true }).length).toBeGreaterThan(
      0,
    );
    expect(screen.getAllByText('Bütçe payı · %7,5', { includeHiddenElements: true }).length).toBeGreaterThan(
      0,
    );
  });
});
