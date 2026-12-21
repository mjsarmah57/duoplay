import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { AUTH_MODE } from "@/lib/config";

export const dynamic = "force-dynamic";
/** Uptime monitors hit this. 200 = app + database reachable. */
export async function GET() {
  const t0 = Date.now();
  try {
    const db = await getDb();
    const [m] = await db.query<{ n: number }>("select count(*)::int as n from meta.migrations");
    return NextResponse.json({ ok: true, db: "up", migrations: m.n, mode: AUTH_MODE, latencyMs: Date.now() - t0 },
      { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(JSON.stringify({ level: "error", msg: "health check failed", err: String(e) }));
    return NextResponse.json({ ok: false, db: "down" }, { status: 503 });
  }
}
