export type Migration = {
  /** 1, 2, 3 … — append-only; a shipped migration is never edited. */
  version: number;
  name: string;
  sql: string;
};
