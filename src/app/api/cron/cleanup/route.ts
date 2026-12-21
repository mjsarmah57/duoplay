import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/lib/db";
import { cleanup } from "@/lib/game/service";

export const dynamic = "force-dynamic";
/** Daily housekeeping (Vercel Cron, see vercel.json). Requires CRON_SECRET. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
  }
  const res = await cleanup(await getDb());
  console.log(JSON.stringify({ level: "info", msg: "cleanup", ...res }));
  return NextResponse.json(res);
}
