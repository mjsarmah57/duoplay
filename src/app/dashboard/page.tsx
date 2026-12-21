import type { Metadata } from "next";
import { requirePlayer } from "@/lib/auth/page";
import { getDb } from "@/lib/db";
import { getDashboard } from "@/lib/game/state";
import { AppHeader } from "@/components/AppHeader";
import { Dashboard } from "./Dashboard";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ create?: string }> }) {
  const { user, profile } = await requirePlayer("/dashboard");
  const data = await getDashboard(await getDb(), user.id);
  const sp = await searchParams;
  return (
    <>
      <AppHeader profile={profile} />
      <Dashboard data={JSON.parse(JSON.stringify(data))} openCreate={sp.create === "1"} />
    </>
  );
}
