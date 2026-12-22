"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./ui";
import { apiFetch, ApiError } from "@/lib/client/api";

export function JoinForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const r = await apiFetch<{ code: string }>("/api/rooms/join", { body: { code } });
      router.push(`/room/${r.code}`);
    } catch (e) {
      setErr(e instanceof ApiError ? (e.code === "ROOM_NOT_FOUND" ? "No room with that code. Check the letters and try again." : e.message) : "Couldn't join");
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <label htmlFor="room-code" className="sr-only">Room code</label>
      <input id="room-code" className="input text-center font-mono text-3xl font-bold uppercase tracking-[0.4em]" autoFocus
        autoComplete="off" autoCapitalize="characters" maxLength={6} placeholder="ABC234" value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} aria-invalid={!!err} aria-describedby="join-err" />
      {err && <p id="join-err" className="text-sm" style={{ color: "var(--danger)" }}>{err}</p>}
      <Button type="submit" size="lg" className="w-full" loading={busy} disabled={code.length !== 6}>Join room</Button>
    </form>
  );
}
