/** Apply db/migrations/*.sql to DATABASE_URL (your Supabase Postgres). */
import { createPostgresDb } from "../src/lib/db/postgres";
import { runMigrations } from "../src/lib/db/migrations";

const url = process.env.DATABASE_URL;
if (!url) { console.error("Set DATABASE_URL (Supabase → Project Settings → Database → Connection string, Session pooler)"); process.exit(1); }
const db = createPostgresDb(url);
runMigrations(db, undefined, true)
  .then((ran) => { console.log(ran.length ? `Done: ${ran.length} migration(s) applied.` : "Already up to date."); return db.close(); })
  .catch(async (e) => { console.error(e); await db.close(); process.exit(1); });
