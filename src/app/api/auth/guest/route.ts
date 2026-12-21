import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { AUTH_MODE } from "@/lib/config";
import { getDb } from "@/lib/db";
import { ensureUser } from "@/lib/game/service";
import { ProfileBody } from "@/lib/game/schemas";
import { LOCAL_COOKIE, signSession, verifySession } from "@/lib/auth/local";
import { errorResponse, sameOrigin, body } from "@/lib/api/handler";
import { GameError } from "@/lib/game/errors";

/** Local-mode guest sign-in. (In Supabase mode guests use anonymous auth.) */
export async function POST(req: NextRequest) {
  try {
    if (AUTH_MODE !== "local") throw new GameError("FORBIDDEN", "Use Supabase sign-in");
    if (!sameOrigin(req)) throw new GameError("FORBIDDEN", "Cross-origin request blocked");
    const profile = await body(req, ProfileBody);
    const existing = verifySession(req.cookies.get(LOCAL_COOKIE)?.value);
    const id = existing ?? randomUUID();
    const db = await getDb();
    await ensureUser(db, { id, isGuest: true }, profile);
    await db.query("select private.update_profile($1, $2, $3)", [id, profile.nickname, profile.avatar]);
    const res = NextResponse.json({ ok: true, userId: id });
    res.cookies.set(LOCAL_COOKIE, signSession(id), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/", maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (e) { return errorResponse(e); }
}
