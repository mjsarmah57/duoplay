"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Crown, RotateCcw, Handshake, Heart, UserPlus } from "lucide-react";
import type { RoomState, SessionView } from "@/lib/game/state";
import { Button, Panel } from "../ui";
import { Avatar } from "../Avatar";
import { FairnessCard } from "./Fairness";
import { describeRound } from "./describe";
import { Chat } from "./Chat";
import { play } from "@/lib/client/fx";
import { GAME_BY_ID } from "@/lib/game/catalog";
import { apiFetch, ApiError } from "@/lib/client/api";
import { useToast } from "../Providers";

const EVENT: Record<string, string> = {
  game_started: "Game started", round_started: "Round started", answer_locked: "Answer locked & sealed",
  guess_submitted: "Guess submitted", move_made: "Move made", round_completed: "Round completed", game_finished: "Game finished",
  player_reconnected: "Reconnected", forfeit_claimed: "Forfeit claimed", turn_passed: "Turn passed (timeout)",
};

function compatWord(c: number) {
  return c >= 85 ? "Basically the same brain" : c >= 65 ? "Seriously in sync" : c >= 45 ? "A healthy mix" : c >= 25 ? "Opposites attract?" : "Wonderfully different";
}

export function Results({ state, session, onPlayAgain, busy, refresh }: { state: RoomState; session: SessionView; onPlayAgain: () => void; busy: boolean; refresh: () => Promise<void> }) {
  const toast = useToast();
  const names = Object.fromEntries(state.players.map((p) => [p.id, p.id === state.me.id ? "You" : p.nickname]));
  const info = GAME_BY_ID[session.gameType as keyof typeof GAME_BY_ID];
  const coop = !!info?.coop;
  const winner = state.players.find((p) => p.id === session.winnerId);
  const iWon = session.winnerId === state.me.id;
  const opp = state.players.find((p) => p.id !== state.me.id);
  const fired = useRef(false);
  const [showLog, setShowLog] = useState(false);
  const [friendSent, setFriendSent] = useState(false);
  useEffect(() => {
    if (fired.current) return; fired.current = true;
    const celebrate = iWon || (coop && (session.compatibility ?? 0) >= 60);
    play(celebrate ? "win" : session.winnerId ? "lose" : "tap");
    if (celebrate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      import("canvas-confetti").then(({ default: confetti }) => {
        confetti({ particleCount: 140, spread: 80, origin: { y: 0.35 }, colors: coop ? ["#d6382f", "#e0598b", "#fbf7ef", "#f1b12a"] : ["#d6382f", "#f1b12a", "#2e56d6", "#fbf7ef"] });
      });
    }
  }, [iWon, coop, session.winnerId, session.compatibility]);

  const addFriend = async () => {
    if (!opp) return;
    try { const r = await apiFetch<{ status: string }>("/api/friends", { body: { userId: opp.id } }); setFriendSent(true);
      toast(r.status === "accepted" ? `You and ${opp.nickname} are now friends` : `Friend request sent to ${opp.nickname}`, "success"); }
    catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't send request", "error"); }
  };

  const players = [...state.players].sort((a, b) => a.seat - b.seat);
  const showRounds = !coop && (info?.bestOf ?? false);
  return (
    <div className="space-y-5" data-testid="results">
      <div className="relative overflow-hidden rounded-[26px] px-5 pb-8 pt-9 text-center text-white sm:px-8"
        style={{ background: "radial-gradient(60% 70% at 50% 0%, rgba(255,200,110,.28), transparent 70%), linear-gradient(180deg,#2a211b,#140f0b)",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,.1), inset 0 0 0 1px rgba(255,210,122,.22), 0 6px 0 #0b0806, 0 24px 40px -18px rgba(0,0,0,.7)" }}>
        {/* marquee bulbs along the top edge */}
        <div className="absolute inset-x-6 top-3 flex justify-between" aria-hidden>
          {Array.from({ length: 14 }, (_, i) => (
            <motion.span key={i} className="h-2 w-2 rounded-full bg-[#ffd27a]" animate={{ opacity: [0.25, 1, 0.25] }}
              transition={{ repeat: Infinity, duration: 1.4, delay: (i % 2) * 0.7 }} style={{ boxShadow: "0 0 8px #ffb84a" }} />
          ))}
        </div>
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 200, damping: 14 }}>
          {coop ? <Heart size={44} className="mx-auto text-[#e0598b]" fill="#e0598b" /> : winner ? <Crown size={46} className="mx-auto text-[#ffd27a]" fill="#ffd27a33" /> : <Handshake size={44} className="mx-auto text-[#ffd27a]" />}
          {coop ? (
            <>
              <p className="display-wide mt-3 text-7xl font-bold text-[#ffd27a] sm:text-8xl" style={{ textShadow: "0 0 26px rgba(255,180,70,.5)" }} data-testid="compatibility">{session.compatibility ?? 0}%</p>
              <h1 className="display mt-2 text-2xl font-semibold" data-testid="winner">{compatWord(session.compatibility ?? 0)}</h1>
              <p className="mt-1 text-white/60">{info?.name} compatibility</p>
            </>
          ) : (
            <h1 className="display-wide mt-3 text-5xl font-bold sm:text-6xl" style={{ textShadow: "0 0 24px rgba(255,180,70,.35)" }} data-testid="winner">
              {winner ? (iWon ? "You win!" : `${winner.nickname} wins`) : "It's a draw"}
            </h1>
          )}
          {session.status === "abandoned" && <p className="mt-1 text-white/60">Won by forfeit</p>}
        </motion.div>
        {!coop && (
          <div className="mx-auto mt-8 grid max-w-md grid-cols-2 gap-3">
            {players.map((p, i) => {
              const color = i === 0 ? "#d6382f" : "#f1b12a";
              const won = p.id === session.winnerId;
              return (
                <div key={p.id} className="flex flex-col items-center gap-2 rounded-2xl p-4"
                  style={{ background: "#231a14", boxShadow: won ? `inset 0 0 0 2px ${color}, 0 0 24px ${color}55` : "inset 0 2px 5px rgba(0,0,0,.6)" }}>
                  <Avatar avatar={p.avatar} size={52} />
                  <span className="font-semibold">{p.nickname}</span>
                  <motion.span initial={{ rotateX: -90 }} animate={{ rotateX: 0 }} transition={{ delay: 0.3 + i * 0.15 }}
                    className="display-wide grid h-16 min-w-[4.5rem] place-items-center rounded-xl px-3 text-5xl font-bold tabular-nums"
                    style={{ background: "#0f0b08", color, textShadow: `0 0 16px ${color}99`, boxShadow: "inset 0 3px 6px rgba(0,0,0,.8)" }}>
                    {showRounds ? session.score[p.id]?.rounds ?? 0 : session.score[p.id]?.points ?? 0}</motion.span>
                  <span className="text-sm text-white/55">{showRounds ? `rounds · ${session.score[p.id]?.points ?? 0} pts` : "points"}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Panel>
        <h2 className="display text-xl font-semibold">{info?.family === "duel" && !["rps"].includes(session.gameType) ? "Answers" : "Rounds"}</h2>
        <ul className="mt-3 divide-y divide-[var(--line)]">
          {session.rounds.filter((r) => r.status === "finished").map((r) => {
            const d = describeRound(r, session.gameType, names, state.me.id, session.settings);
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
                <span className="muted w-8 font-semibold">#{r.number}</span>{d.visual}<span className="min-w-0 flex-1">{d.text}</span>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel>
        <h2 className="display text-xl font-semibold">Fairness verification</h2>
        <p className="muted mt-1 text-sm">Your browser just recomputed every seal — each player's locked answers and any hidden server key or board layout — from the revealed values. A seal proves nothing changed after it was locked; it doesn't judge the choice itself.</p>
        <div className="mt-4 space-y-3">
          {session.rounds.filter((r) => r.locks.length || r.server).map((r) => (
            <FairnessCard key={r.id} round={r} gameType={session.gameType} names={names} />
          ))}
          {!session.rounds.some((r) => r.locks.length || r.server) && <p className="muted text-sm">This game has no hidden information — every move was public and checked by the server.</p>}
        </div>
        <button onClick={() => setShowLog(!showLog)} className="focus-ring muted mt-4 rounded text-sm font-semibold hover:text-[var(--text)]" aria-expanded={showLog}>
          {showLog ? "Hide" : "Show"} game log ({session.audit.length} events)
        </button>
        {showLog && (
          <ol className="mt-3 space-y-1.5 border-l-2 border-[var(--line)] pl-4 text-sm">
            {session.audit.map((a, i) => (
              <li key={i}><span className="muted tabular-nums">{new Date(a.at).toLocaleTimeString()}</span>{" "}
                <span className="font-medium">{EVENT[a.event] ?? a.event}</span>{a.actorId && names[a.actorId] ? ` — ${names[a.actorId]}` : ""}
                {a.event === "answer_locked" && <span className="hash muted block">{String(a.details.commitment)}</span>}</li>
            ))}
          </ol>
        )}
      </Panel>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button size="lg" className="w-full sm:flex-1" onClick={onPlayAgain} loading={busy} disabled={state.players.length < 2}><RotateCcw size={20} />{state.players.length < 2 ? "Opponent left" : "Rematch"}</Button>
        {opp && !friendSent && <Button size="lg" variant="secondary" className="w-full sm:w-auto" onClick={addFriend}><UserPlus size={20} />Add {opp.nickname}</Button>}
        <Link href="/dashboard" className="focus-ring btn-tray inline-flex h-14 w-full items-center justify-center rounded-2xl px-6 text-lg font-bold sm:w-auto">Dashboard</Link>
      </div>
      <Chat state={state} refresh={refresh} />
    </div>
  );
}
