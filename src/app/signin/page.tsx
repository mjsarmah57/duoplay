import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AUTH_MODE } from "@/lib/config";
import { getSessionUser, getProfile } from "@/lib/auth/server";
import { SignIn } from "./SignIn";
import { AppHeader } from "@/components/AppHeader";

export const metadata: Metadata = { title: "Sign in" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = sp.next?.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/dashboard";
  const user = await getSessionUser();
  const profile = user ? await getProfile(user.id) : null;
  if (user && profile) redirect(next);
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-md px-4 pb-16 pt-6">
        <SignIn mode={AUTH_MODE} hasSession={!!user} next={next} error={sp.error} />
      </main>
    </>
  );
}
