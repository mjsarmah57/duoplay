"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, WifiOff } from "lucide-react";
import { useRoom } from "@/lib/client/useRoom";
import { Lobby } from "@/components/game/Lobby";
import { GameScreen } from "@/components/game/GameScreen";
import { Results } from "@/components/game/Results";
import { Panel } from "@/components/ui";
import { apiFetch, ApiError } from "@/lib/client/api";
import { useToast } from "@/components/Providers";

export function RoomView({ code }: { code: string }) {
  const { state, error, online, refresh, now } = useRoom(code);
  const toast = useToast();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { try { setDismissed(sessionStorage.getItem(`dp-dismissed-${code}`)); } catch {} }, [code]);

  if (error) {
    return (
      <Panel className="mx-auto mt-10 max-w-md text-center">
        <h1 className="display text-2xl font-bold">{error.code === "NOT_A_MEMBER" ? "You're not in this room" : "Can't open this room"}</h1>
        <p className="muted mt-2">{error.code === "NOT_A_MEMBER" ? "Ask for the invite link, or join with the room code." : error.message}</p>
        <div className="mt-6 flex justify-center gap-4 font-semibold text-[var(--brand)]">
          <Link href={`/join?code=${code}`}>Join with code</Link><Link href="/dashboard">Dashboard</Link>
        </div>
      </Panel>
    );
  }
  if (!state) return <div className="grid min-h-[50vh] place-items-center"><Loader2 className="animate-spin text-[var(--brand)]" size={34} aria-label="Loading room" /></div>;

  const s = state.session;
  const showResults = s && s.status !== "active" && dismissed !== s.id && state.room.status !== "playing";
  const playAgain = async () => {
    if (!s) return;
    setBusy(true);
    try {
      await apiFetch(`/api/rooms/${code}/ready`, { body: { ready: true } });
      try { sessionStorage.setItem(`dp-dismissed-${code}`, s.id); } catch {}
      setDismissed(s.id); await refresh();
    } catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't start a rematch", "error"); }
    finally { setBusy(false); }
  };

  return (
    <>
      {!online && (
        <div className="mx-auto mb-4 flex max-w-3xl items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium" style={{ background: "var(--surface-2)", color: "var(--p2)" }} role="status">
          <WifiOff size={16} />Connection lost. Reconnecting… your game is safe on the server.
        </div>
      )}
      {s?.status === "active" ? <GameScreen state={state} refresh={refresh} now={now} />
        : showResults ? <div className="mx-auto max-w-3xl"><Results state={state} session={s!} onPlayAgain={playAgain} busy={busy} refresh={refresh} /></div>
        : <Lobby state={state} refresh={refresh} />}
    </>
  );
}
