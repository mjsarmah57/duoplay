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

// ---------------------------------------------------------------------
// Dots and Boxes — pen on graph paper
// ---------------------------------------------------------------------
const INK: Record<string, string> = { R: "#c8302a", Y: "#b7790b" };

export function DotsBoxes({ state, round, refresh, names }: Props) {
  const { send, busy } = useMove(round, refresh);
  const b = round.board!;
  const me = state.me.id;
  const myColor = b.R === me ? "R" : "Y";
  const mine = round.turnUserId === me && busy === null;
  const n: number = b.size, H = (n + 1) * n;
  const lines = b.lines as (string | null)[];
  const boxes = b.boxes as (string | null)[];
  const last = b.last as { line: number; boxes: number; color: string } | null;
  const seg = (i: number): [number, number, number, number] => i < H
    ? [i % n, Math.floor(i / n), i % n + 1, Math.floor(i / n)]
    : [(i - H) % (n + 1), Math.floor((i - H) / (n + 1)), (i - H) % (n + 1), Math.floor((i - H) / (n + 1)) + 1];
  const who = (c: string) => (b[c] === me ? "You" : names[b[c]] ?? "They");
  const pad = 0.45;
  return (
    <Panel className="mx-auto max-w-xl">
      <div className="flex items-center justify-between gap-3">
        {(["R", "Y"] as const).map((c) => (
          <span key={c} className={`flex items-center gap-2 text-sm font-semibold ${c === "Y" ? "flex-row-reverse" : ""}`}>
            <span className="display-wide grid h-10 min-w-[2.5rem] place-items-center rounded-lg px-2 text-2xl font-bold tabular-nums text-white"
              style={{ background: c === "R" ? "var(--p1)" : "var(--p2)", color: c === "R" ? "#fff" : "var(--p2-ink)", boxShadow: `0 3px 0 ${c === "R" ? "var(--p1-edge)" : "var(--p2-edge)"}` }}>{b.scores[c]}</span>
            {who(c)}
          </span>
        ))}
      </div>
      <p className="mt-3 text-center font-semibold" aria-live="polite" data-testid="turn">
        {round.turnUserId === me ? (last && last.color === myColor && last.boxes ? "Box closed — go again" : "Your turn — draw a line") : `${names[round.turnUserId!]} is drawing…`}
      </p>
      <div className="mx-auto mt-4 max-w-md -rotate-[0.6deg] rounded-sm p-2" style={{
        background: "linear-gradient(#fdfcf7,#f7f3e8)", boxShadow: "0 1px 0 rgba(0,0,0,.08), 0 14px 22px -12px rgba(0,0,0,.55)" }}>
        <svg viewBox={`${-pad} ${-pad} ${n + pad * 2} ${n + pad * 2}`} className="block w-full" role="grid" aria-label="Dots and boxes">
          <defs>
            <pattern id="graph" width={1 / 4} height={1 / 4} patternUnits="userSpaceOnUse" x={-pad} y={-pad}>
              <path d={`M${1 / 4} 0V${1 / 4}M0 ${1 / 4}H${1 / 4}`} stroke="#7aa7d6" strokeOpacity=".28" strokeWidth=".012" />
            </pattern>
          </defs>
          <rect x={-pad} y={-pad} width={n + pad * 2} height={n + pad * 2} fill="url(#graph)" />
          {boxes.map((c, i) => c && (
            <motion.g key={`b${i}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <rect x={i % n + 0.06} y={Math.floor(i / n) + 0.06} width=".88" height=".88" fill={INK[c]} fillOpacity=".16" />
              <text x={i % n + 0.5} y={Math.floor(i / n) + 0.63} textAnchor="middle" fontSize=".42" fontFamily="var(--font-chalk)" fontWeight="700" fill={INK[c]}>
                {(state.players.find((x) => x.id === b[c])?.nickname ?? "?").slice(0, 1).toUpperCase()}</text>
            </motion.g>
          ))}
          {lines.map((c, i) => {
            const [x1, y1, x2, y2] = seg(i);
            if (c) return (
              <motion.line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={INK[c]} strokeWidth={last?.line === i ? 0.1 : 0.08} strokeLinecap="round"
                initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.25 }} data-testid={`line-${i}`} data-owner={c} />
            );
            return (
              <g key={i} className={mine ? "group cursor-pointer" : ""} role="button" tabIndex={mine ? 0 : -1} aria-label={`Line ${i + 1}`} data-testid={`line-${i}`}
                onClick={() => mine && send(i)} onKeyDown={(e) => { if (mine && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); send(i); } }}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth=".34" />
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#8a7a66" strokeOpacity=".22" strokeWidth=".025" strokeDasharray=".06 .08" />
                {mine && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={INK[myColor]} strokeWidth=".08" strokeLinecap="round" className="opacity-0 transition group-hover:opacity-40 group-focus:opacity-60" />}
              </g>
            );
          })}
          {Array.from({ length: (n + 1) * (n + 1) }, (_, i) => (
            <circle key={`d${i}`} cx={i % (n + 1)} cy={Math.floor(i / (n + 1))} r=".07" fill="#2a1d13" />
          ))}
        </svg>
      </div>
      <p className="muted mt-3 text-center text-xs">Close a box to score it and draw again. Most boxes wins.</p>
    </Panel>
  );
}

// ---------------------------------------------------------------------
// Reversi — two-sided discs on green felt
// ---------------------------------------------------------------------
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
/** Same rule as the database (private.reversi_flips) — used only to show hints. */
export function reversiFlips(cells: (string | null)[], idx: number, color: string) {
  if (cells[idx]) return [];
  const out: number[] = [];
  for (const [dr, dc] of DIRS) {
    const line: number[] = [];
    let r = Math.floor(idx / 8) + dr, c = (idx % 8) + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const v = cells[r * 8 + c];
      if (!v) break;
      if (v === color) { out.push(...line); break; }
      line.push(r * 8 + c); r += dr; c += dc;
    }
  }
  return out;
}

function Disc({ color, flip }: { color: string; flip: boolean }) {
  const face = (c: string) => discFace(c === "R" ? PIECE.red : PIECE.gold);
  return (
    <motion.span className="relative block h-[82%] w-[82%]" style={{ transformStyle: "preserve-3d" }}
      initial={flip ? { rotateY: 180 } : false} animate={{ rotateY: 0 }} transition={{ duration: 0.45 }}>
      <span className="absolute inset-0 rounded-full" style={{ background: face(color), backfaceVisibility: "hidden", boxShadow: "0 3px 4px rgba(0,0,0,.5)" }} />
      <span className="absolute inset-0 rounded-full" style={{ background: face(color === "R" ? "Y" : "R"), backfaceVisibility: "hidden", transform: "rotateY(180deg)" }} />
    </motion.span>
  );
}

export function Reversi({ state, round, refresh, names }: Props) {
  const { send, busy } = useMove(round, refresh);
  const b = round.board!;
  const me = state.me.id;
  const myColor = b.R === me ? "R" : "Y";
  const mine = round.turnUserId === me && busy === null;
  const cells = b.cells as (string | null)[];
  const flipped = new Set<number>((b.last?.flips as number[]) ?? []);
  const legal = mine ? new Set(cells.map((_, i) => i).filter((i) => reversiFlips(cells, i, myColor).length > 0)) : new Set<number>();
  const who = (c: string) => (b[c] === me ? "You" : names[b[c]] ?? "They");
  return (
    <Panel className="mx-auto max-w-xl">
      <div className="flex items-center justify-between gap-3">
        {(["R", "Y"] as const).map((c) => (
          <span key={c} className={`flex items-center gap-2 text-sm font-semibold ${c === "Y" ? "flex-row-reverse" : ""}`}>
            <span className="h-7 w-7 rounded-full" style={{ background: discFace(c === "R" ? PIECE.red : PIECE.gold), boxShadow: "0 2px 3px rgba(0,0,0,.4)" }} />
            <span className="display-wide text-2xl font-bold tabular-nums">{b.counts[c]}</span>{who(c)}
          </span>
        ))}
      </div>
      <p className="mt-3 text-center font-semibold" aria-live="polite" data-testid="turn">
        {round.turnUserId === me ? (b.last?.pass && b.last.color === myColor ? "They had no move — your turn again" : "Your turn — place a disc") : `${names[round.turnUserId!]} is thinking…`}
      </p>
      <div className="mx-auto mt-4 max-w-[28rem] rounded-[16px] p-3" style={{
        background: "linear-gradient(180deg,#4a3324,#2f2017)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.12), 0 6px 0 #1a110b, 0 18px 28px -12px rgba(0,0,0,.6)" }}>
        <div className="grid aspect-square grid-cols-8 overflow-hidden rounded-md" role="grid" aria-label="Reversi board"
          style={{ background: "radial-gradient(120% 90% at 40% 30%, #2f9a5f, #1e6e43)", boxShadow: "inset 0 2px 8px rgba(0,0,0,.5)" }}>
          {cells.map((c, i) => (
            <button key={i} type="button" role="gridcell" disabled={!legal.has(i)} onClick={() => send(i)} data-testid={`sq-${i}`}
              aria-label={`Square ${String.fromCharCode(97 + (i % 8))}${Math.floor(i / 8) + 1}: ${c ? (c === "R" ? "red" : "gold") : legal.has(i) ? "you can play here" : "empty"}`}
              className="focus-ring group grid place-items-center disabled:cursor-default"
              style={{ boxShadow: "inset -1px -1px 0 rgba(0,0,0,.28), inset 1px 1px 0 rgba(255,255,255,.06)" }}>
              {c ? <Disc key={`${i}${c}`} color={c} flip={flipped.has(i)} />
                : legal.has(i) && <span className="h-[26%] w-[26%] rounded-full bg-black/25 transition group-hover:scale-[2.4] group-hover:opacity-60"
                    style={{ background: myColor === "R" ? PIECE.red : PIECE.gold, opacity: 0.45 }} />}
            </button>
          ))}
        </div>
      </div>
      <p className="muted mt-3 text-center text-xs">Trap your opponent's discs between yours to flip them. No move? Your turn is skipped.</p>
    </Panel>
  );
}
