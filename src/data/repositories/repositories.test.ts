/**
 * Real SQL tests: every case runs the actual migrations and repositories on SQLite (node:sqlite),
 * one fresh in-memory database per test.
 */
import { summarizeMonth } from '@/domain/calculations/budget';
import type { CategoryId, ExpenseId, LocalDate, MonthKey } from '@/domain/models/budget';
import { toMinor } from '@/domain/models/money';

import { migrate, MigrationError } from '../db/migrate';
import { createDb } from '../db/createDb';
import type { Db } from '../db/types';
import { MIGRATIONS } from '../migrations';
import { openNodeDatabase } from '../testing/nodeSqlite';
import { openTestDb } from '../testing/testDb';

import { completeOnboarding, resetAllData } from './appRepository';
import { copyPlan, getPlan, savePlan, setCategoryLimit, setMonthlyLimit } from './budgetRepository';
import {
  archiveCategory,
  deleteUnusedCategory,
  hasBudgetBefore,
  insertCategory,
  listCategories,
  updateCategory,
} from './categoryRepository';
import { DataError } from './errors';
import {
  createExpense,
  deleteExpense,
  listMonthExpenses,
  monthCategoryTotals,
  restoreExpense,
  listExpensesBetween,
  searchExpenses,
  summarizeHistory,
  updateExpense,
} from './expenseRepository';
import { readSettings, writeSetting } from './settingsRepository';

const NOW = new Date(2026, 11, 15, 10); // 15 Dec 2026, local
const DEC = '2026-12' as MonthKey;
const JAN = '2027-01' as MonthKey;
const id = (s: string) => s as CategoryId;
const day = (s: string) => s as LocalDate;
const TL = (n: number) => n * 100;

const CATEGORIES = [
  { id: 'market', name: 'Market', icon: 'shopping-cart', color: 'green', limitMinor: TL(8_000) },
  { id: 'food', name: 'Yeme & İçme', icon: 'utensils', color: 'orange', limitMinor: TL(6_000) },
  { id: 'transport', name: 'Ulaşım', icon: 'bus-front', color: 'blue', limitMinor: TL(3_000) },
  { id: 'home', name: 'Ev & Faturalar', icon: 'house', color: 'violet', limitMinor: TL(15_000) },
  { id: 'fun', name: 'Eğlence', icon: 'ticket', color: 'pink', limitMinor: TL(4_000) },
];

async function onboarded(): Promise<Db> {
  const db = await openTestDb();
  await completeOnboarding(
    db,
    { userName: 'Test', currency: 'TRY', monthKey: DEC, limitMinor: TL(40_000), categories: CATEGORIES },
    NOW,
  );
  return db;
}

async function summary(db: Db, month: MonthKey = DEC) {
  const plan = await getPlan(db, month);
  const expenses = await listMonthExpenses(db, month);
  const s = summarizeMonth(
    plan ?? { monthKey: month, limitMinor: toMinor(0), categoryBudgets: [] },
    expenses,
  );
  const remaining = (c: string) => s.categories.find((x) => x.categoryId === c)?.remainingMinor;
  return { ...s, remaining };
}

const expect400 = async (promise: Promise<unknown>, code: string) => {
  await expect(promise).rejects.toBeInstanceOf(DataError);
  await expect(promise).rejects.toMatchObject({ code });
};

describe('migrations', () => {
  it('fresh install: creates schema v1 with foreign keys on', async () => {
    const db = await openTestDb();
    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
      [],
    );
    expect(tables.map((t) => t.name)).toEqual(
      expect.arrayContaining([
        'budget_months',
        'categories',
        'category_budgets',
        'expenses',
        'schema_migrations',
        'settings',
      ]),
    );
    const fk = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys', []);
    expect(fk?.foreign_keys).toBe(1);
  });

  it('repeated initialization is idempotent', async () => {
    const raw = openNodeDatabase();
    const db = createDb(raw);
    expect(await migrate(db)).toBe(1);
    expect(await migrate(db)).toBe(1);
    const rows = await db.getAllAsync('SELECT * FROM schema_migrations', []);
    expect(rows).toHaveLength(1);
  });

  it('a failing migration rolls back completely and keeps the previous version', async () => {
    const db = createDb(openNodeDatabase());
    await migrate(db);
    const broken = [
      ...MIGRATIONS,
      { version: 2, name: 'broken', sql: 'CREATE TABLE half_done (id TEXT); INSERT INTO nope VALUES (1);' },
    ];
    await expect(migrate(db, broken)).rejects.toBeInstanceOf(MigrationError);
    const half = await db.getFirstAsync("SELECT name FROM sqlite_master WHERE name = 'half_done'", []);
    expect(half).toBeNull();
    expect(await migrate(db)).toBe(1);
  });

  it('a read issued while a transaction is open never sees its partial rows (Phase 9.5, H-1)', async () => {
    const db = createDb(openNodeDatabase());
    await migrate(db);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tx = db.transaction(async (t) => {
      await t.runAsync("INSERT INTO schema_migrations VALUES (50, 'half', 'x')", []);
      await gate; // the transaction is open with one uncommitted row
      await t.runAsync("INSERT INTO schema_migrations VALUES (51, 'half', 'x')", []);
    });
    let seen: number | null = null;
    const read = db
      .getFirstAsync<{ n: number }>("SELECT count(*) AS n FROM schema_migrations WHERE name = 'half'", [])
      .then((row) => {
        seen = row?.n ?? null;
      });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(seen).toBeNull(); // still waiting for the transaction
    release();
    await Promise.all([tx, read]);
    expect(seen).toBe(2); // only the committed state
  });

  it('keeps the original error when ROLLBACK itself fails', async () => {
    const raw = openNodeDatabase();
    const db = createDb({
      ...raw,
      runAsync: raw.runAsync,
      getAllAsync: raw.getAllAsync,
      getFirstAsync: raw.getFirstAsync,
      execAsync: async (sql: string) => {
        if (sql === 'ROLLBACK') throw new Error('rollback failed');
        return raw.execAsync(sql);
      },
    });
    await expect(
      db.transaction(async () => {
        throw new Error('original');
      }),
    ).rejects.toThrow('original');
  });

  it('refuses a database newer than the app', async () => {
    const db = createDb(openNodeDatabase());
    await migrate(db);
    await db.runAsync("INSERT INTO schema_migrations VALUES (99, 'future', 'x')", []);
    await expect(migrate(db)).rejects.toBeInstanceOf(MigrationError);
  });
});

describe('settings', () => {
  it('empty database reads defaults; values round-trip as JSON', async () => {
    const db = await openTestDb();
    expect((await readSettings(db)).onboardingCompletedAt).toBeNull();
    await writeSetting(db, 'themePreference', 'dark');
    await writeSetting(db, 'hapticsEnabled', false);
    expect(await readSettings(db)).toMatchObject({
      themePreference: 'dark',
      hapticsEnabled: false,
      currency: 'TRY',
    });
  });

  it('a corrupt stored value falls back to its default', async () => {
    const db = await openTestDb();
    await db.runAsync("INSERT INTO settings VALUES ('themePreference', '{broken')", []);
    await db.runAsync("INSERT INTO settings VALUES ('hapticsEnabled', '\"yes\"')", []);
    expect(await readSettings(db)).toMatchObject({ themePreference: 'system', hapticsEnabled: true });
  });
});

describe('onboarding (atomic)', () => {
  it('creates categories, plan and settings; unallocated 4.000 TL', async () => {
    const db = await onboarded();
    const plan = await getPlan(db, DEC);
    expect(plan?.limitMinor).toBe(TL(40_000));
    expect(plan?.categoryBudgets).toHaveLength(5);
    const s = await summary(db);
    expect(s.unallocatedMinor).toBe(TL(4_000));
    expect((await readSettings(db)).onboardingCompletedAt).not.toBeNull();
  });

  it('rolls everything back when the allocation exceeds the limit', async () => {
    const db = await openTestDb();
    await expect400(
      completeOnboarding(
        db,
        { userName: null, currency: 'TRY', monthKey: DEC, limitMinor: TL(10_000), categories: CATEGORIES },
        NOW,
      ),
      'allocation-exceeds',
    );
    expect(await listCategories(db)).toHaveLength(0);
    expect(await getPlan(db, DEC)).toBeNull();
    expect((await readSettings(db)).onboardingCompletedAt).toBeNull();
  });

  it('records the first budget start day (R6); defaults to the local day of now', async () => {
    const db = await onboarded();
    expect((await readSettings(db)).firstPlanStartedOn).toBe('2026-12-15');
    const other = await openTestDb();
    await completeOnboarding(
      other,
      {
        userName: null,
        currency: 'TRY',
        monthKey: DEC,
        limitMinor: TL(1_000),
        categories: [],
        startedOn: day('2026-12-16'),
      },
      NOW,
    );
    expect((await readSettings(other)).firstPlanStartedOn).toBe('2026-12-16');
  });

  it('existing installs without a start date keep null (no retroactive change)', async () => {
    const db = await openTestDb();
    expect((await readSettings(db)).firstPlanStartedOn).toBeNull();
  });

  it('never runs twice', async () => {
    const db = await onboarded();
    await expect400(
      completeOnboarding(
        db,
        { userName: null, currency: 'TRY', monthKey: DEC, limitMinor: TL(1), categories: [] },
        NOW,
      ),
      'already-onboarded',
    );
  });
});

describe('expenses — acceptance scenario (DOMAIN_RULES §11)', () => {
  it('insert, edit, delete, undo keep every total exact', async () => {
    const db = await onboarded();
    const market = 'exp-market' as ExpenseId;
    const transport = 'exp-transport' as ExpenseId;

    await createExpense(
      db,
      market,
      { amountMinor: TL(750), categoryId: id('market'), spentOn: day('2026-12-15') },
      NOW,
    );
    let s = await summary(db);
    expect(s.remainingMinor).toBe(TL(39_250));
    expect(s.remaining('market')).toBe(TL(7_250));

    await createExpense(
      db,
      transport,
      { amountMinor: TL(500), categoryId: id('transport'), spentOn: day('2026-12-15') },
      NOW,
    );
    s = await summary(db);
    expect(s.remainingMinor).toBe(TL(38_750));
    expect(s.remaining('transport')).toBe(TL(2_500));

    await updateExpense(
      db,
      market,
      { amountMinor: TL(1_000), categoryId: id('market'), spentOn: day('2026-12-15') },
      NOW,
    );
    s = await summary(db);
    expect(s.remainingMinor).toBe(TL(38_500));
    expect(s.remaining('market')).toBe(TL(7_000));

    expect(await deleteExpense(db, transport, NOW)).toBe(true);
    s = await summary(db);
    expect(s.remainingMinor).toBe(TL(39_000));
    expect(s.remaining('transport')).toBe(TL(3_000));

    expect(await restoreExpense(db, transport, NOW)).toBe(true);
    s = await summary(db);
    expect(s.remainingMinor).toBe(TL(38_500));
    expect(s.remaining('transport')).toBe(TL(2_500));
    expect(s.spentMinor + s.remainingMinor).toBe(s.limitMinor);
  });

  it('same UUID twice (double tap / retry) → one row, totals unchanged', async () => {
    const db = await onboarded();
    const input = { amountMinor: TL(750), categoryId: id('market'), spentOn: day('2026-12-15') };
    expect(await createExpense(db, 'op-1', input, NOW)).toBe('created');
    expect(await createExpense(db, 'op-1', input, NOW)).toBe('duplicate');
    expect(await listMonthExpenses(db, DEC)).toHaveLength(1);
    expect((await summary(db)).remainingMinor).toBe(TL(39_250));
  });

  it('concurrent saves are serialized: all distinct ids land, duplicates do not', async () => {
    const db = await onboarded();
    const input = { amountMinor: 1, categoryId: id('fun'), spentOn: day('2026-12-15') };
    const results = await Promise.all([
      createExpense(db, 'a', input, NOW),
      createExpense(db, 'b', input, NOW),
      createExpense(db, 'a', input, NOW),
      createExpense(db, 'c', input, NOW),
    ]);
    expect(results.filter((r) => r === 'created')).toHaveLength(3);
    expect((await monthCategoryTotals(db, DEC)).get(id('fun'))).toBe(3);
  });

  it('moves between categories and months update both sides (Dec 31 → Jan 1)', async () => {
    const db = await onboarded();
    await copyPlan(db, DEC, JAN, NOW);
    const later = new Date(2027, 0, 2, 9);
    const e = 'exp-move' as ExpenseId;
    await createExpense(
      db,
      e,
      { amountMinor: TL(100), categoryId: id('market'), spentOn: day('2026-12-31') },
      later,
    );
    await updateExpense(
      db,
      e,
      { amountMinor: TL(100), categoryId: id('transport'), spentOn: day('2027-01-01') },
      later,
    );
    const dec = await summary(db, DEC);
    const jan = await summary(db, JAN);
    expect(dec.spentMinor).toBe(0);
    expect(dec.remaining('market')).toBe(TL(8_000));
    expect(jan.spentMinor).toBe(TL(100));
    expect(jan.remaining('transport')).toBe(TL(2_900));
  });

  it('leap day, large and decimal amounts stay exact', async () => {
    const db = await onboarded();
    const leapNow = new Date(2028, 1, 29, 12);
    await createExpense(
      db,
      'leap',
      { amountMinor: 1, categoryId: id('fun'), spentOn: day('2028-02-29') },
      leapNow,
    );
    await createExpense(
      db,
      'big',
      { amountMinor: 99_999_999_999, categoryId: id('home'), spentOn: day('2026-12-01') },
      NOW,
    );
    await createExpense(
      db,
      'p1',
      { amountMinor: 10, categoryId: id('food'), spentOn: day('2026-12-02') },
      NOW,
    );
    await createExpense(
      db,
      'p2',
      { amountMinor: 20, categoryId: id('food'), spentOn: day('2026-12-02') },
      NOW,
    );
    const totals = await monthCategoryTotals(db, DEC);
    expect(totals.get(id('food'))).toBe(30); // 0,10 + 0,20 = 0,30 exactly
    expect(totals.get(id('home'))).toBe(99_999_999_999);
    expect((await monthCategoryTotals(db, '2028-02' as MonthKey)).get(id('fun'))).toBe(1);
  });

  it('overspending is recorded, never blocked; remaining goes negative', async () => {
    const db = await onboarded();
    await createExpense(
      db,
      'o',
      { amountMinor: TL(3_000) + 1, categoryId: id('transport'), spentOn: day('2026-12-15') },
      NOW,
    );
    const s = await summary(db);
    expect(s.remaining('transport')).toBe(-1);
    expect(s.categories.find((c) => c.categoryId === 'transport')?.status).toBe('over');
  });

  it('rejects invalid input at the data boundary (V1, V6, V7) and via SQL constraints', async () => {
    const db = await onboarded();
    const base = { amountMinor: 100, categoryId: id('market'), spentOn: day('2026-12-15') };
    await expect400(createExpense(db, 'z', { ...base, amountMinor: 0 }, NOW), 'invalid-expense');
    await expect400(createExpense(db, 'z', { ...base, spentOn: day('2026-12-16') }, NOW), 'invalid-expense');
    await expect400(createExpense(db, 'z', { ...base, categoryId: id('nope') }, NOW), 'category-not-found');
    // Even a raw insert cannot store a float amount or a month key that disagrees with the date.
    await expect(
      db.runAsync(
        "INSERT INTO expenses (id, amount_minor, category_id, spent_on, month_key, created_at, updated_at) VALUES ('r', 1.5, 'market', '2026-12-01', '2026-12', 'x', 'x')",
        [],
      ),
    ).rejects.toThrow();
    await expect(
      db.runAsync(
        "INSERT INTO expenses (id, amount_minor, category_id, spent_on, month_key, created_at, updated_at) VALUES ('r', 1, 'market', '2026-12-01', '2026-11', 'x', 'x')",
        [],
      ),
    ).rejects.toThrow();
  });

  it('a failed transaction leaves no partial rows and the queue keeps working', async () => {
    const db = await onboarded();
    await expect(
      db.transaction(async (tx) => {
        await tx.runAsync(
          "INSERT INTO expenses (id, amount_minor, category_id, spent_on, month_key, created_at, updated_at) VALUES ('t1', 5, 'market', '2026-12-01', '2026-12', 'x', 'x')",
          [],
        );
        throw new Error('crash mid-transaction');
      }),
    ).rejects.toThrow('crash');
    expect(await listMonthExpenses(db, DEC)).toHaveLength(0);
    expect(
      await createExpense(
        db,
        'after',
        { amountMinor: 5, categoryId: id('market'), spentOn: day('2026-12-01') },
        NOW,
      ),
    ).toBe('created');
  });

  it('search: Turkish case-insensitive note/category text, category filter, keyset pages', async () => {
    const db = await onboarded();
    for (let i = 1; i <= 5; i += 1) {
      await createExpense(
        db,
        `s${i}`,
        {
          amountMinor: i,
          categoryId: id(i % 2 ? 'food' : 'market'),
          spentOn: day(`2026-12-0${i}`),
          note: i === 3 ? 'Çay ve simit' : null,
        },
        NOW,
      );
    }
    expect((await searchExpenses(db, { text: 'çAY' })).map((e) => e.id)).toEqual(['s3']);
    expect((await searchExpenses(db, { text: 'yeme' })).map((e) => e.id)).toEqual(['s5', 's3', 's1']);
    expect(await searchExpenses(db, { categoryId: id('market') })).toHaveLength(2);
    const page1 = await searchExpenses(db, { limit: 2 });
    const last = page1[page1.length - 1];
    const page2 = await searchExpenses(db, {
      limit: 2,
      after: last ? { spentOn: last.spentOn, createdAt: last.createdAt, id: last.id } : null,
    });
    expect([...page1, ...page2].map((e) => e.id)).toEqual(['s5', 's4', 's3', 's2']);
    expect(await searchExpenses(db, { text: '%' })).toHaveLength(0); // wildcard escaped
    // Caller-resolved display names (translated built-ins) also match, with the same filters.
    const groceries = { text: 'groceries', textCategoryIds: [id('market')] };
    expect((await searchExpenses(db, groceries)).map((e) => e.id)).toEqual(['s4', 's2']);
    expect(await summarizeHistory(db, { ...groceries, from: day('2026-12-03') })).toEqual({
      count: 1,
      totalMinor: 4,
    });
  });

  it('history range and totals: inclusive local-date bounds, all matches (not one page), soft delete excluded', async () => {
    const db = await onboarded();
    // Future days cannot be booked (NOW = 15 Dec), so the range is 1–10 Dec.
    const dates = ['2026-11-30', '2026-12-01', '2026-12-05', '2026-12-10', '2026-12-11'];
    for (const [i, spentOn] of dates.entries()) {
      await createExpense(
        db,
        `r${i}`,
        { amountMinor: 1_050 + i, categoryId: id(i % 2 ? 'food' : 'market'), spentOn: day(spentOn) },
        NOW,
      );
    }
    const december = { from: day('2026-12-01'), to: day('2026-12-10') };
    // Both boundary days belong to the range; neighbours on either side do not.
    expect((await searchExpenses(db, december)).map((e) => e.spentOn)).toEqual([
      '2026-12-10',
      '2026-12-05',
      '2026-12-01',
    ]);
    expect(await summarizeHistory(db, december)).toEqual({ count: 3, totalMinor: 1_051 + 1_052 + 1_053 });
    expect(await summarizeHistory(db, { from: day('2026-12-05'), to: day('2026-12-05') })).toEqual({
      count: 1,
      totalMinor: 1_052,
    });
    expect(await summarizeHistory(db, { ...december, categoryId: id('food') })).toEqual({
      count: 2,
      totalMinor: 1_051 + 1_053,
    });
    await deleteExpense(db, 'r2' as never, NOW);
    expect(await summarizeHistory(db, december)).toEqual({ count: 2, totalMinor: 1_051 + 1_053 });
    expect(await summarizeHistory(db, { text: 'yok böyle' })).toEqual({ count: 0, totalMinor: 0 });
  });

  it('listExpensesBetween: inclusive bounds across a month change, oldest first, soft delete excluded', async () => {
    const db = await onboarded();
    const dates = ['2026-10-31', '2026-11-01', '2026-11-30', '2026-12-01', '2026-12-02'];
    for (const [i, spentOn] of dates.entries()) {
      await createExpense(
        db,
        `b${i}`,
        { amountMinor: 100 + i, categoryId: id('market'), spentOn: day(spentOn) },
        NOW,
      );
    }
    const range = await listExpensesBetween(db, day('2026-11-01'), day('2026-12-01'));
    expect(range.map((e) => e.spentOn)).toEqual(['2026-11-01', '2026-11-30', '2026-12-01']);
    await deleteExpense(db, 'b2' as never, NOW);
    expect((await listExpensesBetween(db, day('2026-11-01'), day('2026-12-01'))).map((e) => e.id)).toEqual([
      'b1',
      'b3',
    ]);
  });
});

describe('plans and categories', () => {
  it('editing the plan after spending: limits may go below what is spent (remaining negative, never blocked)', async () => {
    const db = await onboarded();
    await createExpense(
      db,
      'big',
      { amountMinor: TL(37_000), categoryId: id('market'), spentOn: day('2026-12-10') },
      NOW,
    );
    await setMonthlyLimit(db, DEC, TL(36_000), NOW);
    let s = await summary(db);
    expect(s.remainingMinor).toBe(-TL(1_000)); // ₺-1.000,00
    expect(s.status).toBe('over');
    await setCategoryLimit(db, DEC, id('market'), 0, NOW);
    s = await summary(db);
    const market = s.categories.find((c) => c.categoryId === 'market');
    expect(market).toMatchObject({ limitMinor: 0, remainingMinor: -TL(37_000), status: 'unbudgeted' });
    expect(s.unallocatedMinor).toBe(TL(8_000)); // the freed Market allocation
    expect(s.spentMinor).toBe(TL(37_000));
  });

  it('C5: archiving in the running month keeps its spending; its limit returns to unallocated', async () => {
    const db = await onboarded();
    await createExpense(
      db,
      't',
      { amountMinor: 12_345, categoryId: id('transport'), spentOn: day('2026-12-05') },
      NOW,
    );
    const before = await summary(db);
    await archiveCategory(db, id('transport'), DEC, NOW);
    const after = await summary(db);
    expect(after.spentMinor).toBe(before.spentMinor); // ₺123,45 still counted
    expect(after.remainingMinor).toBe(before.remainingMinor);
    expect(after.unallocatedMinor).toBe(before.unallocatedMinor + TL(3_000));
    expect(after.categories.find((c) => c.categoryId === 'transport')).toMatchObject({
      limitMinor: 0,
      spentMinor: 12_345,
    });
  });

  it('V4/V5: allocation above limit and lowering the limit below it are refused', async () => {
    const db = await onboarded();
    await expect400(setCategoryLimit(db, DEC, id('fun'), TL(8_001), NOW), 'allocation-exceeds');
    await expect400(setMonthlyLimit(db, DEC, TL(35_999), NOW), 'allocation-exceeds');
    await setMonthlyLimit(db, DEC, TL(36_000), NOW);
    expect((await summary(db)).unallocatedMinor).toBe(0);
  });

  it('copy plan: limits only, archived categories skipped, never overwrites, no expenses copied', async () => {
    const db = await onboarded();
    await createExpense(
      db,
      'x',
      { amountMinor: TL(750), categoryId: id('market'), spentOn: day('2026-12-15') },
      NOW,
    );
    await archiveCategory(db, id('fun'), JAN, NOW);
    const copy = await copyPlan(db, DEC, JAN, NOW);
    expect(copy.limitMinor).toBe(TL(40_000));
    expect(copy.categoryBudgets.map((b) => b.categoryId)).not.toContain('fun');
    expect(await listMonthExpenses(db, JAN)).toHaveLength(0);
    await expect400(copyPlan(db, DEC, JAN, NOW), 'plan-exists');
    // December (the past plan) keeps Entertainment.
    expect((await getPlan(db, DEC))?.categoryBudgets.map((b) => b.categoryId)).toContain('fun');
  });

  it('archived categories keep history; used categories cannot be hard-deleted', async () => {
    const db = await onboarded();
    await createExpense(
      db,
      'h',
      { amountMinor: 100, categoryId: id('fun'), spentOn: day('2026-12-15') },
      NOW,
    );
    await expect400(deleteUnusedCategory(db, id('fun'), JAN), 'category-in-use');
    await archiveCategory(db, id('fun'), JAN, NOW);
    expect((await listCategories(db)).map((c) => c.id)).not.toContain('fun');
    expect((await listCategories(db, { includeArchived: true })).map((c) => c.id)).toContain('fun');
    expect((await monthCategoryTotals(db, DEC)).get(id('fun'))).toBe(100);
    await expect400(
      createExpense(db, 'new', { amountMinor: 1, categoryId: id('fun'), spentOn: day('2026-12-15') }, NOW),
      'category-archived',
    );
  });

  it('category names are unique among active categories (case-insensitive) and editable', async () => {
    const db = await onboarded();
    await expect400(
      insertCategory(db, { id: 'dup', name: 'market', icon: 'x', color: 'slate' }, NOW),
      'category-name',
    );
    await insertCategory(db, { id: 'rent', name: 'Kira', icon: 'house', color: 'teal' }, NOW);
    await updateCategory(db, id('rent'), { name: 'Kira & Aidat', color: 'amber' }, NOW);
    const rent = (await listCategories(db)).find((c) => c.id === 'rent');
    expect(rent).toMatchObject({ name: 'Kira & Aidat', color: 'amber' });
    await deleteUnusedCategory(db, id('rent'), DEC);
    expect((await listCategories(db)).find((c) => c.id === 'rent')).toBeUndefined();
  });

  it('never hard-deletes a category that a past plan budgeted (C7)', async () => {
    const db = await onboarded();
    // December gave 'fun' a budget row; in January it is unused but December is history.
    expect(await hasBudgetBefore(db, id('fun'), JAN)).toBe(true);
    await expect400(deleteUnusedCategory(db, id('fun'), JAN), 'category-in-use');
    expect((await getPlan(db, DEC))?.categoryBudgets.some((b) => b.categoryId === 'fun')).toBe(true);
  });

  it('savePlan validates and replaces category rows atomically', async () => {
    const db = await onboarded();
    await savePlan(
      db,
      {
        monthKey: JAN,
        limitMinor: toMinor(TL(1_000)),
        currency: 'TRY',
        categoryBudgets: [{ categoryId: id('market'), limitMinor: toMinor(TL(1_000)) }],
      },
      NOW,
    );
    expect((await getPlan(db, JAN))?.categoryBudgets).toHaveLength(1);
  });
});

describe('reset', () => {
  it('removes all user data atomically and returns to a fresh state', async () => {
    const db = await onboarded();
    await createExpense(
      db,
      'r',
      { amountMinor: 1, categoryId: id('market'), spentOn: day('2026-12-15') },
      NOW,
    );
    await resetAllData(db);
    expect(await listCategories(db, { includeArchived: true })).toHaveLength(0);
    expect(await getPlan(db, DEC)).toBeNull();
    expect((await readSettings(db)).onboardingCompletedAt).toBeNull();
  });
});
