import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { summarizeMonth } from '@/domain/calculations/budget';
import type { CategoryId, ExpenseId, LocalDate, MonthKey } from '@/domain/models/budget';
import { toMinor } from '@/domain/models/money';
import { DataError } from '@/data/repositories/errors';
import { openTestDb } from '@/data/testing/testDb';

import { BOOT_TIMEOUT_MS, useAppStore } from './appStore';
import { useSettingsStore } from './settingsStore';

const NOW = new Date(2026, 11, 15, 10);
const TL = (n: number) => n * 100;
const today = '2026-12-15' as LocalDate;

const categories = [
  ['market', 'Market', 8_000],
  ['food', 'Yeme & İçme', 6_000],
  ['transport', 'Ulaşım', 3_000],
  ['home', 'Ev & Faturalar', 15_000],
  ['fun', 'Eğlence', 4_000],
] as const;

function summary() {
  const { month } = useAppStore.getState();
  if (!month?.plan) throw new Error('no plan');
  const s = summarizeMonth(month.plan, month.expenses);
  return { ...s, remaining: (id: string) => s.categories.find((c) => c.categoryId === id)?.remainingMinor };
}

async function bootFresh(path = ':memory:') {
  const db = await openTestDb(path);
  await useAppStore.getState().boot(async () => db, NOW);
  return db;
}

it('boots an empty database as "needs onboarding"', async () => {
  await bootFresh();
  const s = useAppStore.getState();
  expect(s.status).toBe('ready');
  expect(s.settings?.onboardingCompletedAt).toBeNull();
  expect(s.month?.plan).toBeNull();
});

it('reports a database that cannot open as an error state', async () => {
  await useAppStore.getState().boot(() => Promise.reject(new Error('disk full')), NOW);
  expect(useAppStore.getState().status).toBe('error');
});

it('a database that never opens ends in the error state (retry), not an endless spinner', async () => {
  jest.useFakeTimers();
  const pending = useAppStore.getState().boot(() => new Promise(() => undefined), NOW);
  jest.advanceTimersByTime(BOOT_TIMEOUT_MS);
  await pending;
  expect(useAppStore.getState().status).toBe('error');
  jest.useRealTimers();
});

it('a retry after a slow open reuses that open instead of opening the database twice', async () => {
  const db = await openTestDb();
  let finish: () => void = () => undefined;
  const slow = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const open = jest.fn(async () => {
    await slow;
    return db;
  });
  jest.useFakeTimers();
  const first = useAppStore.getState().boot(open, NOW);
  jest.advanceTimersByTime(BOOT_TIMEOUT_MS);
  await first;
  jest.useRealTimers();
  expect(useAppStore.getState().status).toBe('error');
  const retry = useAppStore.getState().boot(open, NOW);
  finish();
  await retry;
  expect(open).toHaveBeenCalledTimes(1);
  expect(useAppStore.getState().status).toBe('ready');
});

it('an existing user whose "onboarded" marker is lost is not sent to onboarding again', async () => {
  const file = join(tmpdir(), `walio-marker-${process.pid}.db`);
  rmSync(file, { force: true });
  const db = await bootFresh(file);
  await useAppStore.getState().finishOnboarding(
    {
      userName: null,
      currency: 'TRY',
      monthKey: '2026-12' as MonthKey,
      limitMinor: TL(40_000),
      categories: categories.map(([id, name, limit]) => ({
        id,
        name,
        icon: 'house',
        color: 'green',
        limitMinor: TL(limit),
      })),
    },
    NOW,
  );
  // Simulate a corrupt settings value (the marker parses to null).
  await db.runAsync("UPDATE settings SET value = '{broken' WHERE key = 'onboardingCompletedAt'", []);
  await useAppStore.getState().boot(async () => db, NOW);
  const after = useAppStore.getState();
  expect(after.status).toBe('ready');
  expect(after.settings?.onboardingCompletedAt).not.toBeNull();
  expect(after.month?.plan?.limitMinor).toBe(TL(40_000)); // data untouched
  db.close();
  rmSync(file, { force: true });
});

it('runs the critical acceptance scenario through the store', async () => {
  await bootFresh();
  const store = () => useAppStore.getState();
  await store().finishOnboarding(
    {
      userName: null,
      currency: 'TRY',
      monthKey: '2026-12' as MonthKey,
      limitMinor: TL(40_000),
      categories: categories.map(([id, name, limit]) => ({
        id,
        name,
        icon: 'house',
        color: 'violet',
        limitMinor: TL(limit),
      })),
    },
    NOW,
  );
  expect(summary().unallocatedMinor).toBe(TL(4_000));

  await store().addExpense(
    'm',
    { amountMinor: TL(750), categoryId: 'market' as CategoryId, spentOn: today },
    NOW,
  );
  expect(summary().remainingMinor).toBe(TL(39_250));
  expect(summary().remaining('market')).toBe(TL(7_250));

  await store().addExpense(
    't',
    { amountMinor: TL(500), categoryId: 'transport' as CategoryId, spentOn: today },
    NOW,
  );
  expect(summary().remainingMinor).toBe(TL(38_750));

  await store().editExpense(
    'm' as ExpenseId,
    { amountMinor: TL(1_000), categoryId: 'market' as CategoryId, spentOn: today },
    NOW,
  );
  expect(summary().remainingMinor).toBe(TL(38_500));
  expect(summary().remaining('market')).toBe(TL(7_000));

  await store().removeExpense('t' as ExpenseId);
  expect(summary().remainingMinor).toBe(TL(39_000));
  expect(summary().remaining('transport')).toBe(TL(3_000));

  await store().undoRemove('t' as ExpenseId);
  expect(summary().remainingMinor).toBe(TL(38_500));
  expect(summary().remaining('transport')).toBe(TL(2_500));
  expect(store().month?.expenses).toHaveLength(2);
});

it('persists across an app restart (file database, new connection)', async () => {
  const file = join(tmpdir(), `walio-test-${Date.now()}.db`);
  const first = await bootFresh(file);
  await useAppStore.getState().finishOnboarding(
    {
      userName: 'A',
      currency: 'TRY',
      monthKey: '2026-12' as MonthKey,
      limitMinor: TL(1_000),
      categories: [{ id: 'c', name: 'Market', icon: 'house', color: 'green', limitMinor: TL(500) }],
    },
    NOW,
  );
  await useAppStore
    .getState()
    .addExpense('e', { amountMinor: TL(10), categoryId: 'c' as CategoryId, spentOn: today }, NOW);
  first.close();

  await bootFresh(file); // "reopen the app"
  const s = useAppStore.getState();
  expect(s.settings?.onboardingCompletedAt).not.toBeNull();
  expect(summary().remainingMinor).toBe(TL(990));
  useAppStore.getState().db && (useAppStore.getState().db as unknown as { close(): void }).close();
  rmSync(file, { force: true });
});

it('applies persisted preferences to the UI settings store', async () => {
  await bootFresh();
  await useAppStore.getState().updateSetting('themePreference', 'dark');
  expect(useSettingsStore.getState().themePreference).toBe('dark');
});

it('month navigation loads that month and offers the previous plan to copy', async () => {
  await bootFresh();
  await useAppStore.getState().finishOnboarding(
    {
      userName: null,
      currency: 'TRY',
      monthKey: '2026-12' as MonthKey,
      limitMinor: TL(1_000),
      categories: [{ id: 'c', name: 'Market', icon: 'house', color: 'green', limitMinor: TL(500) }],
    },
    NOW,
  );
  await useAppStore.getState().selectMonth('2027-01' as MonthKey);
  expect(useAppStore.getState().month?.plan).toBeNull();
  expect(useAppStore.getState().month?.copySource).toBe('2026-12');
  await useAppStore.getState().copyPlanFrom('2026-12' as MonthKey);
  expect(useAppStore.getState().month?.plan?.limitMinor).toBe(toMinor(TL(1_000)));
  expect(useAppStore.getState().month?.expenses).toHaveLength(0);
});

it('never rewrites the plan of a past month (C7)', async () => {
  await bootFresh();
  await useAppStore.getState().finishOnboarding(
    {
      userName: null,
      currency: 'TRY',
      monthKey: '2026-12' as MonthKey,
      limitMinor: TL(1_000),
      categories: [{ id: 'c', name: 'Market', icon: 'house', color: 'green', limitMinor: TL(500) }],
    },
    NOW,
  );
  await useAppStore.getState().selectMonth('2026-11' as MonthKey);
  await expect(useAppStore.getState().createPlanForSelectedMonth(TL(2_000))).rejects.toThrow(DataError);
  await expect(useAppStore.getState().setMonthlyLimit(TL(2_000))).rejects.toThrow(DataError);
  expect(useAppStore.getState().month?.plan).toBeNull();
  // A category created while a past month is on screen joins the CURRENT month's plan.
  await useAppStore
    .getState()
    .createCategory({ id: 'n', name: 'Yeni', icon: 'gift', color: 'pink' }, TL(100));
  await useAppStore.getState().selectMonth('2026-12' as MonthKey);
  expect(useAppStore.getState().month?.plan?.categoryBudgets.map((b) => b.categoryId)).toContain('n');
});

it('refuses to overwrite an existing plan and undoes only the matching deletion', async () => {
  await bootFresh();
  await useAppStore.getState().finishOnboarding(
    {
      userName: null,
      currency: 'TRY',
      monthKey: '2026-12' as MonthKey,
      limitMinor: TL(1_000),
      categories: [{ id: 'c', name: 'Market', icon: 'house', color: 'green', limitMinor: TL(500) }],
    },
    NOW,
  );
  await expect(useAppStore.getState().createPlanForSelectedMonth(TL(2_000))).rejects.toMatchObject({
    code: 'plan-exists',
  });
  expect(useAppStore.getState().month?.plan?.categoryBudgets[0]?.limitMinor).toBe(TL(500));

  const add = (id: string) =>
    useAppStore
      .getState()
      .addExpense(
        id,
        { amountMinor: toMinor(TL(10)), categoryId: 'c' as CategoryId, spentOn: today, note: null },
        NOW,
      );
  await add('a');
  await add('b');
  await useAppStore.getState().removeExpense('a' as ExpenseId);
  await useAppStore.getState().removeExpense('b' as ExpenseId);
  await useAppStore.getState().undoRemove('a' as ExpenseId); // stale snackbar: no-op
  expect(useAppStore.getState().month?.expenses).toHaveLength(0);
  await useAppStore.getState().undoRemove('b' as ExpenseId);
  expect(useAppStore.getState().month?.expenses.map((e) => e.id)).toEqual(['b']);
});

describe('Phase 9.5 regressions', () => {
  async function onboarded(db: Awaited<ReturnType<typeof openTestDb>>) {
    await useAppStore.getState().boot(async () => db, NOW);
    await useAppStore.getState().finishOnboarding(
      {
        userName: null,
        currency: 'TRY',
        monthKey: '2026-12' as MonthKey,
        limitMinor: TL(40_000),
        categories: [{ id: 'market', name: 'Market', icon: 'house', color: 'violet', limitMinor: TL(8_000) }],
      },
      NOW,
    );
  }

  it('after a restore the shown month and the month that limit edits change are the same', async () => {
    const db = await openTestDb();
    await onboarded(db);
    const backup = useAppStore
      .getState()
      .inspectBackup(await useAppStore.getState().createBackup('0.1.0')).backup;
    await useAppStore.getState().selectMonth('2027-01' as MonthKey);
    await useAppStore.getState().restoreFromBackup(backup);
    const s = useAppStore.getState();
    expect(s.selectedMonth).toBe('2026-12');
    expect(s.month?.monthKey).toBe(s.selectedMonth);
    await s.setMonthlyLimit(TL(30_000));
    expect(useAppStore.getState().month?.plan?.limitMinor).toBe(toMinor(TL(30_000)));
  });

  it('a slow refresh never replaces the month the user switched to (stale reload)', async () => {
    const real = await openTestDb();
    let hold: Promise<void> | null = null;
    let release: () => void = () => undefined;
    const delayed =
      <A extends unknown[], R>(fn: (...args: A) => Promise<R>) =>
      async (...args: A): Promise<R> => {
        if (hold) await hold;
        return fn(...args);
      };
    const db = {
      ...real,
      getAllAsync: delayed(real.getAllAsync.bind(real)),
      getFirstAsync: delayed(real.getFirstAsync.bind(real)),
    } as typeof real;
    await onboarded(db);

    hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const slow = useAppStore.getState().refresh(); // captures December, its reads are held
    hold = null;
    await useAppStore.getState().selectMonth('2027-01' as MonthKey);
    expect(useAppStore.getState().month?.monthKey).toBe('2027-01');
    release();
    await slow;
    expect(useAppStore.getState().selectedMonth).toBe('2027-01');
    expect(useAppStore.getState().month?.monthKey).toBe('2027-01');
  });

  it('a committed expense is reported as saved even if the refresh after it fails (C2)', async () => {
    const real = await openTestDb();
    let failReads = 0;
    const db = {
      ...real,
      getAllAsync: async <T>(sql: string, params: Parameters<typeof real.getAllAsync>[1]) => {
        if (failReads > 0) {
          failReads -= 1;
          throw new Error('transient read failure');
        }
        return real.getAllAsync<T>(sql, params);
      },
    } as typeof real;
    await onboarded(db);

    failReads = 2; // the refresh and its single retry both fail
    await expect(
      useAppStore
        .getState()
        .addExpense(
          'op-1',
          { amountMinor: toMinor(TL(100)), categoryId: 'market' as CategoryId, spentOn: today },
          NOW,
        ),
    ).resolves.toBeDefined();
    // The row is committed exactly once; a later refresh shows it.
    await useAppStore.getState().refresh();
    expect(useAppStore.getState().month?.expenses.map((e) => e.amountMinor)).toEqual([TL(100)]);
  });
});
