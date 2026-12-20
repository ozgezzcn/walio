import { openNodeDatabase } from './nodeSqlite';

it('runs real SQLite in Jest', async () => {
  const db = openNodeDatabase();
  const row = await db.getFirstAsync<{ v: string }>('select sqlite_version() as v', []);
  expect(row?.v).toMatch(/^3\./);
});
