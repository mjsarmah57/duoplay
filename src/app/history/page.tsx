import { requirePlayer } from "@/lib/auth/page";
import { AppHeader } from "@/components/AppHeader";
import { History } from "./History";

export const metadata = { title: "Game history" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const { profile } = await requirePlayer("/history");
  return (<><AppHeader profile={profile} /><main className="mx-auto max-w-4xl px-4 pb-28 sm:px-6"><History /></main></>);
}
