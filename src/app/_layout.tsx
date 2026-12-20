import '@/i18n';

import { useFonts } from 'expo-font';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorScreen } from '@/features/app-shell/ErrorScreen';
import { WebAppRuntime } from '@/features/pwa/WebAppRuntime';
import { useAppStore } from '@/store/appStore';
import { appFonts } from '@/theme/fonts';
import { ThemeProvider, useTheme } from '@/theme/providers/ThemeProvider';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Hide the splash even if fonts or the database hang, so the app can never stay stuck on it. */
const SPLASH_TIMEOUT_MS = 4000;

/**
 * Provider order: GestureHandlerRootView (must wrap everything that uses gestures,
 * including sheets) → SafeAreaProvider → ThemeProvider (needs nothing above it).
 * i18n is initialised synchronously by the import above.
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(appFonts);
  const [timedOut, setTimedOut] = useState(false);
  const ready = fontsLoaded || fontError !== null || timedOut;
  // The native splash stays until SQLite and the saved preferences (theme, language) are loaded:
  // no "loading" screen and no light→dark flash after it. No artificial wait is added.
  const bootSettled = useAppStore((s) => s.status !== 'booting');
  const splashDone = (ready && bootSettled) || timedOut;

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), SPLASH_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (splashDone) void SplashScreen.hideAsync().catch(() => undefined);
  }, [splashDone]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <ThemedStack />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function ThemedStack() {
  const theme = useTheme();
  return (
    <>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <WebAppRuntime />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }}
      />
    </>
  );
}

/** Route-level error boundary (Expo Router). Also hides the splash so errors are visible. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  return (
    <SafeAreaProvider>
      <ErrorScreen message={__DEV__ ? error.message : undefined} onRetry={retry} />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
