import { requirePlayer } from "@/lib/auth/page";
import { AppHeader } from "@/components/AppHeader";
import { RoomView } from "./RoomView";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  return { title: `Room ${(await params).code.toUpperCase()}` };
}
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  const { profile } = await requirePlayer(`/room/${code}`);
  return (<><AppHeader profile={profile} /><main className="mx-auto max-w-6xl px-4 pb-24 sm:px-6"><RoomView code={code} /></main></>);
}
