"use client";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, Delete, Heart, Shuffle } from "lucide-react";
import type { RoundView } from "@/lib/game/state";
import { apiFetch } from "@/lib/client/api";
import { play } from "@/lib/client/fx";
import { useToast } from "../Providers";
import { Button, Panel } from "../ui";
import { Seal } from "./Seal";
import { glossy, hole, plastic } from "./materials";
import { errMsg } from "./GameBoard";

type S = Record<string, any>;

// ---------------------------------------------------------------------
// Code Breaker
// ---------------------------------------------------------------------
export const CODE_COLORS = [
  { hex: "#d6382f", name: "Red" }, { hex: "#ee7a24", name: "Orange" }, { hex: "#f2c230", name: "Yellow" },
  { hex: "#2f9a4f", name: "Green" }, { hex: "#1fa5b8", name: "Cyan" }, { hex: "#2e56d6", name: "Blue" },
  { hex: "#7c4bc4", name: "Purple" }, { hex: "#e0598b", name: "Pink" },
];
/** Numbered balls (digits mode) use a colour per digit, like billiard/bingo balls. */
const DIGIT_COLORS = ["#ece4d4", "#d6382f", "#ee7a24", "#f2c230", "#2f9a4f", "#1fa5b8", "#2e56d6", "#7c4bc4", "#e0598b", "#3a332d"];

/** A code peg: a glossy plastic sphere, or a numbered ball in digits mode. Empty = a drilled hole. */
export function Peg({ symbol, mode, size = 44, faded }: { symbol?: string; mode: string; size?: number; faded?: boolean }) {
  const empty = symbol === undefined || symbol === "";
  if (empty) return <span className="inline-block shrink-0 rounded-full" aria-label="empty" style={{ width: size * 0.62, height: size * 0.62, margin: size * 0.19, ...hole }} />;
  const colors = mode === "colors";
  const hex = colors ? CODE_COLORS[Number(symbol)]?.hex ?? "#888" : DIGIT_COLORS[Number(symbol)];
  return (
    <span className="relative inline-grid shrink-0 place-items-center rounded-full transition-opacity"
      aria-label={colors ? CODE_COLORS[Number(symbol)]?.name : symbol}
      style={{ width: size, height: size, opacity: faded ? 0.35 : 1, background: glossy(hex), boxShadow: "0 3px 4px rgba(0,0,0,.45)" }}>
      {!colors && (
        <span className="display grid place-items-center rounded-full font-bold tabular-nums leading-none"
          style={{ width: size * 0.52, height: size * 0.52, fontSize: size * 0.34, background: "#fbf7ef", color: "#1d1712", boxShadow: "inset 0 -1px 1px rgba(0,0,0,.25)" }}>{symbol}</span>
      )}
    </span>
  );
}

export function CodeView({ code, mode, size = 30 }: { code: string; mode: string; size?: number }) {
  return <span className="inline-flex gap-1.5">{code.split("").map((ch, i) => <Peg key={i} symbol={ch} mode={mode} size={size} />)}</span>;
}

const BOARD = "#2b2622";   // charcoal plastic

/** The slots you fill, as a row of holes in the board. */
function CodeSlots({ settings, value, onChange, disabled, size = 46 }: { settings: S; value: string; onChange: (v: string) => void; disabled?: boolean; size?: number }) {
  const len = Number(settings.length), mode = String(settings.mode);
  return (
    <div className="flex justify-center gap-1.5 sm:gap-2.5" data-testid="code-slots">
      {Array.from({ length: len }, (_, i) => (
        <motion.button key={i} type="button" disabled={disabled || !value[i]} onClick={() => onChange(value.slice(0, i) + value.slice(i + 1))}
          animate={value[i] ? { y: [-10, 0], scale: [1.08, 1] } : { y: 0 }} transition={{ type: "spring", stiffness: 520, damping: 18 }}
          className="focus-ring rounded-full" aria-label={value[i] ? `Slot ${i + 1}: remove ${mode === "colors" ? CODE_COLORS[Number(value[i])].name : value[i]}` : `Slot ${i + 1}: empty`}>
          <Peg symbol={value[i]} mode={mode} size={size} />
        </motion.button>
      ))}
    </div>
  );
}

/** The pile of loose pegs beside the board. */
function PegTray({ settings, value, onChange, disabled }: { settings: S; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const len = Number(settings.length), k = Number(settings.colors), mode = String(settings.mode);
  const symbols = Array.from({ length: k }, (_, i) => String(i));
  const add = (s: string) => { if (value.length < len) { onChange(value + s); play("tap"); } };
  return (
    <div className="space-y-3">
      <div className={`well grid gap-1 rounded-2xl p-2 sm:gap-2 sm:p-3 ${mode === "colors" ? (k === 8 ? "grid-cols-8" : "grid-cols-6") : "grid-cols-5"}`} role="group" aria-label="Palette">
        {symbols.map((s) => {
          const used = !settings.repeats && value.includes(s) && settings.__setter;
          return (
            <motion.button key={s} type="button" whileTap={{ scale: 0.88 }} disabled={disabled || value.length >= len || !!used} onClick={() => add(s)} data-testid={`sym-${s}`}
              aria-label={mode === "colors" ? CODE_COLORS[Number(s)].name : `Digit ${s}`}
              className="focus-ring grid place-items-center rounded-xl py-1.5 transition enabled:hover:-translate-y-0.5 disabled:opacity-30">
              <Peg symbol={s} mode={mode} size={mode === "colors" ? 38 : 40} />
            </motion.button>
          );
        })}
      </div>
      <div className="flex justify-center gap-2">
        <Button type="button" variant="ghost" size="sm" disabled={disabled || !value} onClick={() => onChange(value.slice(0, -1))}><Delete size={16} />Undo</Button>
        <Button type="button" variant="ghost" size="sm" disabled={disabled || !value} onClick={() => onChange("")}>Clear</Button>
      </div>
    </div>
  );
}

function randomCode(settings: S) {
  const len = Number(settings.length), k = Number(settings.colors);
  const pool = Array.from({ length: k }, (_, i) => String(i));
  let out = "";
  const rnd = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  for (let i = 0; i < len; i++) {
    const choices = settings.repeats ? pool : pool.filter((p) => !out.includes(p));
    out += choices[rnd(choices.length)];
  }
  return out;
}

export function CodeBreakerSetter({ settings, round, refresh }: { settings: S; round: RoundView; refresh: () => Promise<void> }) {
  const toast = useToast();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const len = Number(settings.length);
  const lock = async () => {
    setBusy(true);
    try { await apiFetch(`/api/rounds/${round.id}/lock`, { body: { answer: code } }); play("lock"); setCode(""); await refresh(); }
    catch (e) { toast(errMsg(e), "error"); setBusy(false); }
  };
  return (
    <Panel>
      <h2 className="display text-2xl font-semibold">Hide your secret code</h2>
      <p className="muted mt-1">{len} {settings.mode === "colors" ? "colours" : "numbered balls"}{settings.repeats ? ", repeats allowed" : ", no repeats"}. Your opponent gets {settings.attempts} tries to crack it. Once the shield closes, it's sealed for good.</p>
      <div className="mx-auto mt-6 max-w-md rounded-[22px] p-3 sm:p-4" style={plastic(BOARD)}>
        <p className="mb-2 text-center text-[11px] font-bold uppercase tracking-[0.2em] text-white/45">Code compartment</p>
        <div className="rounded-2xl px-2 py-3" style={{ background: "rgba(0,0,0,.22)", boxShadow: "inset 0 2px 6px rgba(0,0,0,.6)" }}>
          <CodeSlots settings={settings} value={code} onChange={setCode} disabled={busy} size={52} />
        </div>
      </div>
      <div className="mt-5"><PegTray settings={{ ...settings, __setter: true }} value={code} onChange={setCode} disabled={busy} /></div>
      <div className="mt-5 flex gap-2">
        <Button variant="secondary" size="lg" className="px-4" onClick={() => setCode(randomCode(settings))} disabled={busy} aria-label="Random code"><Shuffle size={20} /></Button>
        <Button size="lg" className="flex-1" disabled={code.length !== len} loading={busy} onClick={lock}><Lock size={20} />Lock my code</Button>
      </div>
    </Panel>
  );
}

/** Key pins: red = right symbol in the right hole, white = right symbol, wrong hole. */
function KeyPin({ kind }: { kind: "e" | "p" | "n" }) {
  if (kind === "n") return <span className="h-3 w-3 rounded-full" style={hole} />;
  return <span className="h-3 w-3 rounded-full" style={{ background: glossy(kind === "e" ? "#cf2a20" : "#f3efe6"), boxShadow: "0 1px 2px rgba(0,0,0,.6)" }} />;
}
function Feedback({ exact, partial, len }: { exact: number; partial: number; len: number }) {
  const pegs = [...Array(exact).fill("e"), ...Array(partial).fill("p"), ...Array(Math.max(0, len - exact - partial)).fill("n")];
  return (
    <span className={`grid shrink-0 place-items-center gap-1 ${len <= 4 ? "grid-cols-2" : "grid-cols-3"}`} aria-label={`${exact} exact, ${partial} in the wrong place`}>
      {pegs.map((p, i) => <KeyPin key={i} kind={p} />)}
    </span>
  );
}

export function CodeBreakerGuesser({ settings, round, refresh, setterName }: { settings: S; round: RoundView; refresh: () => Promise<void>; setterName: string }) {
  const toast = useToast();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const len = Number(settings.length);
  const mode = String(settings.mode);
  const moves = round.moves ?? [];
  const left = round.maxAttempts - round.attemptsUsed;
  const submit = async () => {
    if (busy) return; setBusy(true);
    try {
      const r = await apiFetch<{ result: any }>(`/api/rounds/${round.id}/guess`, { body: { guess: code, clientMoveId: crypto.randomUUID() } });
      play(r.result.solved ? "win" : r.result.exact > 0 ? "high" : "tap");
      setCode(""); await refresh();
    } catch (e) { toast(errMsg(e), "error"); }
    finally { setBusy(false); }
  };
  const future = Math.max(0, left - 1);
  const pegSize = len >= 6 ? 30 : len === 5 ? 34 : 38;
  return (
    <div className="space-y-4">
      {round.commitment && <Seal compact hash={round.commitment.hash} lockedAt={round.commitment.lockedAt} who={setterName} />}
      <Panel>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="display text-2xl font-semibold">Crack the code</h2>
          <span className="text-sm font-semibold" style={{ color: left <= 2 ? "var(--p1)" : "var(--muted)" }} data-testid="attempts-left">{left} {left === 1 ? "try" : "tries"} left</span>
        </div>
        <p className="muted mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-1.5"><KeyPin kind="e" />right {mode === "colors" ? "colour" : "number"}, right hole</span>
          <span className="inline-flex items-center gap-1.5"><KeyPin kind="p" />right one, wrong hole</span>
        </p>

        {/* the board */}
        <div className="mx-auto mt-5 max-w-md rounded-[22px] p-2.5 sm:p-3.5" style={plastic(BOARD)}>
          {/* hinged shield over the secret */}
          <div className="mb-2.5 flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold uppercase tracking-[0.2em] text-white/55"
            style={{ background: "linear-gradient(180deg,#4a423b,#37302a)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.12), 0 3px 0 #1a1613" }}>
            <Lock size={14} />{len} sealed by {setterName}
          </div>
          <ol className="space-y-1.5" data-testid="guess-history">
            {moves.map((m) => (
              <motion.li key={m.moveNumber} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 rounded-xl px-2 py-1.5 sm:gap-3" style={{ background: "rgba(0,0,0,.18)" }}
                data-testid={`cb-row-${m.moveNumber}`} data-exact={String(m.result.exact)} data-partial={String(m.result.partial)}>
                <span className="w-5 text-right text-xs font-bold tabular-nums text-white/35">{m.moveNumber}</span>
                <span className="flex flex-1 justify-center gap-1 sm:gap-2">{m.guess.split("").map((ch: string, i: number) => <Peg key={i} symbol={ch} mode={mode} size={pegSize} />)}</span>
                <span className="grid h-full w-12 place-items-center rounded-lg py-1" style={{ background: "rgba(0,0,0,.25)" }}>
                  <Feedback exact={Number(m.result.exact)} partial={Number(m.result.partial)} len={len} />
                </span>
                <span className="sr-only">{String(m.result.exact)} red, {String(m.result.partial)} white</span>
              </motion.li>
            ))}
            {left > 0 && (
              <li className="flex items-center gap-2 rounded-xl px-2 py-2 sm:gap-3" style={{ background: "rgba(46,86,214,.22)", boxShadow: "inset 0 0 0 2px rgba(91,126,240,.55)" }}>
                <span className="w-5 text-right text-xs font-bold tabular-nums text-white/80">{moves.length + 1}</span>
                <span className="flex-1"><CodeSlots settings={settings} value={code} onChange={setCode} disabled={busy} size={pegSize + 4} /></span>
                <span className="grid w-12 place-items-center py-1"><Feedback exact={0} partial={0} len={len} /></span>
              </li>
            )}
            {Array.from({ length: Math.min(future, 12) }, (_, i) => (
              <li key={`f${i}`} className="flex items-center gap-2 px-2 py-1 opacity-45 sm:gap-3" aria-hidden>
                <span className="w-5 text-right text-xs font-bold tabular-nums text-white/30">{moves.length + 2 + i}</span>
                <span className="flex flex-1 justify-center gap-1 sm:gap-2">{Array.from({ length: len }, (_, k) => <Peg key={k} mode={mode} size={pegSize * 0.8} />)}</span>
                <span className="grid w-12 place-items-center"><Feedback exact={0} partial={0} len={len} /></span>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-5"><PegTray settings={settings} value={code} onChange={setCode} disabled={busy || left === 0} /></div>
        <Button size="lg" className="mt-4 w-full" disabled={code.length !== len || left === 0} loading={busy} onClick={submit}>Try this code</Button>
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------
// Hangman
// ---------------------------------------------------------------------
const CHALK = "#f2efe6";

/** A wooden-framed slate. Everything drawn on it is chalk. */
export function Chalkboard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-[18px] p-2.5 sm:p-3 ${className}`} style={{
      background: "linear-gradient(180deg,#b07a46,#8a5a2f 45%,#6e4522)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.3), inset 0 -2px 0 rgba(0,0,0,.3), 0 5px 0 #4a2d14, 0 18px 30px -14px rgba(0,0,0,.6)" }}>
      <div className="relative overflow-hidden rounded-xl px-3 py-5 sm:px-6" style={{
        background: "radial-gradient(120% 90% at 30% 20%, rgba(255,255,255,.07), transparent 60%), radial-gradient(60% 40% at 75% 80%, rgba(255,255,255,.05), transparent 70%), #24342c",
        boxShadow: "inset 0 3px 10px rgba(0,0,0,.6)" }}>
        {children}
      </div>
    </div>
  );
}

/** The secret, chalked onto the slate: blanks are lines, found letters are written in. */
export function Mask({ mask, big }: { mask: string; big?: boolean }) {
  return (
    <div className="flex flex-wrap justify-center gap-x-6 gap-y-3" data-testid="mask" aria-label={`Word: ${mask.replace(/_/g, "blank ").trim()}`}>
      {mask.split(" ").map((w, wi) => (
        <span key={wi} className="flex gap-1.5 sm:gap-2">
          {w.split("").map((ch, i) => (
            <span key={i} className={`chalk relative grid place-items-end justify-center font-bold uppercase ${big ? "h-12 w-8 text-[2.6rem] sm:h-14 sm:w-10 sm:text-5xl" : "h-9 w-6 text-3xl"}`}
              style={{ color: CHALK, textShadow: "0 0 1px rgba(255,255,255,.6)" }}>
              {ch !== "_" && <motion.span initial={{ opacity: 0, scale: 1.3 }} animate={{ opacity: 0.95, scale: 1 }} className="leading-none">{ch}</motion.span>}
              <span className="absolute bottom-0 left-0 right-0 h-[3px] rounded-full" style={{ background: CHALK, opacity: 0.75, transform: `rotate(${(i % 3) - 1}deg)` }} />
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

/** Chalk gallows; body parts appear as lives are lost. */
const PARTS = [
  <circle key="h" cx="138" cy="62" r="15" />,
  <path key="b" d="M138 77 L139 124" />,
  <path key="la" d="M138 88 L120 108" />,
  <path key="ra" d="M139 88 L157 107" />,
  <path key="ll" d="M139 124 L124 152" />,
  <path key="rl" d="M139 124 L154 151" />,
];
function Gallows({ lost, total }: { lost: number; total: number }) {
  const shown = lost >= total ? PARTS.length : Math.floor((lost / total) * PARTS.length + 1e-9);
  const dead = lost >= total;
  return (
    <svg viewBox="0 0 200 175" className="mx-auto h-36 w-auto sm:h-44" aria-hidden fill="none" stroke={CHALK} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <filter id="chalky"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" /><feDisplacementMap in="SourceGraphic" scale="2.4" /></filter>
      </defs>
      <g filter="url(#chalky)" opacity=".92">
        <path d="M28 166 L118 166" /><path d="M52 166 L54 18" /><path d="M53 20 L140 21" /><path d="M54 48 L80 21" /><path d="M138 21 L138 46" />
        {PARTS.slice(0, shown).map((part, i) => (
          <motion.g key={i} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: 0.45 }}>{part}</motion.g>
        ))}
        {dead && <g strokeWidth="3"><path d="M132 57 l5 5 M137 57 l-5 5 M140 57 l5 5 M145 57 l-5 5" /></g>}
      </g>
    </svg>
  );
}

function Hearts({ total, lost }: { total: number; lost: number }) {
  return (
    <span className="flex flex-wrap justify-end gap-0.5" aria-label={`${total - lost} of ${total} lives left`} data-testid="lives">
      {Array.from({ length: total }, (_, i) => (
        <motion.span key={i} animate={{ scale: i >= total - lost ? 0.85 : 1, opacity: i >= total - lost ? 0.22 : 0.95 }}>
          <Heart size={18} fill={i >= total - lost ? "transparent" : CHALK} style={{ color: CHALK }} />
        </motion.span>
      ))}
    </span>
  );
}

export function HangmanSetter({ round, refresh }: { round: RoundView; refresh: () => Promise<void> }) {
  const toast = useToast();
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const clean = word.toLowerCase().replace(/\s+/g, " ").trim();
  const valid = /^[a-z][a-z ]{1,22}[a-z]$/.test(clean);
  const lock = async () => {
    setBusy(true);
    try { await apiFetch(`/api/rounds/${round.id}/lock`, { body: { answer: clean } }); play("lock"); setWord(""); await refresh(); }
    catch (e) { toast(errMsg(e), "error"); setBusy(false); }
  };
  return (
    <Panel>
      <h2 className="display text-2xl font-semibold">Pick a secret word or phrase</h2>
      <p className="muted mt-1">3–24 letters, spaces allowed (“ice cream”, “goa trip”). Your opponent only sees the blanks.</p>
      <label htmlFor="hm-word" className="sr-only">Secret word or phrase</label>
      <input id="hm-word" className="input display mt-6 text-center text-3xl font-semibold uppercase tracking-[0.2em]" autoFocus autoComplete="off" spellCheck={false}
        maxLength={24} value={word} onChange={(e) => setWord(e.target.value.replace(/[^a-zA-Z ]/g, ""))} placeholder="secret" />
      {clean && <Chalkboard className="mt-5"><p className="chalk mb-2 text-center text-xl" style={{ color: CHALK, opacity: 0.6 }}>what they'll see</p><Mask mask={clean.replace(/[a-z]/g, "_")} /></Chalkboard>}
      <Button size="lg" className="mt-6 w-full" disabled={!valid} loading={busy} onClick={lock}><Lock size={20} />Lock my word</Button>
    </Panel>
  );
}

const KEYS = "qwertyuiopasdfghjklzxcvbnm".split("");
const ROWS = [KEYS.slice(0, 10), KEYS.slice(10, 19), KEYS.slice(19)];

/** A maple letter tile, like a word-game tile. */
export const tileStyle = (state: "fresh" | "found" | "missed"): React.CSSProperties => state === "fresh"
  ? { background: "linear-gradient(180deg,#f7e6c4,#ecd2a2)", color: "#3a2815", boxShadow: "inset 0 1px 0 rgba(255,255,255,.7), 0 3px 0 #b48b55, 0 5px 8px -4px rgba(0,0,0,.5)" }
  : { background: state === "found" ? "linear-gradient(180deg,#cfe3cf,#b4d1b4)" : "linear-gradient(180deg,#d9c3a0,#c7ad86)", color: "rgba(58,40,21,.45)",
      boxShadow: "inset 0 2px 3px rgba(0,0,0,.25)", transform: "translateY(3px)" };

export function HangmanBoard({ round, settings, interactive, refresh, setterName }: { round: RoundView; settings: S; interactive: boolean; refresh: () => Promise<void>; setterName: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [solve, setSolve] = useState("");
  const b = round.board ?? { mask: "", guessed: [], wrong: [] };
  const guessed = useMemo(() => new Set<string>(b.guessed), [b.guessed]);
  const wrong = useMemo(() => new Set<string>(b.wrong), [b.wrong]);
  const lives = Number(settings.lives ?? round.maxAttempts);
  const send = async (g: string) => {
    if (busy) return; setBusy(g);
    try {
      const r = await apiFetch<{ result: any }>(`/api/rounds/${round.id}/guess`, { body: { guess: g, clientMoveId: crypto.randomUUID() } });
      play(r.result.solved ? "win" : r.result.hit ? "high" : "lose");
      setSolve(""); await refresh();
    } catch (e) { toast(errMsg(e), "error"); }
    finally { setBusy(null); }
  };
  return (
    <div className="space-y-4">
      {round.commitment && <Seal compact hash={round.commitment.hash} lockedAt={round.commitment.lockedAt} who={interactive ? setterName : "You"} />}
      <Panel>
        <h2 className="display text-2xl font-semibold">{interactive ? "Guess the word" : `${setterName} is guessing`}</h2>
        <Chalkboard className="mt-4">
          <div className="absolute right-3 top-3"><Hearts total={lives} lost={round.attemptsUsed} /></div>
          <Gallows lost={round.attemptsUsed} total={lives} />
          <div className="mt-3"><Mask mask={b.mask} big /></div>
          {b.wrong.length > 0 && (
            <p className="chalk mt-4 text-center text-2xl" style={{ color: CHALK, opacity: 0.85 }}>
              misses: {b.wrong.map((w: string) => <span key={w} className="mx-1 uppercase line-through decoration-[#e46a5e] decoration-2">{w}</span>)}
            </p>
          )}
        </Chalkboard>
        {interactive && (
          <>
            <div className="mt-6 space-y-2" role="group" aria-label="Letters">
              {ROWS.map((row, ri) => (
                <div key={ri} className="flex justify-center gap-1 sm:gap-1.5">
                  {row.map((k) => {
                    const used = guessed.has(k);
                    return (
                      <button key={k} type="button" disabled={used || !!busy} onClick={() => send(k)} data-testid={`key-${k}`}
                        aria-label={`Letter ${k.toUpperCase()}${used ? (wrong.has(k) ? ", missed" : ", found") : ""}`}
                        className="display focus-ring relative h-11 w-[8.6vw] max-w-[2.6rem] rounded-md text-lg font-semibold uppercase transition-transform enabled:hover:-translate-y-0.5 enabled:active:translate-y-0.5 sm:h-12"
                        style={tileStyle(used ? (wrong.has(k) ? "missed" : "found") : "fresh")}>
                        {k}
                        {used && wrong.has(k) && <span className="absolute inset-x-1.5 top-1/2 h-0.5 -rotate-12 rounded bg-[var(--p1)]" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); const v = solve.toLowerCase().replace(/\s+/g, " ").trim(); if (v.length >= 3) send(v); }} className="mt-6 flex gap-2">
              <label htmlFor="hm-solve" className="sr-only">Solve the whole word</label>
              <input id="hm-solve" className="input py-2.5" placeholder="Know it? Type the whole answer" maxLength={24} autoComplete="off" spellCheck={false}
                value={solve} onChange={(e) => setSolve(e.target.value.replace(/[^a-zA-Z ]/g, ""))} />
              <Button type="submit" variant="secondary" disabled={solve.trim().length < 3 || !!busy}>Solve</Button>
            </form>
            <p className="muted mt-2 text-center text-xs">A wrong solve costs a heart, just like a wrong letter.</p>
          </>
        )}
      </Panel>
    </div>
  );
}
