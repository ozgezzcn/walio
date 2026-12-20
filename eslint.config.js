// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');

/** Layer boundaries from docs/ARCHITECTURE.md §2, enforced as lint errors. */
const restrict = (patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    ignores: ['dist/*', 'coverage/*', '.expo/*', 'node_modules/*'],
  },
  {
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: restrict([
      {
        group: ['react', 'react-native', 'react-native-*', 'expo', 'expo-*', 'zustand', '@/*', '!@/domain/*'],
        message: 'src/domain is pure TypeScript: no React, React Native, Expo, stores or other app layers.',
      },
    ]),
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: restrict([
      {
        group: ['@/store/*', '@/data/*', '@/features/*', '**/store/*', '**/data/*', '**/features/*'],
        message: 'src/ui is presentational: no stores, data access or feature imports.',
      },
    ]),
  },
  {
    files: ['src/theme/**/*.{ts,tsx}'],
    rules: restrict([
      {
        group: ['@/ui/*', '@/features/*', '@/data/*', '**/ui/*', '**/features/*', '**/data/*'],
        message: 'src/theme sits below src/ui: tokens, themes and the theme provider only.',
      },
    ]),
  },
  {
    files: ['src/hooks/**/*.{ts,tsx}', 'src/utils/**/*.{ts,tsx}'],
    rules: restrict([
      {
        group: ['@/ui/*', '@/features/*', '**/ui/*', '**/features/*'],
        message: 'Shared hooks/utils must not depend on UI components or features.',
      },
    ]),
  },
  {
    files: ['src/data/**/*.{ts,tsx}'],
    rules: restrict([
      {
        group: ['@/store/*', '@/ui/*', '@/features/*', '@/theme/*'],
        message: 'src/data depends only on src/domain.',
      },
    ]),
  },
  {
    files: ['**/*.test.{ts,tsx}', 'jest.setup.ts'],
    languageOptions: {
      globals: {
        jest: 'readonly',
        describe: 'readonly',
        it: 'readonly',
        expect: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
      },
    },
  },
]);
