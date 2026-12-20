import { migration001 } from './001_initial';
import type { Migration } from './types';

/** Ordered, append-only list. The latest version is the app's schema version. */
export const MIGRATIONS: readonly Migration[] = [migration001];

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 0;
