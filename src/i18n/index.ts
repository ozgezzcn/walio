import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import tr from './locales/tr.json';

export type AppLanguage = 'tr' | 'en';
/** Stored preference: follow the device, or a fixed language. */
export type LanguageSetting = 'system' | AppLanguage;

/** Turkish is the default; English when the device's first language is English. */
export function detectLanguage(): AppLanguage {
  const code = getLocales()[0]?.languageCode;
  return code === 'en' ? 'en' : 'tr';
}

// Synchronous init (bundled resources) — no async work on app start.
// eslint-disable-next-line import/no-named-as-default-member -- documented i18next instance API
void i18n.use(initReactI18next).init({
  resources: { tr: { translation: tr }, en: { translation: en } },
  lng: detectLanguage(),
  fallbackLng: 'tr',
  initAsync: false,
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** The language a preference resolves to right now. */
export function resolveLanguage(setting: LanguageSetting): AppLanguage {
  return setting === 'system' ? detectLanguage() : setting;
}

type NameTable = Record<string, string>;
const DEFAULT_NAMES: Record<AppLanguage, NameTable> = {
  tr: tr.categories.names as NameTable,
  en: en.categories.names as NameTable,
};

/**
 * Display name of a category in `language`. Only a name that is exactly one of the built-in
 * default names (in either language) is translated; anything the user typed stays as written.
 * Stored names are never changed.
 */
export function localizeCategoryName(name: string, language: AppLanguage): string {
  for (const table of Object.values(DEFAULT_NAMES)) {
    const key = Object.keys(table).find((k) => table[k] === name);
    if (key !== undefined) return DEFAULT_NAMES[language][key] ?? name;
  }
  return name;
}

/**
 * Ids of categories whose stored name or any language's built-in name contains `text`
 * (Turkish-aware case folding, same as the stored search keys). Lets History find a stored
 * "Market" by the English "Groceries" and vice versa; custom names match as typed.
 */
export function categoryIdsMatching<T extends { id: string; name: string }>(
  categories: readonly T[],
  text: string,
): T['id'][] {
  const needle = text.trim().toLocaleLowerCase('tr');
  if (!needle) return [];
  return categories
    .filter((c) =>
      [c.name, localizeCategoryName(c.name, 'tr'), localizeCategoryName(c.name, 'en')].some((n) =>
        n.toLocaleLowerCase('tr').includes(needle),
      ),
    )
    .map((c) => c.id);
}

export default i18n;
