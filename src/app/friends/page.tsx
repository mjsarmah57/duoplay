import { requirePlayer } from "@/lib/auth/page";
import { AppHeader } from "@/components/AppHeader";
import { Friends } from "./Friends";

export const metadata = { title: "Friends" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const { profile } = await requirePlayer("/friends");
  return (<><AppHeader profile={profile} /><main className="mx-auto max-w-4xl px-4 pb-28 sm:px-6"><Friends /></main></>);
}
