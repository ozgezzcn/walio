import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/i18n';
import type { MonthKey } from '@/domain/models/budget';
import { MAX_BACKUP_BYTES } from '@/data/repositories/backupRepository';
import { DataError } from '@/data/repositories/errors';
import { openTestDb } from '@/data/testing/testDb';
import { useAppStore } from '@/store/appStore';
import { useSettingsStore } from '@/store/settingsStore';
import { ThemeProvider } from '@/theme/providers/ThemeProvider';
import { pickTextFile, shareTextFile } from '@/utils/fileTransfer';

import { SettingsScreen } from './SettingsScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('@/utils/fileTransfer', () => ({
  EXPORT_FILE_PREFIX: 'walio-',
  shareTextFile: jest.fn(async () => undefined),
  pickTextFile: jest.fn(),
}));

const NOW = new Date(2026, 11, 15, 10);
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const Providers = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider>{children}</ThemeProvider>
  </SafeAreaProvider>
);

let db: Awaited<ReturnType<typeof openTestDb>>;

afterEach(async () => {
  useSettingsStore.getState().setLanguage('tr');
  await i18n.changeLanguage('tr');
});

beforeEach(async () => {
  useSettingsStore.setState({ themePreference: 'light', reducedMotion: 'on', hapticsEnabled: false });
  db = await openTestDb();
  await useAppStore.getState().boot(async () => db, NOW);
  await useAppStore.getState().finishOnboarding(
    {
      userName: 'Deniz',
      currency: 'TRY',
      monthKey: '2026-12' as MonthKey,
      limitMinor: 100_000,
      categories: [{ id: 'm', name: 'Market', icon: 'shopping-cart', color: 'green', limitMinor: 50_000 }],
    },
    NOW,
  );
});

it('changes the theme preference and persists it', async () => {
  await render(<SettingsScreen />, { wrapper: Providers });
  await fireEvent.press(screen.getByTestId('theme-dark'));
  await waitFor(() => expect(useAppStore.getState().settings?.themePreference).toBe('dark'));
  expect(useSettingsStore.getState().themePreference).toBe('dark');
});

it('resets only after two confirmations', async () => {
  await render(<SettingsScreen />, { wrapper: Providers });
  await fireEvent.press(screen.getByTestId('settings-reset'));
  await fireEvent.press(screen.getByTestId('reset-dialog-confirm'));
  expect(useAppStore.getState().settings?.onboardingCompletedAt).not.toBeNull();
  await fireEvent.press(screen.getByTestId('reset-final-dialog-confirm'));
  await waitFor(() => expect(useAppStore.getState().settings?.onboardingCompletedAt).toBeNull());
  expect(useAppStore.getState().categories).toHaveLength(0);
});

it('creates a backup file only when asked and refuses an invalid restore file', async () => {
  await render(<SettingsScreen />, { wrapper: Providers });
  await fireEvent.press(screen.getByTestId('settings-backup'));
  await waitFor(() => expect(shareTextFile).toHaveBeenCalledTimes(1));
  const [name, content] = (shareTextFile as jest.Mock).mock.calls[0] as [string, string];
  expect(name).toMatch(/^walio-backup-\d{4}-\d{2}-\d{2}\.json$/);
  expect(JSON.parse(content).data.categories[0].name).toBe('Market');

  (pickTextFile as jest.Mock).mockResolvedValueOnce('{"format":"nope"}');
  await fireEvent.press(screen.getByTestId('settings-restore'));
  await waitFor(() => expect(screen.getByText('Bu dosya geçerli bir Walio yedeği değil.')).toBeTruthy());
  expect(useAppStore.getState().categories).toHaveLength(1);
});

it('the restore picker uses the same byte limit as export and names a too-large file', async () => {
  await render(<SettingsScreen />, { wrapper: Providers });
  (pickTextFile as jest.Mock).mockRejectedValueOnce(new Error('file-too-large'));
  await fireEvent.press(screen.getByTestId('settings-restore'));
  expect(pickTextFile).toHaveBeenLastCalledWith(MAX_BACKUP_BYTES);
  await waitFor(() =>
    expect(screen.getByText('Bu dosya bir Walio yedeği için çok büyük (en fazla 10 MB).')).toBeTruthy(),
  );
});

it('a backup restore could not read back is not written; the user is told why', async () => {
  (shareTextFile as jest.Mock).mockClear();
  const original = useAppStore.getState().createBackup;
  useAppStore.setState({
    createBackup: jest.fn(async () => {
      throw new DataError('invalid-backup', { reason: 'too-large' });
    }),
  });
  await render(<SettingsScreen />, { wrapper: Providers });
  await fireEvent.press(screen.getByTestId('settings-backup'));
  await waitFor(() => expect(screen.getByText(/geri yüklenebilecek boyutu \(10 MB\) aşıyor/)).toBeTruthy());
  expect(shareTextFile).not.toHaveBeenCalled();
  useAppStore.setState({ createBackup: original });
});

it('the privacy note says deleted expenses are not in exported files', async () => {
  await render(<SettingsScreen />, { wrapper: Providers });
  expect(screen.getByText(/sildiğin harcamalar bu dosyalara eklenmez/)).toBeTruthy();
});

it('switches the language at once, keeps currency and amounts, and keeps it after reopening', async () => {
  await render(<SettingsScreen />, { wrapper: Providers });
  expect(screen.getByText('Ayarlar')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('language-en'));
  await waitFor(() => expect(screen.getByText('Settings')).toBeTruthy());
  expect(i18n.language).toBe('en');
  expect(useAppStore.getState().settings?.language).toBe('en');
  expect(useAppStore.getState().settings?.currency).toBe('TRY');
  expect(useAppStore.getState().month?.plan?.limitMinor).toBe(100_000);

  // Reopen: a fresh boot on the same database restores the stored language.
  await i18n.changeLanguage('tr');
  await useAppStore.getState().boot(async () => db, NOW);
  expect(useAppStore.getState().settings?.language).toBe('en');
  expect(i18n.language).toBe('en');
});

it('an empty name means anonymous use (stored as no name)', async () => {
  await render(<SettingsScreen />, { wrapper: Providers });
  await fireEvent.changeText(screen.getByTestId('settings-name'), '   ');
  await fireEvent(screen.getByTestId('settings-name'), 'blur');
  await waitFor(() => expect(useAppStore.getState().settings?.userName).toBeNull());
});

it('CSV export: UTF-8 BOM, Turkish spreadsheet separators, formula cells neutralised', async () => {
  await useAppStore.getState().addExpense('op-1', {
    amountMinor: 12_345,
    categoryId: useAppStore.getState().categories[0]!.id,
    spentOn: '2026-12-15' as never,
    note: '=HYPERLINK("x")',
  });
  await render(<SettingsScreen />, { wrapper: Providers });
  await fireEvent.press(screen.getByTestId('settings-csv'));
  await waitFor(() => expect(shareTextFile).toHaveBeenCalled());
  const [name, content, mime] = (shareTextFile as jest.Mock).mock.calls.at(-1) as [string, string, string];
  expect(name).toMatch(/^walio-expenses-\d{4}-\d{2}-\d{2}\.csv$/);
  expect(mime).toBe('text/csv');
  expect(content).toBe(
    '\uFEFFTarih;Kategori;Tutar;Para birimi;Not\r\n2026-12-15;Market;"123,45";TRY;"\'=HYPERLINK(""x"")"\r\n',
  );
});
