import "server-only";
import path from "node:path";
import fs from "node:fs";
import type { Db } from "./types";
import { runMigrations } from "./migrations";

export type { Db };

const g = globalThis as unknown as { __duoplayDb?: Promise<Db> };

async function init(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { createPostgresDb } = await import("./postgres");
    return createPostgresDb(url);
  }
  if (process.env.NODE_ENV === "production" && !process.env.DUOPLAY_ALLOW_EMBEDDED_DB) {
    throw new Error("DATABASE_URL is not set. Embedded PGlite is for local development only.");
  }
  const { createPgliteDb } = await import("./pglite");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dir, { recursive: true });
  const db = await createPgliteDb(dir);
  await runMigrations(db);
  return db;
}

export function getDb(): Promise<Db> {
  if (!g.__duoplayDb) g.__duoplayDb = init().catch((e) => { g.__duoplayDb = undefined; throw e; });
  return g.__duoplayDb;
}

/** Tests inject their own database. */
export function setDbForTests(db: Db) {
  g.__duoplayDb = Promise.resolve(db);
}
