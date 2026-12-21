"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Panel } from "@/components/ui";
import { apiFetch, ApiError } from "@/lib/client/api";

export function InviteJoin({ token }: { token: string }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return; once.current = true;
    apiFetch<{ code: string }>("/api/rooms/join", { body: { token } })
      .then((r) => router.replace(`/room/${r.code}`))
      .catch((e) => setErr(e instanceof ApiError ? (e.code === "ROOM_NOT_FOUND" || e.code === "VALIDATION" ? "This invite link isn't valid." : e.message) : "Couldn't join"));
  }, [token, router]);
  return (
    <Panel className="text-center">
      {err ? (<><h1 className="display text-2xl font-bold">Can't join this room</h1><p className="muted mt-2">{err}</p>
        <Link href="/dashboard" className="mt-6 inline-block font-semibold text-[var(--brand)]">Go to your dashboard</Link></>)
        : (<><Loader2 className="mx-auto animate-spin text-[var(--brand)]" size={32} /><p className="mt-4 font-semibold">Joining the room…</p></>)}
    </Panel>
  );
}
