import type { CategoryId } from '@/domain/models/budget';

import { lastUsedCategory, orderByRecentUse } from './recentCategories';

const id = (s: string) => s as CategoryId;
const cats = ['a', 'b', 'c', 'd'].map((s) => ({ id: id(s) }));
const exp = (c: string, at: string) => ({ categoryId: id(c), createdAt: at });

describe('orderByRecentUse (EX-3)', () => {
  it('puts the most recently used categories first, keeps unused ones in order', () => {
    const order = orderByRecentUse(cats, [
      exp('c', '2026-12-10T10:00:00.000Z'),
      exp('b', '2026-12-12T09:00:00.000Z'),
      exp('c', '2026-12-01T10:00:00.000Z'),
    ]);
    expect(order.map((c) => c.id)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('keeps the original order when nothing was used', () => {
    expect(orderByRecentUse(cats, []).map((c) => c.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('ignores expenses of categories that are not pickable', () => {
    expect(orderByRecentUse(cats, [exp('zz', '2026-12-15T00:00:00.000Z')]).map((c) => c.id)).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
  });
});

describe('lastUsedCategory', () => {
  it('returns the category of the newest expense', () => {
    expect(
      lastUsedCategory(cats, [exp('a', '2026-12-01T00:00:00.000Z'), exp('d', '2026-12-02T00:00:00.000Z')]),
    ).toBe('d');
  });

  it('returns null when nothing pickable was used', () => {
    expect(lastUsedCategory(cats, [])).toBeNull();
    expect(lastUsedCategory(cats, [exp('zz', '2026-12-02T00:00:00.000Z')])).toBeNull();
  });
});
