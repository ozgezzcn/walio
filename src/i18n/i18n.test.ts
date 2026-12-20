import en from './locales/en.json';
import tr from './locales/tr.json';

import i18n, { categoryIdsMatching, localizeCategoryName } from '.';

// Arrays (e.g. weekday names) flatten by index like objects.
type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out.set(path, value);
    else for (const [k, v] of flatten(value, path)) out.set(k, v);
  }
  return out;
}

/** Plural variants (i18next `_one`, `_other` …) exist only where a language needs them. */
const base = (key: string) => key.replace(/_(zero|one|two|few|many|other)$/, '');
const placeholders = (text: string) => [...text.matchAll(/{{(\w+)}}/g)].map((m) => m[1]).sort();

describe('translations', () => {
  const trKeys = flatten(tr as unknown as Tree);
  const enKeys = flatten(en as unknown as Tree);

  it('Turkish and English have exactly the same keys', () => {
    const trBase = new Set([...trKeys.keys()].map(base));
    const enBase = new Set([...enKeys.keys()].map(base));
    expect([...enBase].filter((k) => !trBase.has(k))).toEqual([]);
    expect([...trBase].filter((k) => !enBase.has(k))).toEqual([]);
  });

  it('every key uses the same placeholders in both languages', () => {
    const mismatched = [...trKeys].filter(
      ([key, text]) => placeholders(text).join() !== placeholders(enKeys.get(key) ?? '').join(),
    );
    expect(mismatched.map(([key]) => key)).toEqual([]);
  });
});

it('English singular forms are used for a count of one', () => {
  expect(i18n.t('history.count', { count: 1, lng: 'en' })).toBe('1 expense');
  expect(i18n.t('history.count', { count: 2, lng: 'en' })).toBe('2 expenses');
  expect(i18n.t('history.count', { count: 1, lng: 'tr' })).toBe('1 harcama');
});

describe('localizeCategoryName', () => {
  it('translates built-in names in both directions', () => {
    expect(localizeCategoryName('Market', 'en')).toBe('Groceries');
    expect(localizeCategoryName('Groceries', 'tr')).toBe('Market');
    expect(localizeCategoryName('Yeme & İçme', 'en')).toBe('Food & Drinks');
    expect(localizeCategoryName('Market', 'tr')).toBe('Market');
  });

  it('never touches a name the user typed', () => {
    expect(localizeCategoryName('Kedi maması', 'en')).toBe('Kedi maması');
    expect(localizeCategoryName('market', 'en')).toBe('market');
    expect(localizeCategoryName('Market ', 'en')).toBe('Market ');
  });
});

describe('categoryIdsMatching (History search by displayed name)', () => {
  const cats = [
    { id: 'm', name: 'Market' },
    { id: 'f', name: 'Yeme & İçme' },
    { id: 'c', name: 'Kedi maması' },
  ];
  it('finds a stored built-in by either language, case-insensitively', () => {
    expect(categoryIdsMatching(cats, 'GROCER')).toEqual(['m']);
    expect(categoryIdsMatching(cats, 'market')).toEqual(['m']);
    expect(categoryIdsMatching(cats, 'İÇME')).toEqual(['f']);
    expect(categoryIdsMatching(cats, 'drinks')).toEqual(['f']);
  });
  it('custom names match only as typed; blank text matches nothing', () => {
    expect(categoryIdsMatching(cats, 'MAMA')).toEqual(['c']);
    expect(categoryIdsMatching(cats, 'cat food')).toEqual([]);
    expect(categoryIdsMatching(cats, '  ')).toEqual([]);
  });
});
