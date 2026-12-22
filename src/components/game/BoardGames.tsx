"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import type { RoomState, RoundView } from "@/lib/game/state";
import { apiFetch } from "@/lib/client/api";
import { play } from "@/lib/client/fx";
import { useToast } from "../Providers";
import { Panel } from "../ui";
import { errMsg } from "./GameBoard";
import { PIECE, discFace, hole, plastic, shade } from "./materials";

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

/** Painted wooden game pieces: a red X and a gold O with bevelled edges. */
function Mark({ m, size = 64 }: { m: string; size?: number }) {
  const red = m === "X";
  const fill = red ? PIECE.red : PIECE.gold, edge = shade(fill, -0.42), hi = shade(fill, 0.4);
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden style={{ filter: "drop-shadow(0 4px 3px rgba(0,0,0,.45))" }}>
      {red ? (
        <g strokeLinecap="round">
          <path d="M16 16 L48 48 M48 16 L16 48" stroke={edge} strokeWidth="15" transform="translate(0 2.5)" />
          <path d="M16 16 L48 48 M48 16 L16 48" stroke={fill} strokeWidth="13" />
          <path d="M18 17 L46 45 M46 17 L18 45" stroke={hi} strokeWidth="2.5" opacity=".55" transform="translate(-1 -2)" />
        </g>
      ) : (
        <g fill="none">
          <circle cx="32" cy="34.5" r="17" stroke={edge} strokeWidth="13" />
          <circle cx="32" cy="32" r="17" stroke={fill} strokeWidth="12" />
          <path d="M18 26 A16 16 0 0 1 40 16.5" stroke={hi} strokeWidth="2.5" strokeLinecap="round" opacity=".6" />
        </g>
      )}
    </svg>
  );
}

const WOOD = {
  background: "repeating-linear-gradient(92deg, rgba(0,0,0,.035) 0 3px, transparent 3px 11px), linear-gradient(180deg,#d9ad72,#c58f52)",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.45), 0 6px 0 #7f5426, 0 20px 30px -14px rgba(0,0,0,.6)",
} as React.CSSProperties;

export function TicTacToe({ state, round, refresh, names }: Props) {
  const { send, busy } = useMove(round, refresh);
  const b = round.board!;
  const me = state.me.id;
  const myMark = b.x === me ? "X" : "O";
  const mine = round.turnUserId === me;
  return (
    <Panel className="mx-auto max-w-md">
      <p className="flex items-center justify-center gap-2 text-center font-semibold" aria-live="polite" data-testid="turn">
        {mine ? <>Your turn, you're playing <Mark m={myMark} size={26} /></> : `${names[round.turnUserId!]} is thinking…`}
      </p>
      <div className="mx-auto mt-5 max-w-[22rem] rounded-[22px] p-3.5" style={WOOD}>
        <div className="grid aspect-square grid-cols-3" role="grid" aria-label="Tic tac toe board">
          {(b.cells as (string | null)[]).map((c, i) => (
            <motion.button key={i} role="gridcell" whileTap={{ scale: 0.95 }} disabled={!mine || c !== null || busy !== null}
              onClick={() => send(i)} aria-label={c ? `Square ${i + 1}: ${c}` : `Square ${i + 1}: empty`} data-testid={`cell-${i}`}
              className="group focus-ring grid place-items-center disabled:cursor-default"
              style={{
                /* carved grooves between squares */
                boxShadow: [i % 3 !== 2 && "inset -3px 0 0 -1px rgba(90,55,20,.55), inset -4px 0 0 -1px rgba(255,235,200,.35)", i < 6 && "inset 0 -3px 0 -1px rgba(90,55,20,.55), inset 0 -4px 0 -1px rgba(255,235,200,.35)"].filter(Boolean).join(",") || undefined,
              }}>
              {c ? (
                <motion.span initial={{ scale: 1.5, y: -18, opacity: 0, rotate: -12 }} animate={{ scale: 1, y: 0, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 17 }}>
                  <Mark m={c} size={70} />
                </motion.span>
              ) : mine && busy === null ? (
                <span className="opacity-0 transition group-hover:opacity-35"><Mark m={myMark} size={60} /></span>
              ) : null}
            </motion.button>
          ))}
        </div>
      </div>
    </Panel>
  );
}

export const FACES = ["🌸", "🎧", "🍕", "🚀", "🐼", "🌈", "🎲", "🍩", "🦋", "⚡"];

/** Card back: blue with a fine diamond lattice and a white border, like a deck of playing cards. */
const CARD_BACK: React.CSSProperties = {
  background: [
    "repeating-linear-gradient(45deg, rgba(255,255,255,.16) 0 1.5px, transparent 1.5px 9px)",
    "repeating-linear-gradient(-45deg, rgba(255,255,255,.16) 0 1.5px, transparent 1.5px 9px)",
    "linear-gradient(160deg,#3a63e0,#2246b5)",
  ].join(","),
  border: "5px solid #fbf7ef",
  boxShadow: "0 0 0 1px rgba(0,0,0,.12), 0 4px 0 #cfc6b6, 0 8px 12px -6px rgba(0,0,0,.5)",
};
const CARD_FACE: React.CSSProperties = {
  background: "linear-gradient(170deg,#fffdf8,#f1eadc)",
  boxShadow: "0 0 0 1px rgba(0,0,0,.12), 0 4px 0 #cfc6b6, 0 8px 12px -6px rgba(0,0,0,.5)",
  color: "#2a1d13",
};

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
          <div key={p.id} className={`flex items-center gap-2.5 ${i === 1 ? "flex-row-reverse text-right" : ""}`}>
            <span className="display-wide grid h-12 min-w-[3rem] place-items-center rounded-xl px-2 text-3xl font-bold tabular-nums"
              style={{ background: i === 0 ? "var(--p1)" : "var(--p2)", color: i === 0 ? "var(--p1-ink)" : "var(--p2-ink)", boxShadow: `0 3px 0 ${i === 0 ? "var(--p1-edge)" : "var(--p2-edge)"}` }}>
              {b.scores[p.id] ?? 0}
            </span>
            <span className="text-sm font-semibold">{p.id === me ? "You" : p.nickname}<span className="muted block text-xs font-normal">pairs</span></span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-center font-semibold" aria-live="polite" data-testid="turn">
        {mine ? (b.up.length === 1 ? "Pick one more card" : "Your turn, flip two cards") : `${names[round.turnUserId!]} is flipping…`}
      </p>
      <div className="mx-auto mt-4 grid max-w-lg gap-2.5 sm:gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, perspective: 900 }} role="grid" aria-label="Memory board">
        {Array.from({ length: size }, (_, i) => {
          const face = b.faces[String(i)];
          const shown = face !== undefined;
          const isMatched = matched.has(i);
          const missed = (b.miss as number[]).includes(i);
          return (
            <motion.button key={i} role="gridcell" disabled={!mine || shown || busy !== null} onClick={() => send(i)}
              aria-label={shown ? `Card ${i + 1}: ${FACES[face]}${isMatched ? ", matched" : ""}` : `Card ${i + 1}: face down`}
              data-testid={`card-${i}`}
              animate={{ rotateY: shown ? 180 : 0, y: isMatched ? 0 : shown ? -4 : 0, scale: isMatched ? 0.94 : 1 }}
              whileHover={!shown && mine ? { y: -4, rotate: i % 2 ? 1 : -1 } : undefined}
              transition={{ type: "spring", stiffness: 260, damping: 22 }}
              className="focus-ring relative aspect-[5/7] rounded-xl disabled:cursor-default" style={{ transformStyle: "preserve-3d" }}>
              <span className="absolute inset-0 rounded-xl" style={{ ...CARD_BACK, backfaceVisibility: "hidden" }} />
              <span className="absolute inset-0 grid place-items-center rounded-xl text-4xl sm:text-5xl"
                style={{ ...CARD_FACE, backfaceVisibility: "hidden", transform: "rotateY(180deg)", opacity: isMatched ? 0.6 : 1,
                  outline: missed ? "3px solid var(--p1)" : isMatched ? "3px solid var(--felt)" : undefined, outlineOffset: -3 }}>
                {shown && (
                  <>
                    <span className="absolute left-1.5 top-1 text-xs">{FACES[face]}</span>
                    {FACES[face]}
                    <span className="absolute bottom-1 right-1.5 rotate-180 text-xs">{FACES[face]}</span>
                  </>
                )}
              </span>
            </motion.button>
          );
        })}
      </div>
    </Panel>
  );
}

/** Connect Four: a blue plastic frame on two feet; discs drop through the holes. */
export function ConnectFour({ state, round, refresh, names }: Props) {
  const { send, busy } = useMove(round, refresh);
  const b = round.board!;
  const me = state.me.id;
  const mine = round.turnUserId === me;
  const myColor = b.red === me ? "R" : "Y";
  const cells = b.cells as (string | null)[];
  const [hover, setHover] = useState<number | null>(null);
  const full = (c: number) => cells[c] !== null;
  const hex = (v: string) => (v === "R" ? PIECE.red : PIECE.gold);
  const canPlay = mine && busy === null;
  return (
    <Panel className="mx-auto max-w-lg">
      <p className="flex items-center justify-center gap-2 text-center font-semibold" aria-live="polite" data-testid="turn">
        {mine ? <>Your turn <span className="inline-block h-5 w-5 rounded-full" style={{ background: discFace(hex(myColor)) }} /></> : `${names[round.turnUserId!]} is thinking…`}
      </p>
      <div className="relative mx-auto mt-3 max-w-[27rem] px-1 pb-5" onMouseLeave={() => setHover(null)}>
        {/* the disc in your hand, hovering over the chosen column */}
        <div className="grid h-11 grid-cols-7 gap-1.5 px-2.5 sm:h-14 sm:gap-2" aria-hidden>
          {Array.from({ length: 7 }, (_, c) => (
            <span key={c} className="grid place-items-end">
              {canPlay && hover === c && !full(c) && (
                <motion.span layoutId="hand-disc" className="aspect-square w-full rounded-full" style={{ background: discFace(hex(myColor)), boxShadow: "0 6px 8px -2px rgba(0,0,0,.45)" }}
                  animate={{ y: [0, -3, 0] }} transition={{ y: { repeat: Infinity, duration: 1.2 } }} />
              )}
            </span>
          ))}
        </div>
        <div className="relative grid grid-cols-7 gap-1.5 rounded-[18px] p-2.5 sm:gap-2" style={plastic("#2e56d6")}
          role="grid" aria-label="Connect four board">
          {Array.from({ length: 7 }, (_, c) => (
            <button key={c} type="button" role="gridcell" disabled={!mine || full(c) || busy !== null} onClick={() => send(c)}
              onMouseEnter={() => setHover(c)} onFocus={() => setHover(c)} data-testid={`col-${c}`} aria-label={`Drop in column ${c + 1}${full(c) ? " (full)" : ""}`}
              className="focus-ring col-span-1 flex flex-col gap-1.5 rounded-xl disabled:cursor-default sm:gap-2"
              style={{ background: canPlay && hover === c && !full(c) ? "rgba(255,255,255,.1)" : "transparent" }}>
              {Array.from({ length: 6 }, (_, r) => {
                const v = cells[r * 7 + c];
                return (
                  <span key={r} className="relative aspect-square w-full overflow-hidden rounded-full" style={hole}>
                    {v && <motion.span initial={{ y: -(r + 2) * 52 }} animate={{ y: 0 }} transition={{ type: "spring", stiffness: 300, damping: 15, mass: 0.9 }}
                      className="absolute inset-[3%] rounded-full" style={{ background: discFace(hex(v)) }} />}
                  </span>
                );
              })}
            </button>
          ))}
        </div>
        {/* feet */}
        <span className="absolute bottom-0 left-0 h-6 w-9 rounded-b-lg rounded-t-sm" style={plastic("#2549bd")} aria-hidden />
        <span className="absolute bottom-0 right-0 h-6 w-9 rounded-b-lg rounded-t-sm" style={plastic("#2549bd")} aria-hidden />
      </div>
    </Panel>
  );
}
