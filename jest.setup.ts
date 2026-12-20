import { setUpTests } from 'react-native-reanimated';

// Real Reanimated running in its Jest mode (official resolver + setUpTests).
setUpTests();

// expo-crypto is native; tests need deterministic unique ids.
let mockIdCounter = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => {
    mockIdCounter += 1;
    return `test-uuid-${mockIdCounter}`;
  },
}));

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
}));

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'tr', languageTag: 'tr-TR' }],
  getCalendars: () => [{ timeZone: 'Europe/Istanbul' }],
}));
