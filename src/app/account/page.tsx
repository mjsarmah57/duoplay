import { requirePlayer } from "@/lib/auth/page";
import { AppHeader } from "@/components/AppHeader";
import { Account } from "./Account";

export const metadata = { title: "Your account" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const { user, profile } = await requirePlayer("/account");
  return (
    <>
      <AppHeader profile={profile} />
      <main className="mx-auto max-w-2xl px-4 pb-28 sm:px-6">
        <Account profile={profile} isGuest={user.isGuest} email={user.email} />
      </main>
    </>
  );
}
