"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WifiOff, Flag } from "lucide-react";
import type { RoomState } from "@/lib/game/state";
import { Avatar } from "../Avatar";
import { Button, Panel } from "../ui";
import { Countdown, useRemaining } from "./Countdown";
import { GameBoard } from "./GameBoard";
import { useVerification, VerifiedBadge } from "./Fairness";
import { describeRound } from "./describe";
import { Chat } from "./Chat";
import { GAME_BY_ID } from "@/lib/game/catalog";
import { apiFetch, ApiError } from "@/lib/client/api";
import { useToast } from "../Providers";
import { play } from "@/lib/client/fx";
import { REACTIONS } from "@/lib/game/reactions";

export function GameScreen({ state, refresh, now }: { state: RoomState; refresh: () => Promise<void>; now: () => number }) {
  const toast = useToast();
  const s = state.session!;
  const round = s.rounds.at(-1)!;
  const prev = [...s.rounds].reverse().find((r) => r.status === "finished");
  const names = Object.fromEntries(state.players.map((p) => [p.id, p.id === state.me.id ? "You" : p.nickname]));
  const ordered = [...state.players].sort((a, b) => a.seat - b.seat);
  const opp = state.players.find((p) => p.id !== state.me.id);
  const reconnectSec = Number(s.settings.reconnect_sec ?? 60);
  const sinceSeen = opp ? now() - new Date(opp.lastSeenAt).getTime() : 0;
  const claimDeadline = opp ? new Date(new Date(opp.lastSeenAt).getTime() + reconnectSec * 1000).toISOString() : null;
  const claimLeft = useRemaining(opp && !opp.connected ? claimDeadline : null, now);
  const need = Math.floor(s.bestOf / 2) + 1;

  const deadline = round.status === "setting" ? round.settingDeadline : round.guessDeadline;
  const total = round.status === "setting" ? Number(s.settings.setting_time_sec ?? 120) : round.timeLimitSec;
  const info = GAME_BY_ID[s.gameType as keyof typeof GAME_BY_ID];
  const fam = info?.family ?? "secret";
  const usesPips = info?.bestOf;
  const totalRounds = info?.bestOf ? null : s.gameType === "memory" ? null : Number(s.settings.questions ?? 0);
  const roleOf = (pid: string) => {
    if (fam === "secret") return { text: pid === round.setterId ? "Setting the secret" : "Guessing",
      active: (round.status === "setting" && pid === round.setterId) || (round.status === "guessing" && pid === round.guesserId) };
    if (fam === "board") return { text: round.turnUserId === pid ? (pid === state.me.id ? "Your turn" : "Their turn") : "Waiting", active: round.turnUserId === pid };
    const locked = round.locks.some((l) => l.playerId === pid);
    return { text: locked ? "Locked in" : "Thinking…", active: !locked };
  };
  const timerLabel = round.status === "setting" ? "Time to lock" : fam === "board" ? "Turn timer" : fam === "duel" ? "Time to answer" : "Time to guess";
  const lastRound = useRef(round.id);
  useEffect(() => { if (lastRound.current !== round.id) { lastRound.current = round.id; play("tick"); } }, [round.id]);

  const forfeit = async (claim: boolean) => {
    if (!claim && !confirm("Leave the game? Your opponent wins by forfeit.")) return;
    try { await apiFetch(`/api/rooms/${state.room.code}/${claim ? "forfeit" : "leave"}`, { method: "POST" }); if (!claim) location.href = "/dashboard"; else await refresh(); }
    catch (e) { toast(e instanceof ApiError ? e.message : "Failed", "error"); }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Panel className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold">{info?.name ?? "Game"} <span className="muted font-normal">· {totalRounds ? `question ${round.number} of ${totalRounds}` : s.gameType === "memory" ? "one board" : `round ${round.number}, best of ${s.bestOf}`}</span></p>
          <Countdown deadline={deadline} total={total} now={now} label={timerLabel} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3" data-testid="scoreboard">
          {ordered.map((p, i) => {
            const color = i === 0 ? "var(--p1)" : "var(--p2)";
            const { text: role, active } = roleOf(p.id);
            return (
              <div key={p.id} className="flex items-center gap-3 rounded-2xl p-3 transition" style={{ background: "var(--surface-2)", boxShadow: active ? `inset 0 0 0 2px ${color}` : undefined }}>
                <div className="relative"><Avatar avatar={p.avatar} size={42} />
                  <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[var(--surface-2)]" style={{ background: p.connected ? "#22c55e" : "#64748b" }} title={p.connected ? "Connected" : "Disconnected"} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{p.id === state.me.id ? "You" : p.nickname}</p>
                  <p className="truncate text-xs" style={{ color: active ? color : "var(--muted)" }}>{role}</p>
                </div>
                {usesPips ? (
                  <div className="flex gap-1" aria-label={`${s.score[p.id]?.rounds ?? 0} rounds won`}>
                    {Array.from({ length: need }, (_, k) => (
                      <span key={k} className="h-3 w-3 rounded-full" style={{ background: k < (s.score[p.id]?.rounds ?? 0) ? color : "var(--line)" }} />
                    ))}
                  </div>
                ) : !info?.coop && s.gameType !== "memory" ? (
                  <span className="display text-xl font-bold tabular-nums" style={{ color }}>{s.score[p.id]?.points ?? 0}</span>
                ) : null}
              </div>
            );
          })}
        </div>
      </Panel>

      <AnimatePresence>
        {opp && !opp.connected && sinceSeen > 15000 && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3" style={{ borderColor: "var(--p2)" }} role="alert">
            <WifiOff size={18} style={{ color: "var(--p2)" }} />
            <span className="flex-1 text-sm">{opp.nickname} lost connection. {claimLeft > 0 ? `Holding their spot for ${Math.ceil(claimLeft / 1000)}s.` : "They didn't come back in time."}</span>
            {claimLeft === 0 && <Button size="sm" onClick={() => forfeit(true)}>Claim the win</Button>}
          </motion.div>
        )}
      </AnimatePresence>

      {info?.coop && s.compatibility != null && (
        <p className="text-center text-sm font-semibold" data-testid="compat-live">So far you're <span className="text-[var(--brand)]">{s.compatibility}%</span> in sync</p>
      )}
      {prev && <PrevRound key={prev.id} round={prev} gameType={s.gameType} names={names} meId={state.me.id} settings={s.settings} />}

      <AnimatePresence mode="wait">
        <motion.div key={round.id + round.status} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22 }}>
          <GameBoard state={state} round={round} refresh={refresh} names={Object.fromEntries(state.players.map((p) => [p.id, p.nickname]))} />
        </motion.div>
      </AnimatePresence>

      <Reactions state={state} />
      <Chat state={state} refresh={refresh} />
      <LiveFeed state={state} names={names} />

      <div className="flex justify-center pt-2">
        <Button variant="ghost" size="sm" onClick={() => forfeit(false)}><Flag size={16} />Leave game</Button>
      </div>
    </div>
  );
}

function PrevRound({ round, gameType, names, meId, settings }: { round: import("@/lib/game/state").RoundView; gameType: string; names: Record<string, string>; meId: string; settings?: Record<string, any> }) {
  const v = useVerification(round, gameType);
  const d = describeRound(round, gameType, names, meId, settings);
  return (
    <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-3" style={{ background: "var(--surface-2)" }} data-testid="prev-round">
      <span className="muted text-sm">Round {round.number}</span>
      {d.visual}
      <span className="min-w-0 flex-1 text-sm font-medium">{d.text}</span>
      <VerifiedBadge status={v.status} />
    </motion.div>
  );
}

function Reactions({ state }: { state: RoomState }) {
  const shown = useRef(new Set<string>());
  const [floating, setFloating] = useState<{ id: string; emoji: string; mine: boolean; x: number }[]>([]);
  useEffect(() => {
    const fresh = state.reactions.filter((r) => !shown.current.has(r.id) && Date.now() - new Date(r.at).getTime() < 8000);
    state.reactions.forEach((r) => shown.current.add(r.id));
    if (!fresh.length) return;
    setFloating((f) => [...f, ...fresh.map((r) => ({ id: r.id, emoji: r.emoji, mine: r.userId === state.me.id, x: 20 + Math.random() * 60 }))]);
    const t = setTimeout(() => setFloating((f) => f.filter((x) => !fresh.some((r) => r.id === x.id))), 2600);
    return () => clearTimeout(t);
  }, [state.reactions, state.me.id]);
  const send = (emoji: string) => { play("tap"); apiFetch(`/api/rooms/${state.room.code}/react`, { body: { emoji } }).catch(() => {}); };
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden>
        <AnimatePresence>{floating.map((f) => (
          <motion.span key={f.id} className="absolute bottom-24 text-5xl" style={{ left: `${f.x}%` }}
            initial={{ y: 0, opacity: 0, scale: 0.6 }} animate={{ y: -320, opacity: [0, 1, 1, 0], scale: 1.1 }} exit={{ opacity: 0 }} transition={{ duration: 2.4 }}>{f.emoji}</motion.span>
        ))}</AnimatePresence>
      </div>
      <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Send a reaction">
        {REACTIONS.map((e) => (
          <button key={e} onClick={() => send(e)} className="focus-ring grid h-11 w-11 place-items-center rounded-full text-xl transition hover:scale-110 active:scale-95" style={{ background: "var(--surface-2)" }} aria-label={`React ${e}`}>{e}</button>
        ))}
      </div>
    </>
  );
}

const LABEL: Record<string, (n: string) => string> = {
  round_started: () => "New round started", answer_locked: (n) => `${n} locked a secret`, guess_submitted: (n) => `${n} made a guess`,
  round_completed: () => "Round over", player_reconnected: (n) => `${n} reconnected`, game_started: (n) => `${n} started the game`,
};
function LiveFeed({ state, names }: { state: RoomState; names: Record<string, string> }) {
  const items = state.session!.audit.filter((a) => LABEL[a.event]).slice(-4).reverse();
  return (
    <ul className="space-y-1 text-center text-sm muted" aria-live="polite" aria-label="Live game events">
      {items.map((a, i) => <li key={a.at + a.event + i} style={{ opacity: 1 - i * 0.22 }}>{LABEL[a.event](a.actorId ? names[a.actorId] ?? "Someone" : "")}</li>)}
    </ul>
  );
}
