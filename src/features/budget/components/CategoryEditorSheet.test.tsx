import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import { useSettingsStore } from '@/store/settingsStore';
import { ThemeProvider } from '@/theme/providers/ThemeProvider';

import { CategoryEditorSheet } from './CategoryEditorSheet';

function Providers({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <ThemeProvider>{children}</ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const category = { name: 'Kitap', icon: 'wallet', color: 'violet' } as const;

beforeEach(() => useSettingsStore.setState({ reducedMotion: 'on', hapticsEnabled: false }));

async function open(onRemove: () => Promise<void>, onClose = jest.fn()) {
  await render(
    <CategoryEditorSheet
      visible
      category={category}
      takenNames={[]}
      onSubmit={jest.fn(async () => undefined)}
      onRemove={onRemove}
      onClose={onClose}
    />,
    { wrapper: Providers },
  );
  return onClose;
}

it('removing needs a second tap, then runs once and closes', async () => {
  const onRemove = jest.fn(async () => undefined);
  const onClose = await open(onRemove);
  await fireEvent.press(screen.getByTestId('category-remove'));
  expect(onRemove).not.toHaveBeenCalled();
  expect(screen.getByTestId('category-remove-confirm')).toHaveTextContent('Kaldırmak için tekrar dokun');
  await fireEvent.press(screen.getByTestId('category-remove-confirm'));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(onRemove).toHaveBeenCalledTimes(1);
});

it('a failed removal shows an error, keeps the sheet open and never rejects unhandled', async () => {
  const onRemove = jest.fn(() => Promise.reject(new Error('db busy')));
  const onClose = await open(onRemove);
  await fireEvent.press(screen.getByTestId('category-remove'));
  await fireEvent.press(screen.getByTestId('category-remove-confirm'));
  await waitFor(() => expect(screen.getByText('Bir şeyler ters gitti')).toBeTruthy());
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByTestId('category-remove')).toBeTruthy(); // disarmed again
});
