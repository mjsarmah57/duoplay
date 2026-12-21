import fs from "node:fs";
import path from "node:path";
import type { Db } from "./types";

export const MIGRATIONS_DIR = path.join(process.cwd(), "db", "migrations");

export async function runMigrations(db: Db, dir = MIGRATIONS_DIR, log = false): Promise<string[]> {
  await db.exec(`create schema if not exists meta;
    create table if not exists meta.migrations (name text primary key, applied_at timestamptz not null default now());`);
  const applied = new Set(
    (await db.query<{ name: string }>("select name from meta.migrations")).map((r) => r.name),
  );
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const ran: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    await db.exec(`begin;\n${sql}\ninsert into meta.migrations(name) values ('${file.replace(/'/g, "''")}');\ncommit;`);
    ran.push(file);
    if (log) console.log(`applied ${file}`);
  }
  return ran;
}
