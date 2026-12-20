import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { Category } from '@/domain/models/budget';
import { localizeCategoryName } from '@/i18n';
import { useAppStore } from '@/store/appStore';

/**
 * All categories (archived included) with built-in names shown in the active language.
 * Only exact built-in names are translated; user-typed names and the stored rows never change.
 */
export function useCategories(): Category[] {
  const categories = useAppStore((s) => s.categories);
  const { i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'tr';
  return useMemo(
    () =>
      categories.map((c) => {
        const name = localizeCategoryName(c.name, language);
        return name === c.name ? c : { ...c, name };
      }),
    [categories, language],
  );
}
