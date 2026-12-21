"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { X, Circle } from "lucide-react";
import type { RoomState, RoundView } from "@/lib/game/state";
import { apiFetch } from "@/lib/client/api";
import { play } from "@/lib/client/fx";
import { useToast } from "../Providers";
import { Panel } from "../ui";
import { errMsg } from "./GameBoard";

type Props = { state: RoomState; round: RoundView; refresh: () => Promise<void>; names: Record<string, string> };

function useMove(round: RoundView, refresh: () => Promise<void>) {
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);
  const send = async (cell: number) => {
    if (busy !== null) return;
    setBusy(cell);
    try {
      const r = await apiFetch<{ result: any }>(`/api/rounds/${round.id}/move`, { body: { cell, clientMoveId: crypto.randomUUID() } });
      play(r.result?.pair === true ? "win" : "tap");
      await refresh();
    } catch (e) { toast(errMsg(e), "error"); }
    finally { setBusy(null); }
  };
  return { send, busy };
}

const Mark = ({ m, size = 44 }: { m: string; size?: number }) =>
  m === "X" ? <X size={size} strokeWidth={3} style={{ color: "var(--p1)" }} /> : <Circle size={size * 0.82} strokeWidth={3.4} style={{ color: "var(--p2)" }} />;

export function TicTacToe({ state, round, refresh, names }: Props) {
  const { send, busy } = useMove(round, refresh);
  const b = round.board!;
  const me = state.me.id;
  const myMark = b.x === me ? "X" : "O";
  const mine = round.turnUserId === me;
  return (
    <Panel className="mx-auto max-w-md">
      <p className="text-center font-semibold" aria-live="polite" data-testid="turn">
        {mine ? <>Your turn — you're <span className="inline-flex align-middle"><Mark m={myMark} size={18} /></span></> : `${names[round.turnUserId!]} is thinking…`}
      </p>
      <div className="mx-auto mt-5 grid aspect-square max-w-[22rem] grid-cols-3 gap-2.5" role="grid" aria-label="Tic tac toe board">
        {(b.cells as (string | null)[]).map((c, i) => (
          <motion.button key={i} role="gridcell" whileTap={{ scale: 0.94 }} disabled={!mine || c !== null || busy !== null}
            onClick={() => send(i)} aria-label={c ? `Square ${i + 1}: ${c}` : `Square ${i + 1}: empty`} data-testid={`cell-${i}`}
            className="focus-ring grid place-items-center rounded-2xl transition enabled:hover:brightness-110 disabled:cursor-default"
            style={{ background: "var(--surface-2)" }}>
            {c && <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }}><Mark m={c} /></motion.span>}
          </motion.button>
        ))}
      </div>
    </Panel>
  );
}

export const FACES = ["🌸", "🎧", "🍕", "🚀", "🐼", "🌈", "🎲", "🍩", "🦋", "⚡"];

export function Memory({ state, round, refresh, names }: Props) {
  const { send, busy } = useMove(round, refresh);
  const b = round.board!;
  const me = state.me.id;
  const mine = round.turnUserId === me;
  const matched = new Set<number>(b.matched);
  const size: number = b.size;
  const cols = size === 12 ? 4 : size === 16 ? 4 : 5;
  const ordered = [...state.players].sort((a, z) => a.seat - z.seat);
  return (
    <Panel>
      <div className="flex items-center justify-between gap-3">
        {ordered.map((p, i) => (
          <div key={p.id} className={`flex items-baseline gap-2 ${i === 1 ? "flex-row-reverse text-right" : ""}`}>
            <span className="display-wide text-3xl font-extrabold" style={{ color: i === 0 ? "var(--p1)" : "var(--p2)" }}>{b.scores[p.id] ?? 0}</span>
            <span className="muted text-sm">{p.id === me ? "You" : p.nickname}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-center font-semibold" aria-live="polite" data-testid="turn">
        {mine ? (b.up.length === 1 ? "Pick one more card" : "Your turn — flip two cards") : `${names[round.turnUserId!]} is flipping…`}
      </p>
      <div className="mx-auto mt-4 grid max-w-lg gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }} role="grid" aria-label="Memory board">
        {Array.from({ length: size }, (_, i) => {
          const face = b.faces[String(i)];
          const shown = face !== undefined;
          const isMatched = matched.has(i);
          return (
            <motion.button key={i} role="gridcell" disabled={!mine || shown || busy !== null} onClick={() => send(i)}
              aria-label={shown ? `Card ${i + 1}: ${FACES[face]}${isMatched ? ", matched" : ""}` : `Card ${i + 1}: face down`}
              data-testid={`card-${i}`}
              animate={{ rotateY: shown ? 180 : 0 }} transition={{ duration: 0.3 }}
              className="focus-ring relative aspect-square rounded-xl disabled:cursor-default" style={{ transformStyle: "preserve-3d" }}>
              <span className="absolute inset-0 grid place-items-center rounded-xl seal" style={{ backfaceVisibility: "hidden" }}>
                <span className="h-3 w-3 rounded-full bg-[var(--brand)] opacity-60" />
              </span>
              <span className="absolute inset-0 grid place-items-center rounded-xl text-3xl sm:text-4xl"
                style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)", background: "var(--surface-2)",
                  boxShadow: isMatched ? "inset 0 0 0 2px var(--p1)" : (b.miss as number[]).includes(i) ? "inset 0 0 0 2px var(--p2)" : undefined,
                  opacity: isMatched ? 0.55 : 1 }}>
                {shown ? FACES[face] : ""}
              </span>
            </motion.button>
          );
        })}
      </div>
    </Panel>
  );
}

/** Connect Four: drop discs; the server applies gravity and checks for four in a row. */
export function ConnectFour({ state, round, refresh, names }: Props) {
  const { send, busy } = useMove(round, refresh);
  const b = round.board!;
  const me = state.me.id;
  const mine = round.turnUserId === me;
  const myColor = b.red === me ? "R" : "Y";
  const cells = b.cells as (string | null)[];
  const [hover, setHover] = useState<number | null>(null);
  const full = (c: number) => cells[c] !== null;
  const disc = (v: string) => (v === "R" ? "#ef4444" : "#facc15");
  return (
    <Panel className="mx-auto max-w-lg">
      <p className="flex items-center justify-center gap-2 text-center font-semibold" aria-live="polite" data-testid="turn">
        {mine ? <>Your turn <span className="inline-block h-4 w-4 rounded-full" style={{ background: disc(myColor) }} /></> : `${names[round.turnUserId!]} is thinking…`}
      </p>
      <div className="mx-auto mt-5 grid max-w-[26rem] grid-cols-7 gap-1.5 rounded-2xl p-2.5 sm:gap-2" style={{ background: "#1d4ed8" }}
        role="grid" aria-label="Connect four board" onMouseLeave={() => setHover(null)}>
        {Array.from({ length: 7 }, (_, c) => (
          <button key={c} type="button" role="gridcell" disabled={!mine || full(c) || busy !== null} onClick={() => send(c)}
            onMouseEnter={() => setHover(c)} data-testid={`col-${c}`} aria-label={`Drop in column ${c + 1}${full(c) ? " (full)" : ""}`}
            className="focus-ring col-span-1 flex flex-col gap-1.5 rounded-xl disabled:cursor-default sm:gap-2"
            style={{ background: mine && hover === c && !full(c) ? "rgba(255,255,255,.12)" : "transparent" }}>
            {Array.from({ length: 6 }, (_, r) => {
              const v = cells[r * 7 + c];
              return (
                <span key={r} className="relative aspect-square w-full rounded-full" style={{ background: "var(--bg)" }}>
                  {v && <motion.span initial={{ y: -(r + 1) * 46, opacity: 0.6 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 380, damping: 22 }}
                    className="absolute inset-0 rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, #ffffff66, ${disc(v)} 60%)` }} />}
                </span>
              );
            })}
          </button>
        ))}
      </div>
    </Panel>
  );
}
