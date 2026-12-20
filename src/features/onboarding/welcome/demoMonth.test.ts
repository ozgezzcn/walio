import { DEMO, demoMonth } from './demoMonth';

describe('welcome demo month (labelled sample)', () => {
  it('is internally consistent before and after the sample expense', () => {
    const before = demoMonth(false);
    const after = demoMonth(true);
    expect(before.remainingMinor).toBe(1_355_000);
    expect(after.remainingMinor).toBe(before.remainingMinor - DEMO.expense.amountMinor);
    const market = after.rows.find((r) => r.key === 'market');
    expect(market?.spentMinor).toBe(350_000);
    const allocated = DEMO.categories.reduce((sum, c) => sum + c.limitMinor, 0);
    expect(allocated).toBeLessThanOrEqual(DEMO.limitMinor);
    for (const row of after.rows) expect(row.spentMinor).toBeLessThanOrEqual(row.limitMinor);
  });
});
