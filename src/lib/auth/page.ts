import "server-only";
import { redirect } from "next/navigation";
import { getSessionUser, getProfile } from "./server";
import { getDb } from "@/lib/db";
import { ensureUser } from "@/lib/game/service";

/** For server pages: signed in AND has a nickname, else go to /signin. */
export async function requirePlayer(next: string) {
  const user = await getSessionUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(next)}`);
  await ensureUser(await getDb(), user);
  const profile = await getProfile(user.id);
  if (!profile) redirect(`/signin?next=${encodeURIComponent(next)}`);
  return { user, profile };
}
