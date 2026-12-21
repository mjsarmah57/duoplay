import postgres from "postgres";
import type { Db } from "./types";

/** Real Postgres (Supabase). Use the transaction pooler URL on Vercel. */
export function createPostgresDb(url: string): Db {
  const sql = postgres(url, {
    prepare: false, // required for Supabase's transaction pooler (pgbouncer)
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idle_timeout: 20,
    ssl: url.includes("localhost") || url.includes("127.0.0.1") ? false : "require",
  });
  return {
    async query<T>(text: string, params: unknown[] = []) {
      return (await sql.unsafe(text, params as never[])) as unknown as T[];
    },
    async exec(text: string) {
      await sql.unsafe(text);
    },
    async close() {
      await sql.end();
    },
  };
}
