import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * APP_VARIANT selects temporary development identifiers (docs/DECISIONS.md D-021).
 * Values: "development" (default) | "production". Expo Go ignores native identifiers.
 */
const variant = process.env.APP_VARIANT === 'production' ? 'production' : 'development';
const isDev = variant === 'development';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  // The slug scopes Expo Go's on-device data (`@anonymous/<slug>-…`), so it keeps the working name
  // "paymobile"; the native ids are not final until the first store build (D-065, STORE_PREPARATION).
  name: isDev ? 'Walio (Dev)' : 'Walio',
  slug: 'paymobile',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'walio',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#F5F4FA',
  ios: {
    bundleIdentifier: isDev ? 'com.paymobile.app.dev' : 'com.paymobile.app',
    supportsTablet: false,
  },
  android: {
    package: isDev ? 'com.paymobile.app.dev' : 'com.paymobile.app',
    adaptiveIcon: {
      backgroundColor: '#5161F7',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Local-first privacy promise (D-049): the database must not go to Google cloud Auto Backup.
    allowBackup: false,
  },
  web: {
    output: 'single',
    favicon: './assets/images/favicon.png',
    // Initial document language; the app sets it to the active language at runtime (D-063).
    lang: 'tr',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#F5F4FA',
        image: './assets/images/splash-icon.png',
        imageWidth: 96,
        dark: { backgroundColor: '#060A17', image: './assets/images/splash-icon-dark.png' },
      },
    ],
    'expo-localization',
    'expo-sqlite',
    'expo-sharing',
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: { appVariant: variant },
});
