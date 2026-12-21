export interface Db {
  /** Parameterised query. Returns rows. */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Run a multi-statement SQL script (migrations only). */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}
