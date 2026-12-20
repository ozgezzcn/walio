import i18n from '@/i18n';

import { useSettingsStore } from './settingsStore';

// The module mock from jest.setup (a namespace import would only spy on a copy).
const localization = jest.requireMock<{ getLocales: () => unknown[] }>('expo-localization');
const deviceLanguage = (languageCode: string) =>
  jest.spyOn(localization, 'getLocales').mockReturnValue([{ languageCode, languageTag: languageCode }]);

afterEach(() => {
  jest.restoreAllMocks();
  useSettingsStore.getState().setLanguage('system');
});

describe('system language follows the device on return to the foreground', () => {
  it('"system": a device language change is applied by syncSystemLanguage', () => {
    useSettingsStore.getState().setLanguage('system');
    expect(i18n.language).toBe('tr');
    deviceLanguage('en');
    useSettingsStore.getState().syncSystemLanguage();
    expect(i18n.language).toBe('en');
  });

  it('a manual choice is kept whatever the device says', () => {
    useSettingsStore.getState().setLanguage('tr');
    deviceLanguage('en');
    useSettingsStore.getState().syncSystemLanguage();
    expect(i18n.language).toBe('tr');
    expect(useSettingsStore.getState().language).toBe('tr');
  });
});
