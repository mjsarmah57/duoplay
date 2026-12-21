import { requirePlayer } from "@/lib/auth/page";
import { AppHeader } from "@/components/AppHeader";
import { InviteJoin } from "./InviteJoin";

export const metadata = { title: "You're invited" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { profile } = await requirePlayer(`/join/${encodeURIComponent(token)}`);
  return (<><AppHeader profile={profile} /><main className="mx-auto max-w-md px-4 pt-10"><InviteJoin token={token} /></main></>);
}
