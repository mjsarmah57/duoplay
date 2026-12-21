import { NextResponse } from "next/server";
import { AUTH_MODE } from "@/lib/config";
import { LOCAL_COOKIE } from "@/lib/auth/local";

export async function POST() {
  if (AUTH_MODE === "supabase") {
    const { supabaseServer } = await import("@/lib/supabase/server");
    await (await supabaseServer()).auth.signOut();
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(LOCAL_COOKIE);
  return res;
}
