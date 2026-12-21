import { requirePlayer } from "@/lib/auth/page";
import { AppHeader } from "@/components/AppHeader";
import { JoinForm } from "@/components/JoinForm";
import { Panel } from "@/components/ui";

export const metadata = { title: "Join a room" };
export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const sp = await searchParams;
  const { profile } = await requirePlayer(`/join${sp.code ? `?code=${encodeURIComponent(sp.code)}` : ""}`);
  return (
    <>
      <AppHeader profile={profile} />
      <main className="mx-auto max-w-md px-4 pt-8">
        <Panel>
          <h1 className="display-wide text-3xl font-bold">Join a room</h1>
          <p className="muted mb-6 mt-2">Type the six-letter code your friend shared.</p>
          <JoinForm initial={(sp.code ?? "").toUpperCase().slice(0, 6)} />
        </Panel>
      </main>
    </>
  );
}
