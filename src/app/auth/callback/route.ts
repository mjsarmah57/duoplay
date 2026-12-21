import { NextResponse, type NextRequest } from "next/server";
import { AUTH_MODE } from "@/lib/config";

/** OAuth / magic-link landing: exchange the code for a session cookie. */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/dashboard";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  if (AUTH_MODE === "supabase" && code) {
    const { supabaseServer } = await import("@/lib/supabase/server");
    const { error } = await (await supabaseServer()).auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL(`/signin?error=${encodeURIComponent(error.message)}`, url.origin));
  }
  return NextResponse.redirect(new URL(safeNext, url.origin));
}
