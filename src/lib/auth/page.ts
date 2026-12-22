import "server-only";
import { redirect } from "next/navigation";
import { getSessionUser, getProfile } from "./server";
import { getDb } from "@/lib/db";
import { ensureUser } from "@/lib/game/service";
import { GameError } from "@/lib/game/errors";

/** For server pages: signed in AND has a nickname, else go to /signin. */
export async function requirePlayer(next: string) {
  const user = await getSessionUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(next)}`);
  try { await ensureUser(await getDb(), user); }
  catch (e) {
    // a deleted account's leftover session: start over at sign-in
    if (e instanceof GameError && e.code === "UNAUTHENTICATED") redirect(`/signin?next=${encodeURIComponent(next)}`);
    throw e;
  }
  const profile = await getProfile(user.id);
  if (!profile) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return { user, profile };
}
