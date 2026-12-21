"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RoomState } from "@/lib/game/state";
import { apiFetch, ApiError } from "./api";
import { AUTH_MODE } from "@/lib/config";

/**
 * Live room state. Realtime messages are just "something changed" pings;
 * the actual state is always fetched through an authenticated request and
 * is already redacted for this player by the server.
 */
export function useRoom(code: string) {
  const [state, setState] = useState<RoomState | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [online, setOnline] = useState(true);
  const [offset, setOffset] = useState(0); // serverTime - clientTime
  const inflight = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  const refresh = useCallback(async () => {
    if (inflight.current) { again.current = true; return inflight.current; }
    inflight.current = (async () => {
      try {
        const t0 = Date.now();
        const s = await apiFetch<RoomState>(`/api/rooms/${code}/state`);
        const rtt = Date.now() - t0;
        setOffset(new Date(s.serverTime).getTime() - (t0 + rtt / 2));
        setState(s); setError(null); setOnline(true);
      } catch (e) {
        // 429 / 5xx are temporary: keep the last good state and retry on the next tick.
        if (e instanceof ApiError) { if (e.status >= 500) setOnline(false); else if (e.status !== 429) setError(e); }
        else setOnline(false);
      } finally {
        inflight.current = null;
        if (again.current) { again.current = false; void refresh(); }
      }
    })();
    return inflight.current;
  }, [code]);

  // initial + polling fallback
  useEffect(() => {
    void refresh();
    const poll = setInterval(refresh, 5000);
    const vis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("online", vis as () => void);
    return () => { clearInterval(poll); document.removeEventListener("visibilitychange", vis); window.removeEventListener("online", vis as () => void); };
  }, [refresh]);

  // heartbeat (connection status + reconnection tracking)
  useEffect(() => {
    const beat = () => fetch(`/api/rooms/${code}/heartbeat`, { method: "POST" }).catch(() => {});
    void beat();
    const h = setInterval(beat, 8000);
    return () => clearInterval(h);
  }, [code]);

  // realtime pings
  const roomId = state?.room.id;
  useEffect(() => {
    if (!roomId) return;
    if (AUTH_MODE === "supabase") {
      let cleanup = () => {};
      void import("@/lib/supabase/client").then(({ supabaseBrowser }) => {
        const sb = supabaseBrowser();
        const ch = sb.channel(`room:${roomId}`).on("broadcast", { event: "changed" }, () => void refresh()).subscribe();
        cleanup = () => { void sb.removeChannel(ch); };
      });
      return () => cleanup();
    }
    const es = new EventSource(`/api/rooms/${code}/events`);
    es.addEventListener("changed", () => void refresh());
    es.onerror = () => setOnline(navigator.onLine);
    es.onopen = () => setOnline(true);
    return () => es.close();
  }, [roomId, code, refresh]);

  // wake up exactly when a deadline passes so timeouts resolve promptly
  const round = state?.session?.status === "active" ? state.session.rounds.at(-1) : undefined;
  const deadline = round ? (round.status === "setting" ? round.settingDeadline : round.guessDeadline) : null;
  useEffect(() => {
    if (!deadline) return;
    const ms = new Date(deadline).getTime() - (Date.now() + offset) + 600;
    if (ms < 0 || ms > 15 * 60_000) return;
    const t = setTimeout(refresh, ms);
    return () => clearTimeout(t);
  }, [deadline, offset, refresh]);

  const now = useCallback(() => Date.now() + offset, [offset]);
  return { state, error, online, refresh, now };
}
