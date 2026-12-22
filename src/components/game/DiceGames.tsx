"use client";
/** Ludo and Snakes & Ladders: printed boards, glossy pawns and a real-looking die. */
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { RoomState, RoundView } from "@/lib/game/state";
import { apiFetch } from "@/lib/client/api";
import { play } from "@/lib/client/fx";
import { useToast } from "../Providers";
import { Panel } from "../ui";
import { errMsg } from "./GameBoard";
import { PIECE, glossy, shade } from "./materials";

type Props = { state: RoomState; round: RoundView; refresh: () => Promise<void>; names: Record<string, string> };
const COLOR: Record<string, string> = { R: PIECE.red, Y: PIECE.gold };

function useAction(round: RoundView, refresh: () => Promise<void>) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const send = async (cell: number) => {
    if (busy) return null; setBusy(true);
    try {
      const r = await apiFetch<{ result: any }>(`/api/rounds/${round.id}/move`, { body: { cell, clientMoveId: crypto.randomUUID() } });
      await refresh(); return r.result;
    } catch (e) { toast(errMsg(e), "error"); return null; }
    finally { setBusy(false); }
  };
  return { send, busy };
}

// ---------------------------------------------------------------------
// The die
// ---------------------------------------------------------------------
const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

/** An ivory die with drilled pips. Tumbles while `rolling`. */
export function Die({ value, rolling, size = 64, color }: { value: number | null; rolling?: boolean; size?: number; color?: string }) {
  const [face, setFace] = useState(value ?? 6);
  useEffect(() => {
    if (!rolling) { if (value) setFace(value); return; }
    const t = setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 80);
    return () => clearInterval(t);
  }, [rolling, value]);
  return (
    <motion.span className="relative inline-block shrink-0" style={{ width: size, height: size }} aria-label={value ? `Die shows ${value}` : "Die"}
      animate={rolling ? { rotate: [0, -25, 20, -12, 8, 0], y: [0, -14, 0, -6, 0] } : { rotate: 0, y: 0 }}
      transition={rolling ? { duration: 0.6, repeat: Infinity } : { type: "spring", stiffness: 400, damping: 14 }}>
      <svg viewBox="0 0 100 100" width={size} height={size} style={{ filter: "drop-shadow(0 6px 5px rgba(0,0,0,.45))" }}>
        <defs>
          <linearGradient id="die-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fffdf7" /><stop offset="1" stopColor="#e7ddca" /></linearGradient>
          <radialGradient id="die-pip" cx=".4" cy=".35" r=".7"><stop offset="0" stopColor="#4a3a2c" /><stop offset="1" stopColor="#0f0a06" /></radialGradient>
        </defs>
        <rect x="4" y="8" width="92" height="88" rx="20" fill="#cbbd9f" />
        <rect x="4" y="4" width="92" height="88" rx="20" fill="url(#die-face)" stroke={color ?? "transparent"} strokeWidth={color ? 4 : 0} />
        {PIPS[face].map(([x, y], i) => <circle key={i} cx={x} cy={y - 2} r="8.5" fill={face === 1 ? "#b3261e" : "url(#die-pip)"} />)}
      </svg>
    </motion.span>
  );
}

/** Die + the action under it; the die itself is the roll button. */
function DiceTray({ canRoll, value, rolling, onRoll, myColor, hint }: { canRoll: boolean; value: number | null; rolling: boolean; onRoll: () => void; myColor: string; hint: string }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <button type="button" onClick={onRoll} disabled={!canRoll} aria-label="Roll the die" data-testid="roll"
        className="focus-ring well grid h-28 w-28 place-items-center rounded-full transition enabled:hover:scale-105 disabled:cursor-default"
        style={canRoll ? { boxShadow: `inset 0 2px 6px rgb(var(--shadow) / .35), 0 0 0 3px ${COLOR[myColor]}, 0 0 22px ${COLOR[myColor]}66` } : undefined}>
        <Die value={value} rolling={rolling} size={70} />
      </button>
      <p className="text-center text-sm font-semibold" aria-live="polite" data-testid="turn">{hint}</p>
    </div>
  );
}

/** A glossy playing piece that fills its box. */
function Pawn({ color, glow }: { color: string; glow?: boolean }) {
  return (
    <span className="block h-full w-full rounded-full" style={{
      background: glossy(color),
      boxShadow: `0 2px 3px rgba(0,0,0,.55), 0 0 0 2px ${shade(color, -0.45)}${glow ? ", 0 0 0 4px #fff, 0 0 14px 4px #fff" : ""}`,
    }} />
  );
}

// ---------------------------------------------------------------------
// Ludo
// ---------------------------------------------------------------------
/** The 52-square loop on a 15×15 board, from red's start square. [row, col] */
const LOOP: [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7],
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14],
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [14, 7],
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0], [6, 0],
];
const START = { R: 0, Y: 26 } as const;
const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
const HOME_COL = { R: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], Y: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]] } as Record<string, [number, number][]>;
const HOME = { R: [7, 6.25], Y: [7, 7.75] } as Record<string, [number, number]>;
const YARD = { R: [[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]], Y: [[10.5, 10.5], [10.5, 12.5], [12.5, 10.5], [12.5, 12.5]] } as Record<string, [number, number][]>;
const QUAD = { red: "#d6382f", green: "#2f9a4f", gold: "#f1b12a", blue: "#2e56d6" };

/** Board coordinates (row, col in cell units, cell centre) of token `i` of colour `c` at progress `p`. */
function spot(c: "R" | "Y", i: number, p: number): [number, number] {
  if (p === -1) { const [r, k] = YARD[c][i]; return [r + 0.5, k + 0.5]; }
  if (p === 56) { const [r, k] = HOME[c]; return [r + 0.5 + (i % 2 ? 0.28 : -0.28), k + 0.5]; }
  if (p >= 51) { const [r, k] = HOME_COL[c][p - 51]; return [r + 0.5, k + 0.5]; }
  const [r, k] = LOOP[(START[c] + p) % 52];
  return [r + 0.5, k + 0.5];
}

function LudoPrint() {
  const cell = (r: number, c: number, fill: string, key: string, star?: boolean) => (
    <g key={key}>
      <rect x={c} y={r} width="1" height="1" fill={fill} stroke="#3a2a1c" strokeOpacity=".35" strokeWidth=".04" />
      {star && <path transform={`translate(${c + 0.5} ${r + 0.5}) scale(.34)`} d="M0-1 .29-.4.95-.31.48.15.59.81 0 .5-.59.81-.48.15-.95-.31-.29-.4z" fill="#3a2a1c" fillOpacity=".45" />}
    </g>
  );
  const yard = (r: number, c: number, color: string) => (
    <g key={`y${r}${c}`}>
      <rect x={c} y={r} width="6" height="6" fill={color} />
      <rect x={c + 0.8} y={r + 0.8} width="4.4" height="4.4" rx=".5" fill="#fbf7ef" />
      {[[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]].map(([dr, dc]) => (
        <circle key={`${dr}${dc}`} cx={c + dc + 0.5} cy={r + dr + 0.5} r=".62" fill={color} fillOpacity=".25" stroke={color} strokeWidth=".08" />
      ))}
    </g>
  );
  return (
    <svg viewBox="0 0 15 15" className="absolute inset-0 h-full w-full overflow-hidden rounded-md" aria-hidden>
      <rect width="15" height="15" fill="#fbf7ef" />
      {yard(0, 0, QUAD.red)}{yard(0, 9, QUAD.green)}{yard(9, 9, QUAD.gold)}{yard(9, 0, QUAD.blue)}
      {LOOP.map(([r, c], i) => cell(r, c, i === 0 ? QUAD.red : i === 13 ? QUAD.green : i === 26 ? QUAD.gold : i === 39 ? QUAD.blue : "#fbf7ef", `l${i}`, SAFE.includes(i) && ![0, 13, 26, 39].includes(i)))}
      {[1, 2, 3, 4, 5].map((k) => cell(7, k, QUAD.red, `hr${k}`))}
      {[1, 2, 3, 4, 5].map((k) => cell(k, 7, QUAD.green, `hg${k}`))}
      {[9, 10, 11, 12, 13].map((k) => cell(7, k, QUAD.gold, `hy${k}`))}
      {[9, 10, 11, 12, 13].map((k) => cell(k, 7, QUAD.blue, `hb${k}`))}
      {/* the finish: four triangles */}
      <path d="M6 6 L7.5 7.5 L6 9Z" fill={QUAD.red} /><path d="M6 6 L9 6 L7.5 7.5Z" fill={QUAD.green} />
      <path d="M9 6 L9 9 L7.5 7.5Z" fill={QUAD.gold} /><path d="M6 9 L9 9 L7.5 7.5Z" fill={QUAD.blue} />
      <rect width="15" height="15" fill="none" stroke="#3a2a1c" strokeOpacity=".5" strokeWidth=".08" />
    </svg>
  );
}

export function Ludo({ state, round, refresh, names }: Props) {
  const { send, busy } = useAction(round, refresh);
  const b = round.board!;
  const me = state.me.id;
  const myColor: "R" | "Y" = b.R === me ? "R" : "Y";
  const mine = round.turnUserId === me;
  const canRoll = mine && b.phase === "roll" && !busy;
  const canMove = mine && b.phase === "move" && !busy;
  const legal = new Set<number>(b.legal ?? []);
  const [rolling, setRolling] = useState(false);
  const roll = async () => {
    setRolling(true); play("tap");
    const r = await send(-1);
    setTimeout(() => setRolling(false), 350);
    if (r) play(r.dice === 6 ? "high" : "tick");
  };
  const moveToken = async (i: number) => {
    const r = await send(i);
    if (r) play(r.captured ? "win" : r.to === 56 ? "win" : "tap");
  };
  // only one token can move: move it for you after a beat, like most Ludo apps
  const autoKey = useRef<number | null>(null);
  useEffect(() => {
    if (!canMove || legal.size !== 1 || autoKey.current === b.rolls) return;
    autoKey.current = b.rolls;
    const only = [...legal][0];
    const t = setTimeout(() => moveToken(only), 700);
    return () => { clearTimeout(t); autoKey.current = null; };   // interrupted: allow it to be scheduled again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canMove, b.rolls, legal.size]);
  const last = b.last as any;
  const who = (c: string) => (b[c] === me ? "You" : names[b[c]] ?? "They");
  const lastText = !last ? null
    : last.kind === "three_sixes" ? `${who(last.color)} rolled three sixes — turn lost`
    : last.kind === "no_move" ? `${who(last.color)} rolled ${last.dice} — no move`
    : last.captured ? `${who(last.color)} captured a token!`
    : last.to === 56 ? `${who(last.color)} got a token home!` : null;
  const hint = mine
    ? b.phase === "roll" ? (b.sixes ? "Six! Roll again" : "Your turn — tap the die") : legal.size > 1 ? `You rolled ${b.dice} — pick a token` : `You rolled ${b.dice} — moving your token…`
    : `${names[round.turnUserId!]} is ${b.phase === "roll" ? "rolling" : "moving"}…`;
  const home = (c: string) => (b.tokens[c] as number[]).filter((p) => p === 56).length;

  // group tokens per square so stacked pawns fan out
  const placed: { c: "R" | "Y"; i: number; p: number; at: [number, number] }[] = [];
  (["R", "Y"] as const).forEach((c) => (b.tokens[c] as number[]).forEach((p, i) => placed.push({ c, i, p, at: spot(c, i, p) })));
  const stack = new Map<string, number>();
  placed.forEach((t) => { const k = t.at.join(); stack.set(k, (stack.get(k) ?? 0) + 1); });
  const seen = new Map<string, number>();

  return (
    <Panel>
      <div className="grid items-center gap-5 md:grid-cols-[1fr_auto]">
        <div className="mx-auto w-full max-w-[34rem] rounded-[16px] p-2.5 sm:p-3" style={{
          background: "linear-gradient(180deg,#b07a46,#8a5a2f 50%,#6e4522)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.3), 0 6px 0 #4a2d14, 0 20px 30px -14px rgba(0,0,0,.6)" }}>
          <div className="relative aspect-square rounded-md" role="grid" aria-label="Ludo board">
            <LudoPrint />
            {placed.map((t) => {
              const k = t.at.join(); const n = stack.get(k)!; const j = seen.get(k) ?? 0; seen.set(k, j + 1);
              const off = n > 1 && t.p !== -1 ? (j - (n - 1) / 2) * 0.22 : 0;
              const mineToken = t.c === myColor;
              const can = canMove && mineToken && legal.has(t.i);
              return (
                <motion.button key={`${t.c}${t.i}`} type="button" disabled={!can} onClick={() => moveToken(t.i)}
                  data-testid={`token-${t.c}-${t.i}`} aria-label={`${t.c === "R" ? "Red" : "Gold"} token ${t.i + 1}: ${t.p === -1 ? "in base" : t.p === 56 ? "home" : `square ${t.p}`}${can ? ", can move" : ""}`}
                  className="focus-ring absolute grid place-items-center rounded-full disabled:cursor-default"
                  style={{ width: "6.2%", height: "6.2%", zIndex: can ? 5 : 2, x: "-50%", y: "-50%" }}
                  animate={{ left: `${((t.at[1] + off) / 15) * 100}%`, top: `${((t.at[0] - (can ? 0.12 : 0)) / 15) * 100}%`, scale: can ? 1.12 : 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 22 }}>
                  <motion.span animate={can ? { y: [0, -3, 0] } : { y: 0 }} transition={{ repeat: can ? Infinity : 0, duration: 0.9 }} className="block h-full w-full">
                    <Pawn color={COLOR[t.c]} glow={can} />
                  </motion.span>
                </motion.button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-row items-center justify-center gap-6 md:flex-col">
          <DiceTray canRoll={canRoll} value={b.dice} rolling={rolling} onRoll={roll} myColor={myColor} hint={hint} />
          <dl className="grid grid-cols-2 gap-2 text-center text-xs">
            {(["R", "Y"] as const).map((c) => (
              <div key={c} className="well rounded-xl px-3 py-2">
                <dt className="flex items-center justify-center gap-1.5 font-semibold"><span className="h-3 w-3 rounded-full" style={{ background: glossy(COLOR[c]) }} />{who(c)}</dt>
                <dd className="display mt-0.5 text-lg font-semibold tabular-nums">{home(c)}/{b.tokens[c].length} home</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {lastText && <p className="muted mt-3 text-center text-sm" aria-live="polite">{lastText}</p>}
      <p className="muted mt-2 text-center text-xs">6 to leave base · 6, a capture or reaching home rolls again · ★ squares are safe · exact count to finish</p>
    </Panel>
  );
}

// ---------------------------------------------------------------------
// Snakes & Ladders
// ---------------------------------------------------------------------
/** Centre of square k (1..100) in board units (10×10, 1 at bottom-left, rows snake). */
function sq(k: number): [number, number] {
  const r = Math.floor((k - 1) / 10), i = (k - 1) % 10;
  const col = r % 2 === 0 ? i : 9 - i;
  return [col + 0.5, 9 - r + 0.5];
}
const LADDERS: [number, number][] = [[1, 38], [4, 14], [9, 31], [21, 42], [28, 84], [36, 44], [51, 67], [71, 91], [80, 100]];
const SNAKES: [number, number][] = [[16, 6], [47, 26], [49, 11], [56, 53], [62, 19], [64, 60], [87, 24], [93, 73], [95, 75], [98, 78]];
const TILE_COLORS = ["#f6e7c8", "#e9cf9e"];
const SNAKE_COLORS = ["#2f9a4f", "#7c4bc4", "#d6382f", "#1fa5b8", "#ee7a24"];

function SnakesPrint() {
  return (
    <svg viewBox="0 0 10 10" className="absolute inset-0 h-full w-full overflow-hidden rounded-md" aria-hidden>
      <defs>
        <linearGradient id="rail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8a5a2f" /><stop offset=".5" stopColor="#c99256" /><stop offset="1" stopColor="#7a4d26" /></linearGradient>
      </defs>
      {Array.from({ length: 100 }, (_, i) => {
        const k = i + 1; const [x, y] = sq(k);
        return (
          <g key={k}>
            <rect x={x - 0.5} y={y - 0.5} width="1" height="1" fill={TILE_COLORS[(Math.floor(i / 10) + i) % 2]} />
            <text x={x - 0.42} y={y - 0.22} fontSize=".26" fontWeight="700" fill="#5a3d1a" fillOpacity=".7" fontFamily="var(--font-sans)">{k}</text>
          </g>
        );
      })}
      {LADDERS.map(([a, b]) => {
        const [x1, y1] = sq(a), [x2, y2] = sq(b);
        const len = Math.hypot(x2 - x1, y2 - y1); const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
        const rungs = Math.max(2, Math.round(len * 2.4));
        return (
          <g key={`l${a}`} transform={`translate(${x1} ${y1}) rotate(${ang})`} style={{ filter: "drop-shadow(0 .06px .05px rgba(0,0,0,.5))" }}>
            {Array.from({ length: rungs }, (_, i) => <rect key={i} x={(len * (i + 0.5)) / rungs - 0.04} y="-.2" width=".08" height=".4" fill="#a8743f" />)}
            <rect x="0" y="-.24" width={len} height=".07" rx=".03" fill="url(#rail)" />
            <rect x="0" y=".17" width={len} height=".07" rx=".03" fill="url(#rail)" />
          </g>
        );
      })}
      {SNAKES.map(([h, t], n) => {
        const [x1, y1] = sq(h), [x2, y2] = sq(t);
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len, w = Math.min(0.9, len * 0.18);
        const d = `M${x1} ${y1} C${x1 + dx * 0.3 + nx * w} ${y1 + dy * 0.3 + ny * w} ${x1 + dx * 0.6 - nx * w} ${y1 + dy * 0.6 - ny * w} ${x2} ${y2}`;
        const c = SNAKE_COLORS[n % SNAKE_COLORS.length];
        return (
          <g key={`s${h}`} style={{ filter: "drop-shadow(0 .07px .05px rgba(0,0,0,.5))" }}>
            <path d={d} stroke={shade(c, -0.35)} strokeWidth=".24" fill="none" strokeLinecap="round" />
            <path d={d} stroke={c} strokeWidth=".17" fill="none" strokeLinecap="round" />
            <path d={d} stroke={shade(c, 0.4)} strokeWidth=".05" fill="none" strokeLinecap="round" strokeDasharray=".08 .14" />
            <ellipse cx={x1} cy={y1} rx=".2" ry=".16" fill={c} stroke={shade(c, -0.35)} strokeWidth=".03" />
            <circle cx={x1 - 0.07} cy={y1 - 0.04} r=".035" fill="#fff" /><circle cx={x1 + 0.07} cy={y1 - 0.04} r=".035" fill="#fff" />
            <circle cx={x1 - 0.07} cy={y1 - 0.04} r=".017" fill="#111" /><circle cx={x1 + 0.07} cy={y1 - 0.04} r=".017" fill="#111" />
          </g>
        );
      })}
    </svg>
  );
}

export function SnakesLadders({ state, round, refresh, names }: Props) {
  const { send, busy } = useAction(round, refresh);
  const b = round.board!;
  const me = state.me.id;
  const myColor: "R" | "Y" = b.R === me ? "R" : "Y";
  const mine = round.turnUserId === me;
  const [rolling, setRolling] = useState(false);
  // walk the pawn: first to the landing square, then slide/climb to the end
  const [shown, setShown] = useState<Record<string, number>>(b.pos);
  const lastKey = useRef<string | null>(null);
  useEffect(() => {
    const l = b.last as any; const key = l ? `${b.rolls}` : null;
    if (!l || key === lastKey.current) { setShown(b.pos); return; }
    lastKey.current = key;
    setShown({ ...b.pos, [l.color]: l.land });
    if (l.land !== l.to) { const t = setTimeout(() => { setShown(b.pos); play(l.to > l.land ? "high" : "lose"); }, 650); return () => clearTimeout(t); }
    setShown(b.pos);
  }, [b.rolls, b.pos, b.last]);
  const roll = async () => { setRolling(true); play("tap"); await send(-1); setTimeout(() => setRolling(false), 350); };
  const who = (c: string) => (b[c] === me ? "You" : names[b[c]] ?? "They");
  const l = b.last as any;
  const lastText = !l ? null : l.land !== l.to ? `${who(l.color)} ${l.to > l.land ? `climbed a ladder to ${l.to}` : `slid down a snake to ${l.to}`}`
    : l.from === l.to && l.from > 0 ? `${who(l.color)} needed ${100 - l.from} exactly — stays on ${l.from}` : `${who(l.color)} rolled ${l.dice}`;

  return (
    <Panel>
      <div className="grid items-center gap-5 md:grid-cols-[1fr_auto]">
        <div className="mx-auto w-full max-w-[34rem] rounded-[16px] p-2.5 sm:p-3" style={{
          background: "linear-gradient(180deg,#2f8f5c,#1f6a43)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.25), 0 6px 0 #144a2e, 0 20px 30px -14px rgba(0,0,0,.6)" }}>
          <div className="relative aspect-square rounded-md" role="img" aria-label="Snakes and ladders board">
            <SnakesPrint />
            {(["R", "Y"] as const).map((c, i) => {
              const p = shown[c] ?? 0;
              const [x, y] = p === 0 ? [0.5, 9.5] : sq(p);
              const same = (shown.R ?? 0) === (shown.Y ?? 0) && p > 0;
              return (
                <motion.span key={c} className="absolute" style={{ width: "7%", height: "7%", zIndex: 3, x: "-50%", y: "-50%" }}
                  data-testid={`pawn-${c}`} data-pos={b.pos[c]}
                  animate={{ left: `${((x + (p === 0 || same ? (i ? 0.18 : -0.18) : 0)) / 10) * 100}%`, top: `${(y / 10) * 100}%`, opacity: p === 0 ? 0.85 : 1 }}
                  transition={{ type: "spring", stiffness: 140, damping: 18 }}>
                  <Pawn color={COLOR[c]} />
                </motion.span>
              );
            })}
          </div>
        </div>
        <div className="flex flex-row items-center justify-center gap-6 md:flex-col">
          <DiceTray canRoll={mine && !busy} value={b.dice} rolling={rolling} onRoll={roll} myColor={myColor}
            hint={mine ? "Your turn — tap the die" : `${names[round.turnUserId!]} is rolling…`} />
          <dl className="grid grid-cols-2 gap-2 text-center text-xs">
            {(["R", "Y"] as const).map((c) => (
              <div key={c} className="well rounded-xl px-3 py-2">
                <dt className="flex items-center justify-center gap-1.5 font-semibold"><span className="h-3 w-3 rounded-full" style={{ background: glossy(COLOR[c]) }} />{who(c)}</dt>
                <dd className="display mt-0.5 text-lg font-semibold tabular-nums">{b.pos[c] || "start"}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {lastText && <p className="muted mt-3 text-center text-sm" aria-live="polite">{lastText}</p>}
      <p className="muted mt-2 text-center text-xs">Land exactly on 100 to win · rolls over 100 stay put</p>
    </Panel>
  );
}

