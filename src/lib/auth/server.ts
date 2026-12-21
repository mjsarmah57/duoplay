import "server-only";
import { cookies } from "next/headers";
import { AUTH_MODE } from "@/lib/config";
import { getDb } from "@/lib/db";
import { ensureUser } from "@/lib/game/service";
import { GameError } from "@/lib/game/errors";
import { LOCAL_COOKIE, verifySession } from "./local";

export interface SessionUser { id: string; isGuest: boolean; email: string | null }

/** Identity is derived ONLY from the verified session cookie / Supabase JWT. */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (AUTH_MODE === "supabase") {
    const { supabaseServer } = await import("@/lib/supabase/server");
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser(); // validates the JWT with Supabase
    if (data.user) return { id: data.user.id, isGuest: !!data.user.is_anonymous, email: data.user.email ?? null };
  }
  // Guest players (both modes): HMAC-signed, httpOnly session cookie.
  const id = verifySession((await cookies()).get(LOCAL_COOKIE)?.value);
  return id ? { id, isGuest: true, email: null } : null;
}

export async function requireUser(): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) throw new GameError("UNAUTHENTICATED", "Please sign in");
  await ensureUser(await getDb(), u);
  return u;
}

export async function getProfile(userId: string) {
  const db = await getDb();
  const [p] = await db.query<{ nickname: string; avatar: string }>(
    "select nickname, avatar from public.player_profiles where user_id = $1", [userId]);
  return p ?? null;
}
