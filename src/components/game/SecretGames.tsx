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
import { errMsg } from "./GameBoard";

type S = Record<string, any>;

// ---------------------------------------------------------------------
// Code Breaker
// ---------------------------------------------------------------------
export const CODE_COLORS = [
  { hex: "#ef4444", name: "Red" }, { hex: "#f97316", name: "Orange" }, { hex: "#eab308", name: "Yellow" },
  { hex: "#22c55e", name: "Green" }, { hex: "#06b6d4", name: "Cyan" }, { hex: "#3b82f6", name: "Blue" },
  { hex: "#a855f7", name: "Purple" }, { hex: "#ec4899", name: "Pink" },
];

export function Peg({ symbol, mode, size = 44, faded }: { symbol?: string; mode: string; size?: number; faded?: boolean }) {
  const empty = symbol === undefined || symbol === "";
  if (mode === "colors") {
    const c = empty ? null : CODE_COLORS[Number(symbol)];
    return (
      <span className="inline-block shrink-0 rounded-full transition" aria-label={c ? c.name : "empty"}
        style={{ width: size, height: size, opacity: faded ? 0.35 : 1,
          background: c ? `radial-gradient(circle at 35% 30%, #ffffff55, ${c.hex} 55%)` : "transparent",
          border: c ? "none" : "2px dashed var(--line)" }} />
    );
  }
  return (
    <span className="display inline-grid shrink-0 place-items-center rounded-xl font-bold tabular-nums"
      style={{ width: size, height: size, fontSize: size * 0.5, opacity: faded ? 0.35 : 1,
        background: empty ? "transparent" : "var(--surface-2)", border: empty ? "2px dashed var(--line)" : "1px solid var(--line)" }}>
      {symbol}
    </span>
  );
}

export function CodeView({ code, mode, size = 30 }: { code: string; mode: string; size?: number }) {
  return <span className="inline-flex gap-1.5">{code.split("").map((ch, i) => <Peg key={i} symbol={ch} mode={mode} size={size} />)}</span>;
}

function CodeInput({ settings, value, onChange, disabled }: { settings: S; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const len = Number(settings.length), k = Number(settings.colors), mode = String(settings.mode);
  const symbols = Array.from({ length: k }, (_, i) => String(i));
  const add = (s: string) => { if (value.length < len) { onChange(value + s); play("tap"); } };
  return (
    <div className="space-y-5">
      <div className="flex justify-center gap-2 sm:gap-3" data-testid="code-slots">
        {Array.from({ length: len }, (_, i) => (
          <motion.button key={i} type="button" disabled={disabled || !value[i]} onClick={() => onChange(value.slice(0, i) + value.slice(i + 1))}
            animate={{ scale: value[i] ? [1.15, 1] : 1 }} className="focus-ring rounded-full" aria-label={value[i] ? `Slot ${i + 1}: remove ${mode === "colors" ? CODE_COLORS[Number(value[i])].name : value[i]}` : `Slot ${i + 1}: empty`}>
            <Peg symbol={value[i]} mode={mode} size={52} />
          </motion.button>
        ))}
      </div>
      <div className={`grid gap-2 ${mode === "colors" ? (k === 8 ? "grid-cols-8" : "grid-cols-6") : "grid-cols-5"}`} role="group" aria-label="Palette">
        {symbols.map((s) => {
          const used = !settings.repeats && value.includes(s) && settings.__setter;
          return (
            <button key={s} type="button" disabled={disabled || value.length >= len || !!used} onClick={() => add(s)} data-testid={`sym-${s}`}
              aria-label={mode === "colors" ? CODE_COLORS[Number(s)].name : `Digit ${s}`}
              className="focus-ring grid place-items-center rounded-2xl py-2 transition enabled:hover:scale-105 disabled:opacity-35" style={{ background: "var(--surface-2)" }}>
              <Peg symbol={s} mode={mode} size={mode === "colors" ? 34 : 38} />
            </button>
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
      <h2 className="display text-2xl font-bold">Make your secret code</h2>
      <p className="muted mt-1">{len} {settings.mode === "colors" ? "colours" : "digits"}{settings.repeats ? ", repeats allowed" : ", no repeats"}. Your opponent gets {settings.attempts} tries to crack it. Once locked, it's sealed for good.</p>
      <div className="mt-6"><CodeInput settings={{ ...settings, __setter: true }} value={code} onChange={setCode} disabled={busy} /></div>
      <div className="mt-6 flex gap-2">
        <Button variant="secondary" onClick={() => setCode(randomCode(settings))} disabled={busy} aria-label="Random code"><Shuffle size={18} /></Button>
        <Button size="lg" className="flex-1" disabled={code.length !== len} loading={busy} onClick={lock}><Lock size={20} />Lock my code</Button>
      </div>
    </Panel>
  );
}

function Feedback({ exact, partial, len }: { exact: number; partial: number; len: number }) {
  const pegs = [...Array(exact).fill("e"), ...Array(partial).fill("p"), ...Array(Math.max(0, len - exact - partial)).fill("n")];
  return (
    <span className={`grid shrink-0 gap-1 ${len <= 4 ? "grid-cols-2" : "grid-cols-3"}`} aria-label={`${exact} exact, ${partial} in the wrong place`}>
      {pegs.map((p, i) => (
        <span key={i} className="h-3.5 w-3.5 rounded-full"
          style={p === "e" ? { background: "var(--p1)" } : p === "p" ? { background: "transparent", border: "2.5px solid var(--p2)" } : { background: "var(--line)" }} />
      ))}
    </span>
  );
}

export function CodeBreakerGuesser({ settings, round, refresh, setterName }: { settings: S; round: RoundView; refresh: () => Promise<void>; setterName: string }) {
  const toast = useToast();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const len = Number(settings.length);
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
  return (
    <div className="space-y-4">
      {round.commitment && <Seal compact hash={round.commitment.hash} lockedAt={round.commitment.lockedAt} who={setterName} />}
      <Panel>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="display text-2xl font-bold">Crack the code</h2>
          <span className="text-sm font-semibold" style={{ color: left <= 2 ? "var(--p2)" : "var(--muted)" }} data-testid="attempts-left">{left} {left === 1 ? "try" : "tries"} left</span>
        </div>
        <p className="muted mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-[var(--p1)]" />right {settings.mode === "colors" ? "colour" : "digit"}, right spot</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-[2.5px] border-[var(--p2)]" />right one, wrong spot</span>
        </p>
        <div className="mt-6"><CodeInput settings={settings} value={code} onChange={setCode} disabled={busy || left === 0} /></div>
        <Button size="lg" className="mt-5 w-full" disabled={code.length !== len || left === 0} loading={busy} onClick={submit}>Try this code</Button>
      </Panel>
      {moves.length > 0 && (
        <Panel className="p-3 sm:p-4">
          <ol className="space-y-2" data-testid="guess-history">
            <AnimatePresence initial={false}>
              {[...moves].reverse().map((m) => (
                <motion.li key={m.moveNumber} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5" style={{ background: "var(--surface-2)" }}
                  data-testid={`cb-row-${m.moveNumber}`} data-exact={String(m.result.exact)} data-partial={String(m.result.partial)}>
                  <span className="muted w-6 text-sm tabular-nums">#{m.moveNumber}</span>
                  <span className="flex-1"><CodeView code={m.guess} mode={String(settings.mode)} size={30} /></span>
                  <Feedback exact={Number(m.result.exact)} partial={Number(m.result.partial)} len={len} />
                  <span className="w-14 text-right text-xs font-semibold muted">{String(m.result.exact)}●&nbsp;{String(m.result.partial)}○</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </Panel>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Hangman
// ---------------------------------------------------------------------
export function Mask({ mask, big }: { mask: string; big?: boolean }) {
  return (
    <div className="flex flex-wrap justify-center gap-x-5 gap-y-3" data-testid="mask" aria-label={`Word: ${mask.replace(/_/g, "blank ").trim()}`}>
      {mask.split(" ").map((w, wi) => (
        <span key={wi} className="flex gap-1.5">
          {w.split("").map((ch, i) => (
            <motion.span key={i} initial={false} animate={{ rotateX: ch === "_" ? 0 : [90, 0] }}
              className={`display grid place-items-center rounded-lg font-bold uppercase ${big ? "h-12 w-10 text-2xl sm:h-14 sm:w-11 sm:text-3xl" : "h-9 w-8 text-lg"}`}
              style={{ background: ch === "_" ? "var(--surface-2)" : "var(--brand)", color: ch === "_" ? "transparent" : "#fff", borderBottom: "3px solid var(--line)" }}>
              {ch === "_" ? "·" : ch}
            </motion.span>
          ))}
        </span>
      ))}
    </div>
  );
}

function Hearts({ total, lost }: { total: number; lost: number }) {
  return (
    <span className="flex flex-wrap gap-1" aria-label={`${total - lost} of ${total} lives left`} data-testid="lives">
      {Array.from({ length: total }, (_, i) => (
        <motion.span key={i} animate={{ scale: i >= total - lost ? 0.8 : 1, opacity: i >= total - lost ? 0.25 : 1 }}>
          <Heart size={20} fill={i >= total - lost ? "transparent" : "var(--p2)"} style={{ color: "var(--p2)" }} />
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
      <h2 className="display text-2xl font-bold">Pick a secret word or phrase</h2>
      <p className="muted mt-1">3–24 letters, spaces allowed (“ice cream”, “goa trip”). Only the number of letters is shown until they're guessed.</p>
      <label htmlFor="hm-word" className="sr-only">Secret word or phrase</label>
      <input id="hm-word" className="input display mt-6 text-center text-3xl font-bold uppercase tracking-[0.2em]" autoFocus autoComplete="off" spellCheck={false}
        maxLength={24} value={word} onChange={(e) => setWord(e.target.value.replace(/[^a-zA-Z ]/g, ""))} placeholder="secret" />
      {clean && <div className="mt-5"><Mask mask={clean.replace(/[a-z]/g, "_")} /></div>}
      <Button size="lg" className="mt-6 w-full" disabled={!valid} loading={busy} onClick={lock}><Lock size={20} />Lock my word</Button>
    </Panel>
  );
}

const KEYS = "qwertyuiopasdfghjklzxcvbnm".split("");
const ROWS = [KEYS.slice(0, 10), KEYS.slice(10, 19), KEYS.slice(19)];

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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="display text-2xl font-bold">{interactive ? "Guess the word" : `${setterName} is guessing`}</h2>
          <Hearts total={lives} lost={round.attemptsUsed} />
        </div>
        <div className="mt-6"><Mask mask={b.mask} big /></div>
        {b.wrong.length > 0 && (
          <p className="mt-4 text-center text-sm muted">Misses: <span className="font-mono font-semibold uppercase" style={{ color: "var(--p2)" }}>{b.wrong.join(" · ")}</span></p>
        )}
        {interactive && (
          <>
            <div className="mt-6 space-y-1.5" role="group" aria-label="Letters">
              {ROWS.map((row, ri) => (
                <div key={ri} className="flex justify-center gap-1 sm:gap-1.5">
                  {row.map((k) => {
                    const used = guessed.has(k);
                    return (
                      <button key={k} type="button" disabled={used || !!busy} onClick={() => send(k)} data-testid={`key-${k}`}
                        aria-label={`Letter ${k.toUpperCase()}${used ? (wrong.has(k) ? ", missed" : ", found") : ""}`}
                        className="focus-ring h-11 w-8 rounded-lg text-sm font-bold uppercase transition enabled:hover:brightness-125 sm:w-10"
                        style={{ background: used ? (wrong.has(k) ? "color-mix(in srgb, var(--p2) 25%, transparent)" : "color-mix(in srgb, var(--p1) 25%, transparent)") : "var(--surface-2)",
                          color: used ? "var(--muted)" : "var(--text)" }}>{k}</button>
                    );
                  })}
                </div>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); const v = solve.toLowerCase().replace(/\s+/g, " ").trim(); if (v.length >= 3) send(v); }} className="mt-5 flex gap-2">
              <label htmlFor="hm-solve" className="sr-only">Solve the whole word</label>
              <input id="hm-solve" className="input py-2.5" placeholder="Know it? Type the whole answer" maxLength={24} autoComplete="off" spellCheck={false}
                value={solve} onChange={(e) => setSolve(e.target.value.replace(/[^a-zA-Z ]/g, ""))} />
              <Button type="submit" variant="secondary" disabled={solve.trim().length < 3 || !!busy}>Solve</Button>
            </form>
            <p className="muted mt-2 text-center text-xs">A wrong solve costs a life, just like a wrong letter.</p>
          </>
        )}
      </Panel>
    </div>
  );
}

