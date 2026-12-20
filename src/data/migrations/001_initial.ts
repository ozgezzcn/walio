import type { Migration } from './types';

/**
 * Schema v1 (docs/DATABASE_PLAN.md). Money columns are INTEGER minor units; remaining amounts
 * are never stored (C1). `month_key` is a denormalized copy of `substr(spent_on, 1, 7)`,
 * enforced by a CHECK so it can never drift.
 */
export const migration001: Migration = {
  version: 1,
  name: 'initial',
  sql: `
CREATE TABLE settings (
  key   TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE categories (
  id          TEXT PRIMARY KEY NOT NULL,
  name        TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 48),
  name_key    TEXT NOT NULL,
  icon        TEXT NOT NULL,
  color       TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
-- V9: unique name among active categories (name_key = Turkish-aware folded name).
CREATE UNIQUE INDEX ux_categories_active_name ON categories(name_key) WHERE archived_at IS NULL;

CREATE TABLE budget_months (
  month_key   TEXT PRIMARY KEY NOT NULL CHECK (month_key GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  limit_minor INTEGER NOT NULL CHECK (limit_minor > 0 AND limit_minor = CAST(limit_minor AS INTEGER)),
  currency    TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE category_budgets (
  month_key   TEXT NOT NULL REFERENCES budget_months(month_key) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  limit_minor INTEGER NOT NULL CHECK (limit_minor >= 0 AND limit_minor = CAST(limit_minor AS INTEGER)),
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (month_key, category_id)
);
CREATE INDEX idx_category_budgets_category ON category_budgets(category_id);

CREATE TABLE expenses (
  id           TEXT PRIMARY KEY NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0 AND amount_minor = CAST(amount_minor AS INTEGER)),
  category_id  TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  spent_on     TEXT NOT NULL CHECK (spent_on GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  month_key    TEXT NOT NULL CHECK (month_key = substr(spent_on, 1, 7)),
  note         TEXT CHECK (note IS NULL OR length(note) <= 120),
  note_key     TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  deleted_at   TEXT
);
CREATE INDEX idx_expenses_month ON expenses(month_key, deleted_at);
CREATE INDEX idx_expenses_month_category ON expenses(month_key, category_id);
CREATE INDEX idx_expenses_spent_on ON expenses(spent_on DESC, created_at DESC);
CREATE INDEX idx_expenses_category ON expenses(category_id);
`,
};
