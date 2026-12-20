/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // Official Reanimated resolver (wraps the Worklets resolver) selects Jest-aware builds.
  resolver: 'react-native-reanimated/jest/resolver',
  // The React Native screen suites (DevPreview, AppRoot, Settings) are CPU-heavy renders; with one
  // worker per logical core they starve each other and single tests drift past the 5 s timeout.
  // Half the cores keeps the full run as fast and each test's timing representative.
  maxWorkers: '50%',
  // Screen-level tests render whole screens: the slowest takes ~3.2 s alone with a warm cache and
  // went past Jest's 5 s default on a fresh clone (cold transform cache, parallel workers). The
  // budget covers slower machines; assertions are unchanged (D-065).
  testTimeout: 15_000,
  setupFiles: ['react-native-gesture-handler/jestSetup'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|lucide-react-native|react-native-svg))',
    '/node_modules/react-native-reanimated/plugin/',
  ],
  moduleNameMapper: {
    // Test-environment shim: the Reanimated/Worklets resolver selects Worklets' web build, while
    // Gesture Handler loads its native UI-runtime binding installer, which needs the native Worklets
    // runtime. Use Gesture Handler's own web no-op in Jest only (device and web runtimes unaffected).
    '^\\./installUIRuntimeBindings$':
      '<rootDir>/node_modules/react-native-gesture-handler/src/handlers/gestures/installUIRuntimeBindings.web.ts',
    // lucide ships .mjs as its ESM entry; Jest uses the package's CommonJS build.
    '^lucide-react-native$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
    '^lucide-react-native/icons/(.*)$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
  },
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.test.{ts,tsx}', '!src/app/**'],
  // e2e/ holds Playwright specs (npm run test:e2e), never run by Jest.
  testPathIgnorePatterns: ['/node_modules/', '/.expo/', '<rootDir>/e2e/'],
};
