import AppWindow from 'lucide-react-native/icons/app-window';
import { useEffect, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { msUntilNextLocalMidnight } from '@/domain/calculations/calendar';
import { useAppStore } from '@/store/appStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useTheme } from '@/theme/providers/ThemeProvider';
import { EmptyState, ErrorState, LoadingState } from '@/ui/feedback/StateView';

/**
 * Opens the database once (idempotent migrations) and keeps "today" fresh (T4: midnight / month
 * rollover) both when the app returns to the foreground and at local midnight while it stays
 * open. Shows loading and error states.
 */
export function AppDataGate({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const status = useAppStore((s) => s.status);
  const hasDb = useAppStore((s) => s.db !== null);
  const boot = useAppStore((s) => s.boot);
  const syncToday = useAppStore((s) => s.syncToday);

  useEffect(() => {
    if (!hasDb) void boot();
  }, [boot, hasDb]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void syncToday();
      useSettingsStore.getState().syncSystemLanguage();
    });
    return () => sub.remove();
  }, [syncToday]);

  const ready = status === 'ready' && hasDb;
  useEffect(() => {
    if (!ready) return undefined;
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      timer = setTimeout(() => {
        void syncToday();
        arm();
      }, msUntilNextLocalMidnight(new Date()));
    };
    arm();
    return () => clearTimeout(timer);
  }, [ready, syncToday]);

  if (ready) return <>{children}</>;
  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      {status === 'blocked' ? (
        <EmptyState
          icon={AppWindow}
          title={t('errors.dbBlockedTitle')}
          body={t('errors.dbBlockedBody')}
          testID="db-blocked"
        />
      ) : status === 'error' ? (
        <ErrorState
          title={t('errors.dbTitle')}
          body={t(Platform.OS === 'web' ? 'errors.dbBodyWeb' : 'errors.dbBody')}
          actionLabel={t('common.retry')}
          onAction={() => void boot()}
          testID="db-error"
        />
      ) : (
        <LoadingState label={t('common.loading')} testID="app-loading" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, justifyContent: 'center' } });
