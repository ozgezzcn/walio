/** Backup / restore / CSV on real SQLite (node:sqlite, isolated in-memory DB per test). */
import type { CategoryId, LocalDate, MonthKey } from '@/domain/models/budget';
import { toMinor } from '@/domain/models/money';

import type { Db } from '../db/types';
import { SCHEMA_VERSION } from '../migrations';
import { openTestDb } from '../testing/testDb';

import { completeOnboarding, ONBOARDING_DRAFT_KEY } from './appRepository';
import {
  exportBackup,
  exportExpensesCsv,
  MAX_BACKUP_BYTES,
  parseBackup,
  previewBackup,
  restoreBackup,
  serializeBackup,
  type Backup,
} from './backupRepository';
import { getPlan } from './budgetRepository';
import { listCategories } from './categoryRepository';
import { DataError } from './errors';
import { createExpense, deleteExpense, listMonthExpenses } from './expenseRepository';
import { readDocument, readSettings, writeDocument } from './settingsRepository';
import { z } from 'zod';

const NOW = new Date(2026, 11, 15, 10);
const DEC = '2026-12' as MonthKey;
const TL = (n: number) => n * 100;
const cat = (s: string) => s as CategoryId;
const day = (s: string) => s as LocalDate;

async function seeded(): Promise<Db> {
  const db = await openTestDb();
  await completeOnboarding(
    db,
    {
      userName: 'Test',
      currency: 'TRY',
      monthKey: DEC,
      limitMinor: TL(40_000),
      categories: [
        { id: 'market', name: 'Market', icon: 'shopping-cart', color: 'green', limitMinor: TL(8_000) },
        { id: 'transport', name: 'Ulaşım', icon: 'bus-front', color: 'blue', limitMinor: TL(3_000) },
      ],
    },
    NOW,
  );
  await createExpense(
    db,
    'e1',
    {
      amountMinor: toMinor(TL(750)),
      categoryId: cat('market'),
      spentOn: day('2026-12-10'),
      note: 'Haftalık "alışveriş"',
    },
    NOW,
  );
  await createExpense(
    db,
    'e2',
    { amountMinor: toMinor(TL(500)), categoryId: cat('transport'), spentOn: day('2026-12-11') },
    NOW,
  );
  await deleteExpense(db, 'e2' as never, NOW);
  return db;
}

describe('backup', () => {
  it('round-trips every active row and the settings', async () => {
    const source = await seeded();
    const backup = await exportBackup(source, '0.1.0', NOW);
    expect(backup.schemaVersion).toBe(SCHEMA_VERSION);
    // C4: a deleted expense is gone for the user; the backup file must not carry it (privacy).
    expect(backup.data.expenses.map((e) => e.id)).toEqual(['e1']);
    expect(JSON.stringify(backup)).not.toContain('e2');
    expect(previewBackup(backup)).toEqual({
      exportedAt: NOW.toISOString(),
      categories: 2,
      months: 1,
      expenses: 1,
    });

    const target = await openTestDb();
    await restoreBackup(target, parseBackup(JSON.stringify(backup)));
    expect(await exportBackup(target, '0.1.0', NOW)).toEqual(backup);
    expect((await listMonthExpenses(target, DEC)).map((e) => e.id)).toEqual(['e1']);
    expect((await readSettings(target)).userName).toBe('Test');
  });

  it('keeps the first budget start day; an older backup without it restores as null (R6)', async () => {
    const backup = await exportBackup(await seeded(), '0.1.0', NOW);
    expect(backup.data.settings.firstPlanStartedOn).toBe('2026-12-15');
    const legacy = JSON.parse(JSON.stringify(backup)) as { data: { settings: Record<string, unknown> } };
    delete legacy.data.settings.firstPlanStartedOn;
    const target = await openTestDb();
    await restoreBackup(target, parseBackup(JSON.stringify(legacy)));
    expect((await readSettings(target)).firstPlanStartedOn).toBeNull();
    expect((await readSettings(target)).onboardingCompletedAt).not.toBeNull();
  });

  it('writes the walio-backup format; files saved before the rename still restore (D-065)', async () => {
    const backup = await exportBackup(await seeded(), '0.1.0', NOW);
    expect(backup.format).toBe('walio-backup');
    const legacy = { ...JSON.parse(JSON.stringify(backup)), format: 'paymobile-backup' };
    const target = await openTestDb();
    await restoreBackup(target, parseBackup(JSON.stringify(legacy)));
    expect((await listMonthExpenses(target, DEC)).map((e) => e.id)).toEqual(['e1']);
    expect((await exportBackup(target, '0.1.0', NOW)).format).toBe('walio-backup');
  });

  it('restoring the same file twice gives the same state (no duplicates)', async () => {
    const db = await seeded();
    const text = JSON.stringify(await exportBackup(db, '0.1.0', NOW));
    await restoreBackup(db, parseBackup(text));
    await restoreBackup(db, parseBackup(text));
    expect(await listCategories(db, { includeArchived: true })).toHaveLength(2);
    expect(await listMonthExpenses(db, DEC)).toHaveLength(1);
  });

  it('rejects broken JSON, wrong schema, newer versions and integrity problems', async () => {
    const db = await seeded();
    const good = await exportBackup(db, '0.1.0', NOW);
    const reason = (text: string) => {
      try {
        parseBackup(text);
        return 'ok';
      } catch (e) {
        return e instanceof DataError ? (e.detail?.reason as string) : 'other';
      }
    };
    expect(reason('{not json')).toBe('json');
    expect(reason(JSON.stringify({ format: 'something-else' }))).toBe('schema');
    expect(reason(JSON.stringify({ ...good, schemaVersion: SCHEMA_VERSION + 1 }))).toBe('newer');
    const float = structuredClone(good);
    float.data.expenses[0]!.amountMinor = 7.5;
    expect(reason(JSON.stringify(float))).toBe('schema');
    const dangling = structuredClone(good);
    dangling.data.expenses[0]!.categoryId = 'ghost';
    expect(reason(JSON.stringify(dangling))).toBe('dangling-expense');
    const overAllocated = structuredClone(good);
    overAllocated.data.categoryBudgets[0]!.limitMinor = TL(39_000);
    expect(reason(JSON.stringify(overAllocated))).toBe('allocation-exceeds');
    const dup = structuredClone(good);
    dup.data.expenses.push({ ...dup.data.expenses[0]! });
    expect(reason(JSON.stringify(dup))).toBe('duplicate-expense');
    const foreign = structuredClone(good);
    foreign.data.budgetMonths[0]!.currency = 'USD';
    expect(reason(JSON.stringify(foreign))).toBe('currency-mismatch');
  });

  it('rejects future expenses, malformed timestamps and backups without onboarding (Phase 9.5)', async () => {
    const db = await seeded();
    const good = await exportBackup(db, '0.1.0', NOW);
    const reason = (value: unknown, now = NOW) => {
      try {
        parseBackup(JSON.stringify(value), now);
        return 'ok';
      } catch (e) {
        return e instanceof DataError ? (e.detail?.reason as string) : 'other';
      }
    };
    expect(reason(good)).toBe('ok');
    const future = structuredClone(good);
    future.data.expenses[0]!.spentOn = '2026-12-17'; // NOW is 15 Dec; one day of slack → 16 Dec max
    expect(reason(future)).toBe('future-expense');
    future.data.expenses[0]!.spentOn = '2026-12-16';
    expect(reason(future)).toBe('ok');
    const badTime = structuredClone(good);
    badTime.data.expenses[0]!.createdAt = 'zzzzzzzzzzzzzzzzzzzz';
    expect(reason(badTime)).toBe('schema');
    const notOnboarded = structuredClone(good) as unknown as {
      data: { settings: { onboardingCompletedAt: string | null } };
    };
    notOnboarded.data.settings.onboardingCompletedAt = null;
    expect(reason(notOnboarded)).toBe('schema');
  });

  it('restores category names the app accepts, counted in characters like the editor (V9)', async () => {
    const backup = await exportBackup(await seeded(), '0.1.0', NOW);
    const name = 'Dışarıda yemek 🍔🍕 hafta!'; // 24 characters, 26 UTF-16 code units
    expect([...name]).toHaveLength(24);
    backup.data.categories[0]!.name = name;
    const target = await openTestDb();
    await restoreBackup(target, parseBackup(JSON.stringify(backup)));
    expect((await listCategories(target, { includeArchived: true })).map((c) => c.name)).toContain(name);
    backup.data.categories[0]!.name = `${name}x`;
    expect(() => parseBackup(JSON.stringify(backup))).toThrow(DataError);
  });

  it('normalizes category names like the app does (trim + single spaces)', async () => {
    const db = await seeded();
    const good = await exportBackup(db, '0.1.0', NOW);
    good.data.categories[0]!.name = '  Market   ve   Pazar ';
    expect(parseBackup(JSON.stringify(good), NOW).data.categories[0]!.name).toBe('Market ve Pazar');
  });

  it('an older backup that still holds deleted expenses restores only the active ones', async () => {
    const backup = await exportBackup(await seeded(), '0.1.0', NOW);
    const older = structuredClone(backup);
    older.data.expenses.push({ ...older.data.expenses[0]!, id: 'gone', deletedAt: NOW.toISOString() });
    const target = await openTestDb();
    await restoreBackup(target, parseBackup(JSON.stringify(older), NOW));
    const restored = await exportBackup(target, '0.1.0', NOW);
    expect(restored.data.expenses.map((e) => e.id)).toEqual(['e1']);
    expect(await target.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM expenses', [])).toEqual({
      n: 1,
    });
  });

  it('rolls back completely when a row fails mid-restore', async () => {
    const db = await seeded();
    const backup = await exportBackup(db, '0.1.0', NOW);
    // Valid for zod but violates a DB CHECK (spent_on GLOB) only after earlier rows were written.
    const poisoned = structuredClone(backup);
    poisoned.data.categories[0]!.name = 'Yeni ad';
    poisoned.data.expenses.push({ ...poisoned.data.expenses[0]!, id: 'e3', note: 'x'.repeat(121) });
    await expect(restoreBackup(db, poisoned)).rejects.toThrow();
    expect((await listCategories(db, { includeArchived: true })).map((c) => c.name)).toContain('Market');
    expect((await getPlan(db, DEC))?.limitMinor).toBe(TL(40_000));
    expect(await listMonthExpenses(db, DEC)).toHaveLength(1);
  });

  it('onboarding removes its draft in the same transaction', async () => {
    const db = await openTestDb();
    await writeDocument(db, ONBOARDING_DRAFT_KEY, { step: 'allocate' });
    await completeOnboarding(
      db,
      { userName: null, currency: 'TRY', monthKey: DEC, limitMinor: TL(1_000), categories: [] },
      NOW,
    );
    expect(await readDocument(db, ONBOARDING_DRAFT_KEY, z.unknown())).toBeNull();
  });
});

describe('csv export', () => {
  it('lists active expenses with decimal amounts and escaped notes', async () => {
    const db = await seeded();
    const csv = await exportExpensesCsv(db, {
      header: ['Tarih', 'Kategori', 'Tutar', 'Para birimi', 'Not'],
      currency: 'TRY',
      exponent: 2,
    });
    expect(csv).toBe(
      'Tarih,Kategori,Tutar,Para birimi,Not\r\n2026-12-10,Market,750.00,TRY,"Haftalık ""alışveriş"""\r\n',
    );
  });

  it('Turkish spreadsheet conventions: ; between cells, decimal comma, built-in names translated', async () => {
    const db = await seeded();
    const csv = await exportExpensesCsv(db, {
      header: ['Date', 'Category', 'Amount', 'Currency', 'Note'],
      currency: 'TRY',
      exponent: 2,
      delimiter: ';',
      decimalSeparator: ',',
      categoryName: (name) => (name === 'Market' ? 'Groceries' : name),
    });
    expect(csv).toBe(
      'Date;Category;Amount;Currency;Note\r\n2026-12-10;Groceries;"750,00";TRY;"Haftalık ""alışveriş"""\r\n',
    );
  });
});

describe('backup size (one limit for export and restore, in UTF-8 bytes)', () => {
  /** Many expenses with Turkish notes: 2 bytes per letter in the file, 1 unit in string.length. */
  function bigBackup(base: Backup, count: number): Backup {
    const big = structuredClone(base);
    const template = big.data.expenses[0]!;
    big.data.expenses = Array.from({ length: count }, (_, i) => ({
      ...template,
      id: `x${i}`,
      note: 'ş'.repeat(120),
    }));
    return big;
  }

  it('the exported file is the one restore reads back', async () => {
    const backup = await exportBackup(await seeded(), '0.1.0', NOW);
    expect(parseBackup(serializeBackup(backup), NOW)).toEqual(backup);
  });

  it('export refuses a backup restore would refuse, even when string.length is under the limit', async () => {
    const big = bigBackup(await exportBackup(await seeded(), '0.1.0', NOW), 22_000);
    const text = JSON.stringify(big, null, 2);
    expect(text.length).toBeLessThan(MAX_BACKUP_BYTES);
    expect(new TextEncoder().encode(text).length).toBeGreaterThan(MAX_BACKUP_BYTES);
    expect(() => serializeBackup(big)).toThrow(
      expect.objectContaining({ code: 'invalid-backup', detail: { reason: 'too-large' } }),
    );
  });

  it('restore refuses a file over the limit in bytes before parsing it', () => {
    const text = 'ş'.repeat(MAX_BACKUP_BYTES / 2 + 1);
    expect(text.length).toBeLessThan(MAX_BACKUP_BYTES);
    expect(() => parseBackup(text, NOW)).toThrow(
      expect.objectContaining({ code: 'invalid-backup', detail: { reason: 'too-large' } }),
    );
  });

  it('a backup just under the limit is exported and restored', async () => {
    const base = await exportBackup(await seeded(), '0.1.0', NOW);
    const big = bigBackup(base, 18_000);
    const text = serializeBackup(big);
    expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(MAX_BACKUP_BYTES);
    expect(parseBackup(text, NOW).data.expenses).toHaveLength(18_000);
  });
});
