"use client";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowUp, Check, Dices, Lock, Hourglass, Eye } from "lucide-react";
import type { RoomState, RoundView } from "@/lib/game/state";
import { apiFetch, ApiError } from "@/lib/client/api";
import { play } from "@/lib/client/fx";
import { useToast } from "../Providers";
import { Button, Panel } from "../ui";
import { Seal } from "./Seal";
import { Bulb, glossy } from "./materials";
import { ColorPicker, hexToRgb } from "./ColorPicker";
import { rememberSeals } from "./seen";
import { DuelBoard } from "./DuelBoard";
import { TicTacToe, Memory, ConnectFour, DotsBoxes, Reversi } from "./BoardGames";
import { Ludo, SnakesLadders } from "./DiceGames";
import { CodeBreakerSetter, CodeBreakerGuesser, HangmanSetter, HangmanBoard } from "./SecretGames";

type Props = { state: RoomState; round: RoundView; refresh: () => Promise<void>; names: Record<string, string> };

export function errMsg(e: unknown) { return e instanceof ApiError ? e.message : "Network problem — try again"; }

export function GameBoard({ state, round, refresh, names }: Props) {
  rememberSeals(round);
  const gt = state.session!.gameType;
  if (gt === "tictactoe") return <TicTacToe state={state} round={round} refresh={refresh} names={names} />;
  if (gt === "memory") return <Memory state={state} round={round} refresh={refresh} names={names} />;
  if (gt === "connect4") return <ConnectFour state={state} round={round} refresh={refresh} names={names} />;
  if (gt === "ludo") return <Ludo state={state} round={round} refresh={refresh} names={names} />;
  if (gt === "snakes") return <SnakesLadders state={state} round={round} refresh={refresh} names={names} />;
  if (gt === "dots") return <DotsBoxes state={state} round={round} refresh={refresh} names={names} />;
  if (gt === "reversi") return <Reversi state={state} round={round} refresh={refresh} names={names} />;
  if (gt === "codebreaker" || gt === "hangman") {
    const settings = state.session!.settings as Record<string, any>;
    const opp = names[round.myRole === "setter" ? round.guesserId : round.setterId];
    if (round.status === "setting") {
      if (round.myRole !== "setter") return <Waiting icon={<Hourglass size={30} />} title={`${opp} is making a secret ${gt === "codebreaker" ? "code" : "word"}`}
        text="You'll get a sealed fingerprint of it the moment it's locked — before your first guess." />;
      return gt === "codebreaker" ? <CodeBreakerSetter settings={settings} round={round} refresh={refresh} /> : <HangmanSetter round={round} refresh={refresh} />;
    }
    if (gt === "hangman") return <HangmanBoard round={round} settings={settings} interactive={round.myRole === "guesser"} refresh={refresh} setterName={opp} />;
    if (round.myRole === "guesser") return <CodeBreakerGuesser settings={settings} round={round} refresh={refresh} setterName={opp} />;
  }
  if (!["number", "color", "word", "codebreaker"].includes(gt)) return <DuelBoard state={state} round={round} refresh={refresh} names={names} />;
  const game = gt as "number" | "color" | "word";   // (codebreaker setter falls through to the shared "opponent is guessing" view)
  const settings = state.session!.settings as Record<string, number | string | boolean>;
  const opp = names[round.myRole === "setter" ? round.guesserId : round.setterId];

  if (round.status === "setting") {
    return round.myRole === "setter"
      ? <SecretPicker game={game} settings={settings} round={round} refresh={refresh} />
      : <Waiting icon={<Hourglass size={30} />} title={`${opp} is choosing a secret`}
          text="You'll get a sealed fingerprint of their answer the moment they lock it — before your first guess." />;
  }
  if (round.myRole === "setter") {
    return (
      <div className="space-y-4">
        {round.commitment && <Seal hash={round.commitment.hash} lockedAt={round.commitment.lockedAt} who="You" fresh />}
        <Panel className="text-center">
          <Eye size={26} className="mx-auto muted" />
          <p className="display mt-3 text-2xl font-semibold">{opp} is guessing</p>
          <p className="muted mt-1">Attempt {round.attemptsUsed} of {round.maxAttempts} used. Their guesses stay hidden from you until the round ends.</p>
          <div className="mt-5 flex justify-center gap-1.5" aria-hidden>
            {Array.from({ length: round.maxAttempts }, (_, i) => (
              <Bulb key={i} lit={i < round.attemptsUsed} color="#f1b12a" size={16} />
            ))}
          </div>
        </Panel>
      </div>
    );
  }
  return <Guesser game={game} settings={settings} round={round} refresh={refresh} setterName={opp} />;
}

function Waiting({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <Panel className="py-12 text-center">
      <div className="well mx-auto grid h-20 w-20 place-items-center rounded-full">
        <motion.div animate={{ rotate: [0, 180, 180, 360] }} transition={{ repeat: Infinity, duration: 3 }} className="text-[var(--p2)]">{icon}</motion.div>
      </div>
      <p className="display mt-5 text-2xl font-semibold">{title}</p>
      <p className="muted mx-auto mt-2 max-w-sm">{text}</p>
    </Panel>
  );
}

const NOUN = { number: "number", color: "colour", word: "word" } as const;

function SecretPicker({ game, settings, round, refresh }: { game: "number" | "color" | "word"; settings: Record<string, any>; round: RoundView; refresh: () => Promise<void> }) {
  const toast = useToast();
  const [value, setValue] = useState(game === "color" ? "#8b5cf6" : "");
  const [confirm, setConfirm] = useState(false);
  const len = Number(settings.length ?? 5);
  const [busy, setBusy] = useState(false);
  const lock = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/rounds/${round.id}/lock`, { body: { answer: value } });
      play("lock"); setValue(""); await refresh();
    } catch (e) { toast(errMsg(e), "error"); setBusy(false); setConfirm(false); }
  };
  const valid = game === "number"
    ? /^-?\d+$/.test(value) && +value >= settings.min && +value <= settings.max
    : game === "word" ? new RegExp(`^[a-z]{${len}}$`, "i").test(value) : /^#[0-9a-f]{6}$/i.test(value);
  return (
    <Panel>
      <h2 className="display text-2xl font-semibold">Pick your secret {NOUN[game]}</h2>
      <p className="muted mt-1">{game === "number" ? `Anything from ${settings.min} to ${settings.max}.` : game === "word" ? `Any ${len}-letter word.` : "Your partner needs to get close enough to match it."} Once locked, it's sealed for good.</p>
      <div className="mt-6">
        {game === "word" ? (
          <>
            <label htmlFor="secret-word" className="sr-only">Secret word</label>
            <input id="secret-word" className="input display text-center text-4xl font-bold uppercase tracking-[0.3em]" autoFocus autoComplete="off"
              autoCapitalize="characters" spellCheck={false} maxLength={len} value={value}
              onChange={(e) => setValue(e.target.value.replace(/[^a-zA-Z]/g, "").toLowerCase())} placeholder={"•".repeat(len)} />
          </>
        ) : game === "number" ? (
          <div className="flex gap-2">
            <label htmlFor="secret" className="sr-only">Secret number</label>
            <input id="secret" className="input display text-center text-4xl font-bold" type="number" inputMode="numeric" autoFocus
              min={settings.min} max={settings.max} value={value} onChange={(e) => setValue(e.target.value)} placeholder="?" />
            <Button variant="secondary" className="h-auto" aria-label="Random number" onClick={() => setValue(String(settings.min + Math.floor(Math.random() * (settings.max - settings.min + 1))))}><Dices size={22} /></Button>
          </div>
        ) : <ColorPicker value={value} onChange={setValue} />}
      </div>
      <AnimatePresence mode="wait">
        {!confirm ? (
          <motion.div key="a" exit={{ opacity: 0 }}>
            <Button size="lg" className="mt-6 w-full" disabled={!valid} onClick={() => setConfirm(true)}>
              <Lock size={20} />Lock my {NOUN[game]}
            </Button>
          </motion.div>
        ) : (
          <motion.div key="b" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="well mt-6 rounded-2xl p-4">
            <p className="font-semibold">Lock {game !== "color" ? <span className="display text-xl uppercase">{value}</span> : <span className="inline-flex items-center gap-2 align-middle"><span className="inline-block h-5 w-5 rounded-md" style={{ background: value }} /><span className="font-mono">{value}</span></span>}? You can't change it afterwards.</p>
            <div className="mt-4 flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setConfirm(false)} disabled={busy}>Change</Button>
              <Button className="flex-1" onClick={lock} loading={busy}><Lock size={18} />Lock it</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  );
}

function Guesser({ game, settings, round, refresh, setterName }: { game: "number" | "color" | "word"; settings: Record<string, any>; round: RoundView; refresh: () => Promise<void>; setterName: string }) {
  const toast = useToast();
  const [value, setValue] = useState(game === "color" ? "#808080" : "");
  const [busy, setBusy] = useState(false);
  const moves = round.moves ?? [];
  const left = round.maxAttempts - round.attemptsUsed;

  const range = useMemo(() => {
    let lo = settings.min as number, hi = settings.max as number;
    for (const m of moves) { const g = +m.guess; if (m.result.hint === "too_low") lo = Math.max(lo, g + 1); if (m.result.hint === "too_high") hi = Math.min(hi, g - 1); }
    return [lo, hi];
  }, [moves, settings]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault(); if (busy) return; setBusy(true);
    try {
      const r = await apiFetch<{ result: any }>(`/api/rounds/${round.id}/guess`, { body: { guess: value, clientMoveId: crypto.randomUUID() } });
      play(r.result.solved ? "win" : r.result.hint === "too_high" ? "high" : r.result.hint === "too_low" ? "low" : "tap");
      if (game !== "color") setValue("");
      await refresh();
    } catch (err) { toast(errMsg(err), "error"); }
    finally { setBusy(false); }
  };

  const len = Number(settings.length ?? 5);
  const valid = game === "number" ? /^-?\d+$/.test(value) : game === "word" ? value.length === len : /^#[0-9a-f]{6}$/i.test(value);
  return (
    <div className="space-y-4">
      {round.commitment && <Seal compact hash={round.commitment.hash} lockedAt={round.commitment.lockedAt} who={setterName} />}
      <Panel>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="display text-2xl font-semibold">Guess the {NOUN[game]}</h2>
          <span className="text-sm font-semibold" style={{ color: left <= 2 ? "var(--p1)" : "var(--muted)" }} data-testid="attempts-left">{left} {left === 1 ? "attempt" : "attempts"} left</span>
        </div>
        {game === "word" ? (
          <form onSubmit={submit} className="mt-5 flex gap-2">
            <label htmlFor="guess" className="sr-only">Your guess</label>
            <input id="guess" className="input display text-center text-3xl font-bold uppercase tracking-[0.25em]" autoFocus autoComplete="off"
              autoCapitalize="characters" spellCheck={false} maxLength={len} value={value} placeholder={"•".repeat(len)}
              onChange={(e) => setValue(e.target.value.replace(/[^a-zA-Z]/g, "").toLowerCase())} disabled={busy || left === 0} />
            <Button type="submit" size="lg" className="h-auto px-8" loading={busy} disabled={!valid || left === 0}>Guess</Button>
          </form>
        ) : game === "number" ? (
          <>
            <p className="muted mt-1">It's between <b className="text-[var(--text)]">{range[0]}</b> and <b className="text-[var(--text)]">{range[1]}</b>.</p>
            <Ruler min={Number(settings.min)} max={Number(settings.max)} lo={range[0]} hi={range[1]} guesses={moves.map((m) => +m.guess)} />
            <form onSubmit={submit} className="mt-5 flex gap-2">
              <label htmlFor="guess" className="sr-only">Your guess</label>
              <input id="guess" className="input display text-center text-4xl font-bold" type="number" inputMode="numeric" autoFocus
                value={value} onChange={(e) => setValue(e.target.value)} placeholder="?" disabled={busy || left === 0} />
              <Button type="submit" size="lg" className="h-auto px-8" loading={busy} disabled={!valid || left === 0}>Guess</Button>
            </form>
          </>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-5">
            <ColorPicker value={value} onChange={setValue} disabled={busy} />
            <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!valid || left === 0}>Guess this colour</Button>
            <p className="muted text-center text-xs">Match {String(settings.threshold)}% or better to win the round.</p>
          </form>
        )}
      </Panel>
      {moves.length > 0 && (
        <Panel className="p-3 sm:p-4">
          <ul className={game === "color" ? "grid gap-3 sm:grid-cols-2" : "space-y-2"} data-testid="guess-history">
            <AnimatePresence initial={false}>
              {[...moves].reverse().map((m) => (
                <motion.li key={m.moveNumber} layout initial={{ opacity: 0, y: -10, rotate: game === "color" ? -2 : 0 }} animate={{ opacity: 1, y: 0, rotate: 0 }}
                  className={game === "color" ? "flex gap-3 rounded-lg p-2.5" : "well flex items-center gap-3 rounded-xl px-4 py-3"}
                  style={game === "color" ? PAPER : undefined}>
                  <span className={`${game === "color" ? "hidden" : ""} muted w-6 text-sm tabular-nums`}>#{m.moveNumber}</span>
                  {game === "number" ? <NumberRow m={m} /> : game === "word" ? <WordRow m={m} /> : <ColorRow m={m} threshold={Number(settings.threshold)} />}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </Panel>
      )}
    </div>
  );
}

function NumberRow({ m }: { m: { guess: string; result: any } }) {
  const h = m.result.hint as string;
  return (
    <>
      <span className="display flex-1 text-2xl font-semibold tabular-nums">{m.guess}</span>
      <span className="flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold" style={{ background: h === "correct" ? "var(--felt)" : h === "too_high" ? "var(--p1)" : "var(--brand)", color: "#fff" }}>
        {h === "too_high" ? <><ArrowDown size={18} />Too high</> : h === "too_low" ? <><ArrowUp size={18} />Too low</> : <><Check size={18} />Correct!</>}
      </span>
    </>
  );
}

function ColorRow({ m, threshold }: { m: { guess: string; result: any; moveNumber?: number }; threshold: number }) {
  const sim = Number(m.result.similarity);
  const [r, g, b] = hexToRgb(m.guess);
  return (
    <>
      <span className="h-20 w-16 shrink-0 rounded-sm" style={{ background: m.guess, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)" }} title={`rgb(${r}, ${g}, ${b})`} />
      <div className="min-w-0 flex-1" style={{ color: "#2a1d13" }}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-xs font-semibold uppercase tracking-wide">{m.guess.toUpperCase()}</span>
          <span className="display text-2xl font-semibold tabular-nums" style={{ color: m.result.solved ? "var(--felt)" : undefined }}>{sim.toFixed(1)}%</span>
        </div>
        <div className="relative mt-1.5 h-2 rounded-full bg-black/10" aria-label={`Similarity ${sim}%`}>
          <div className="h-full rounded-full" style={{ width: `${sim}%`, background: m.result.solved ? "var(--felt)" : "#2a1d13" }} />
          <div className="absolute top-[-3px] h-[14px] w-0.5 bg-[var(--p1)]" style={{ left: `${threshold}%` }} title={`Target ${threshold}%`} />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] opacity-70">
          <span>Distance {m.result.distance}</span>
          {m.result.channels && <span className="font-mono">R{arrow(m.result.channels.r)} G{arrow(m.result.channels.g)} B{arrow(m.result.channels.b)}</span>}
        </div>
      </div>
    </>
  );
}

/** Paint-chip card stock. */
const PAPER: React.CSSProperties = { background: "#fbf8f1", boxShadow: "0 1px 0 rgba(0,0,0,.08), 0 6px 12px -8px rgba(0,0,0,.45)" };

/** A wooden ruler from min to max: ruled-out ranges are shaded, guesses are pins. */
function Ruler({ min, max, lo, hi, guesses }: { min: number; max: number; lo: number; hi: number; guesses: number[] }) {
  const span = Math.max(1, max - min);
  const x = (v: number) => 2 + ((v - min) / span) * 96;
  const ticks = 20;
  return (
    <div className="relative mt-5 h-16 rounded-md" aria-hidden
      style={{ background: "repeating-linear-gradient(90deg, rgba(0,0,0,.03) 0 2px, transparent 2px 9px), linear-gradient(180deg,#e9c98f,#d8ae6b)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.5), 0 3px 0 #9d7337, 0 8px 12px -8px rgba(0,0,0,.5)" }}>
      {Array.from({ length: ticks + 1 }, (_, i) => (
        <span key={i} className="absolute top-0 w-px bg-[#5a3d1a]" style={{ left: `${2 + (i / ticks) * 96}%`, height: i % 5 === 0 ? 16 : 9, opacity: 0.7 }} />
      ))}
      <span className="absolute bottom-1 left-[2%] text-[11px] font-bold text-[#5a3d1a]">{min}</span>
      <span className="absolute bottom-1 right-[2%] text-[11px] font-bold text-[#5a3d1a]">{max}</span>
      {/* ruled out */}
      <motion.span className="absolute inset-y-0 left-0 rounded-l-md" animate={{ width: `${Math.max(0, x(lo) - 0.5)}%` }} style={{ background: "repeating-linear-gradient(135deg, rgba(60,35,10,.32) 0 4px, rgba(60,35,10,.12) 4px 8px)" }} />
      <motion.span className="absolute inset-y-0 right-0 rounded-r-md" animate={{ width: `${Math.max(0, 100 - x(hi) - 0.5)}%` }} style={{ background: "repeating-linear-gradient(135deg, rgba(60,35,10,.32) 0 4px, rgba(60,35,10,.12) 4px 8px)" }} />
      {guesses.map((g, i) => (
        <motion.span key={i} initial={{ y: -14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="absolute -top-2 -ml-[7px] flex flex-col items-center" style={{ left: `${x(g)}%` }}>
          <span className="h-3.5 w-3.5 rounded-full" style={{ background: glossy("#d6382f") }} />
          <span className="h-5 w-0.5 bg-[#6b5a48]" />
          <span className="mt-0.5 text-[10px] font-bold text-[#3a2815]">{g}</span>
        </motion.span>
      ))}
    </div>
  );
}

const arrow = (d: string) => (d === "up" ? "↑" : d === "down" ? "↓" : "✓");
const TILE: Record<string, React.CSSProperties> = {
  correct: { background: "linear-gradient(180deg,#45ad73,#2f8f5c)", color: "#fff", boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), 0 3px 0 #1d6540" },
  present: { background: "linear-gradient(180deg,#f6c650,#f1b12a)", color: "#3a2706", boxShadow: "inset 0 1px 0 rgba(255,255,255,.5), 0 3px 0 #a8770f" },
  absent: { background: "linear-gradient(180deg,#d9c3a0,#c7ad86)", color: "rgba(58,40,21,.6)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), 0 3px 0 #9d8360" },
};
function WordRow({ m }: { m: { guess: string; result: any } }) {
  const letters: string[] = m.result.letters ?? [];
  return (
    <span className="flex flex-1 gap-1.5" aria-label={letters.map((l, i) => `${m.guess[i]} ${l}`).join(", ")}>
      {m.guess.split("").map((ch, i) => (
        <motion.span key={i} initial={{ rotateX: 90 }} animate={{ rotateX: 0 }} transition={{ delay: i * 0.1 }}
          className="display grid h-12 w-11 place-items-center rounded-md text-2xl font-semibold uppercase"
          style={TILE[letters[i]] ?? TILE.absent}>{ch}</motion.span>
      ))}
    </span>
  );
}
