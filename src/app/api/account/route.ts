import { NextResponse } from "next/server";
import { api, body } from "@/lib/api/handler";
import { DeleteAccountBody } from "@/lib/game/schemas";
import { deleteAccount } from "@/lib/game/service";
import { AUTH_MODE } from "@/lib/config";
import { LOCAL_COOKIE } from "@/lib/auth/local";

/** Permanently delete the signed-in account. The body must be {"confirm":"DELETE"}. */
export const DELETE = api(async ({ req, user, db }) => {
  await body(req, DeleteAccountBody);
  const r = await deleteAccount(db, user.id);
  if (AUTH_MODE === "supabase") {
    // The sign-in account is already gone; this just clears the browser's session cookies.
    try { const { supabaseServer } = await import("@/lib/supabase/server"); await (await supabaseServer()).auth.signOut({ scope: "local" }); }
    catch { /* nothing left to sign out of */ }
  }
  const res = NextResponse.json({ ok: true, forfeited: r.forfeited }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.delete(LOCAL_COOKIE);
  return res;
});
