import { z } from '@/data/zod';

import type { SqlExecutor } from '../db/types';

/** Persisted preferences (key/value, JSON values). Unknown or malformed values fall back to defaults. */
export const settingsSchema = z.object({
  userName: z.string().max(40).nullable().catch(null),
  currency: z.enum(['TRY', 'USD', 'EUR', 'GBP']).catch('TRY'),
  themePreference: z.enum(['system', 'light', 'dark']).catch('system'),
  hapticsEnabled: z.boolean().catch(true),
  reducedMotion: z.enum(['system', 'on', 'off']).catch('system'),
  /** Interface language; independent of the currency. */
  language: z.enum(['system', 'tr', 'en']).catch('system'),
  onboardingCompletedAt: z.string().nullable().catch(null),
  /**
   * Local date (YYYY-MM-DD) the first budget started (DOMAIN_RULES R6). Null for installs that
   * finished onboarding before tracking starts were recorded: their months keep the classic day-1 calculations.
   */
  firstPlanStartedOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .catch(null),
});

export type AppSettings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof AppSettings;

export async function readSettings(db: SqlExecutor): Promise<AppSettings> {
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings', []);
  const raw: Record<string, unknown> = {};
  for (const row of rows) {
    try {
      raw[row.key] = JSON.parse(row.value);
    } catch {
      // Corrupt value: ignored, the default applies.
    }
  }
  return settingsSchema.parse(raw);
}

export async function writeSetting<K extends SettingKey>(
  db: SqlExecutor,
  key: K,
  value: AppSettings[K],
): Promise<void> {
  const parsed = settingsSchema.shape[key].parse(value);
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, JSON.stringify(parsed)],
  );
}

/** Free-form JSON document under its own key (e.g. the onboarding draft). Invalid → null. */
export async function readDocument<T>(db: SqlExecutor, key: string, schema: z.ZodType<T>): Promise<T | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  if (!row) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(row.value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function writeDocument(db: SqlExecutor, key: string, value: unknown): Promise<void> {
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, JSON.stringify(value)],
  );
}

export async function deleteDocument(db: SqlExecutor, key: string): Promise<void> {
  await db.runAsync('DELETE FROM settings WHERE key = ?', [key]);
}
