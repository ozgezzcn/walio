import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { daysOfMonth } from '@/domain/calculations/calendar';
import type { CategoryId, ExpenseRecord, MonthKey } from '@/domain/models/budget';
import type { DateRange } from '@/domain/calculations/dateRange';
import type { Minor } from '@/domain/models/money';
import { searchExpenses, summarizeHistory } from '@/data/repositories/expenseRepository';
import { categoryIdsMatching } from '@/i18n';
import { useAppStore } from '@/store/appStore';

const HISTORY_PAGE = 40;

export type HistoryScope = 'month' | 'range' | 'all';
export type HistoryFilters = {
  text: string;
  categoryId: CategoryId | null;
  scope: HistoryScope;
  /** Inclusive local dates; used when scope is 'range'. */
  range: DateRange | null;
};
export type HistoryTotals = { count: number; totalMinor: Minor };

/**
 * History query (feature hook → repository): keyset-paged, filtered in SQL, re-run after
 * every write (`revision`). Only loaded pages are in memory, never the whole table. A refresh
 * after a write reloads as many rows as were already listed, so the list does not jump back
 * to the first page; a filter change starts again from one page.
 */
export function useHistory(filters: HistoryFilters, monthKey: MonthKey) {
  const db = useAppStore((s) => s.db);
  const revision = useAppStore((s) => s.revision);
  const categories = useAppStore((s) => s.categories);
  // Stable by content, so a re-render with the same matches doesn't restart the query.
  const matchKey = categoryIdsMatching(categories, filters.text).join(',');
  const textCategoryIds = useMemo(() => (matchKey ? (matchKey.split(',') as CategoryId[]) : []), [matchKey]);
  const [items, setItems] = useState<ExpenseRecord[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [totals, setTotals] = useState<HistoryTotals | null>(null);
  const request = useRef(0);
  const loadedCount = useRef(0);
  const lastQuery = useRef<unknown>(null);

  // A range scope without a chosen range yet still shows the month (never all-time by surprise).
  const ranged = filters.scope === 'range' && filters.range !== null;
  const days = filters.scope === 'all' || ranged ? null : daysOfMonth(monthKey);
  const from = ranged ? (filters.range?.from ?? null) : (days?.[0] ?? null);
  const to = ranged ? (filters.range?.to ?? null) : (days?.[days.length - 1] ?? null);

  const load = useCallback(
    async (after: ExpenseRecord | null, limit: number = HISTORY_PAGE) => {
      if (!db) return;
      const id = ++request.current;
      let page: ExpenseRecord[];
      try {
        page = await searchExpenses(db, {
          text: filters.text,
          textCategoryIds,
          categoryId: filters.categoryId,
          from,
          to,
          limit,
          after: after ? { spentOn: after.spentOn, createdAt: after.createdAt, id: after.id } : null,
        });
      } catch {
        if (id !== request.current) return;
        // Keep what is already listed; the screen offers a retry.
        setFailed(true);
        setLoading(false);
        return;
      }
      if (id !== request.current) return; // a newer query replaced this one
      setFailed(false);
      setItems((prev) => {
        const next = after ? [...prev, ...page] : page;
        loadedCount.current = next.length;
        return next;
      });
      setHasMore(page.length === limit);
      setLoading(false);
    },
    [db, filters.categoryId, filters.text, textCategoryIds, from, to],
  );

  useEffect(() => {
    // Same query (only `revision` changed): keep the user's scroll depth.
    const sameQuery = lastQuery.current === load;
    lastQuery.current = load;
    void load(null, sameQuery ? Math.max(HISTORY_PAGE, loadedCount.current) : HISTORY_PAGE);
  }, [load, revision]);

  // Totals cover every match (SQL SUM), not just the loaded pages; refreshed after each write.
  useEffect(() => {
    if (!db) return;
    let live = true;
    summarizeHistory(db, {
      text: filters.text,
      textCategoryIds,
      categoryId: filters.categoryId,
      from,
      to,
    }).then(
      (next) => {
        if (live) setTotals(next);
      },
      () => {
        if (live) setTotals(null);
      },
    );
    return () => {
      live = false;
    };
  }, [db, filters.categoryId, filters.text, textCategoryIds, from, to, revision]);

  const loadMore = useCallback(() => {
    const last = items[items.length - 1];
    if (hasMore && !loading && last) {
      setLoading(true);
      void load(last);
    }
  }, [hasMore, items, load, loading]);

  const retry = useCallback(() => {
    setLoading(true);
    void load(null);
  }, [load]);

  return { items, totals, hasMore, loading, failed, loadMore, retry };
}
