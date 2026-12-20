import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ThemeProvider } from '@/theme/providers/ThemeProvider';
import { ConfirmationDialog } from '@/ui/feedback/ConfirmationDialog';
import { Snackbar } from '@/ui/feedback/Snackbar';
import { EmptyState } from '@/ui/feedback/StateView';

import { Button } from './Button';
import { Switch } from './Switch';
import { TextField } from './TextField';

function Providers({ children }: { children: ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>;
}

describe('Button', () => {
  it('fires when enabled', async () => {
    const onPress = jest.fn();
    await render(<Button label="Kaydet" onPress={onPress} testID="b" />, { wrapper: Providers });
    await fireEvent.press(screen.getByTestId('b'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['disabled', { disabled: true }],
    ['loading', { loading: true }],
  ])('never fires when %s, and says so to screen readers', async (_name, state) => {
    const onPress = jest.fn();
    await render(<Button label="Kaydet" onPress={onPress} testID="b" {...state} />, { wrapper: Providers });
    await fireEvent.press(screen.getByTestId('b'));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByTestId('b')).toBeDisabled();
  });
});

describe('Switch', () => {
  it('toggles and exposes checked state', async () => {
    const onChange = jest.fn();
    await render(<Switch label="Titreşim" value={false} onValueChange={onChange} testID="s" />, {
      wrapper: Providers,
    });
    expect(screen.getByRole('switch', { name: 'Titreşim' })).not.toBeChecked();
    await fireEvent.press(screen.getByTestId('s'));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('TextField', () => {
  it('shows the error message instead of the helper', async () => {
    await render(<TextField label="Ad" helper="İsteğe bağlı" error="Çok uzun" testID="f" />, {
      wrapper: Providers,
    });
    expect(screen.getByTestId('f-message')).toHaveTextContent('Çok uzun');
    expect(screen.queryByText('İsteğe bağlı')).toBeNull();
  });
});

describe('Snackbar', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('runs the action once and dismisses', async () => {
    const onAction = jest.fn();
    const onDismiss = jest.fn();
    await render(
      <Snackbar
        id={1}
        message="Silindi"
        actionLabel="Geri al"
        onAction={onAction}
        onDismiss={onDismiss}
        bottomOffset={0}
      />,
      { wrapper: Providers },
    );
    await fireEvent.press(screen.getByTestId('snackbar-action'));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('dismisses itself after its lifetime', async () => {
    const onDismiss = jest.fn();
    await render(
      <Snackbar id={1} message="Kaydedildi" onDismiss={onDismiss} bottomOffset={0} durationMs={3000} />,
      {
        wrapper: Providers,
      },
    );
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('ConfirmationDialog', () => {
  it('confirms and cancels through separate actions', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await render(
      <ConfirmationDialog
        visible
        title="Sıfırla?"
        body="Tüm veriler silinir."
        confirmLabel="Sıfırla"
        cancelLabel="Vazgeç"
        destructive
        onConfirm={onConfirm}
        onCancel={onCancel}
        testID="d"
      />,
      { wrapper: Providers },
    );
    await fireEvent.press(screen.getByTestId('d-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('d-confirm'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('EmptyState', () => {
  it('renders one action', async () => {
    const onAction = jest.fn();
    await render(<EmptyState title="Henüz harcama yok" actionLabel="Ekle" onAction={onAction} testID="e" />, {
      wrapper: Providers,
    });
    await fireEvent.press(screen.getByTestId('e-action'));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
