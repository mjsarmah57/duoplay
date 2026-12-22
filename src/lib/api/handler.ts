import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodTypeAny, type z } from "zod";
import { GameError } from "@/lib/game/errors";
import { requireUser, type SessionUser } from "@/lib/auth/server";
import { getDb, type Db } from "@/lib/db";

// Per-instance burst limiter (the database enforces the authoritative limits).
const hits = new Map<string, number[]>();
function burstLimited(key: string, max = 60, windowMs = 10_000) {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 10_000) hits.clear();
  return arr.length > max;
}

export interface Ctx<P> { req: NextRequest; params: P; user: SessionUser; db: Db }

export function errorResponse(e: unknown) {
  if (e instanceof GameError) return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status });
  if (e instanceof ZodError) {
    return NextResponse.json({ error: { code: "VALIDATION", message: e.issues[0]?.message ?? "Invalid input",
      issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } }, { status: 400 });
  }
  const ref = Math.random().toString(36).slice(2, 10);
  console.error(JSON.stringify({ level: "error", ref, msg: e instanceof Error ? e.message : String(e),
    stack: e instanceof Error ? e.stack?.split("\n").slice(0, 6).join(" | ") : undefined }));
  return NextResponse.json({ error: { code: "INTERNAL", message: `Something went wrong (ref ${ref})` } }, { status: 500 });
}

export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser or same-origin navigation
  try { return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host")); }
  catch { return false; }
}

export function api<P = Record<string, string>>(fn: (ctx: Ctx<P>) => Promise<unknown>) {
  return async (req: NextRequest, route: { params: Promise<P> }) => {
    try {
      if (req.method !== "GET" && !sameOrigin(req)) throw new GameError("FORBIDDEN", "Cross-origin request blocked");
      // Coarse flood guard per IP (households/campuses share IPs, so it's generous)…
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
      if (burstLimited(`ip:${ip}`, 600)) throw new GameError("RATE_LIMITED", "Too many requests");
      const user = await requireUser();
      // …and the real per-person limit. Game actions have stricter limits in the database.
      if (burstLimited(`u:${user.id}`, 120)) throw new GameError("RATE_LIMITED", "Too many requests");
      const db = await getDb();
      const data = await fn({ req, params: await route.params, user, db });
      if (data instanceof NextResponse) return data;
      return NextResponse.json(data ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export async function body<S extends ZodTypeAny>(req: NextRequest, schema: S): Promise<z.infer<S>> {
  let json: unknown;
  try { json = await req.json(); } catch { throw new GameError("VALIDATION", "Body must be JSON"); }
  return schema.parse(json);
}
