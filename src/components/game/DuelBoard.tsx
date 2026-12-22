"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { Lock, Check, Hourglass } from "lucide-react";
import type { RoomState, RoundView } from "@/lib/game/state";
import { apiFetch } from "@/lib/client/api";
import { play } from "@/lib/client/fx";
import { useToast } from "../Providers";
import { Button, Panel } from "../ui";
import { ColorPicker } from "./ColorPicker";
import { errMsg } from "./GameBoard";
import { WaxSeal } from "./materials";

type Props = { state: RoomState; round: RoundView; refresh: () => Promise<void>; names: Record<string, string> };

export const RPS = { rock: { emoji: "✊", label: "Rock" }, paper: { emoji: "✋", label: "Paper" }, scissors: { emoji: "✌️", label: "Scissors" } } as const;

/** Turns a prompt's template into text for this viewer. */
export function promptText(p: Record<string, any>, meId: string, names: Record<string, string>) {
  const t: string = p.text ?? "";
  if (p.mode !== "predict") return t;
  const subj = p.subject_id as string;
  return subj === meId ? t.replace(/\{their\}/g, "your") : t.replace(/\{their\}/g, `${names[subj]}'s`);
}
export function optionLabel(p: Record<string, any>, i: number, meId: string, names: Record<string, string>, partnerId: string) {
  const o = String(p.options?.[i] ?? "");
  if (p.mode === "people" && i === 1) return names[partnerId] ?? o;
  return o;
}

/**
 * TRUST MODE board. Both players commit privately; nothing about either
 * answer is visible until both are sealed (or time runs out).
 */
export function DuelBoard({ state, round, refresh, names }: Props) {
  const toast = useToast();
  const me = state.me.id;
  const opp = state.players.find((p) => p.id !== me)!;
  const p = round.prompt ?? {};
  const game = state.session!.gameType;
  const myLock = round.locks.find((l) => l.playerId === me);
  const oppLocked = round.locks.some((l) => l.playerId === opp.id);
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [num, setNum] = useState(50);
  const [color, setColor] = useState("#8b5cf6");

  const lock = async (answer: string) => {
    if (busy || myLock) return;
    setBusy(answer); setPicked(answer);
    try {
      await apiFetch(`/api/rounds/${round.id}/answer`, { body: { answer } });
      play("lock"); await refresh();
    } catch (e) { toast(errMsg(e), "error"); setPicked(null); }
    finally { setBusy(null); }
  };

  const heading = (() => {
    if (game === "rps") return "Choose your move";
    if (game === "sync_number") return "Pick the number your partner will pick";
    if (game === "sync_color") return "Pick the colour your partner will pick";
    if (game === "quiz") return p.text;
    if (game === "wyr") return "Would you rather…";
    return promptText(p, me, names);
  })();
  const sub = (() => {
    if (game === "quiz") return `${String(p.category ?? "").replace(/^./, (c: string) => c.toUpperCase())} · faster correct answers score more`;
    if (p.mode === "predict") return p.subject_id === me ? "Answer honestly — your partner is predicting you." : `Predict ${names[p.subject_id]}'s answer.`;
    if (p.mode === "people") return "Answer as yourself. We'll see if you agree.";
    if (game === "sync_number" || game === "sync_color") return "No talking! The closer you are, the higher your sync score.";
    if (game === "rps") return "Your move is sealed the moment you pick it.";
    return "Answer privately. Both answers are revealed together.";
  })();

  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {p.custom && <span className="well mb-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold">Your question</span>}
            <h2 className="display text-2xl font-semibold leading-tight sm:text-3xl" data-testid="prompt">{heading}</h2>
            <p className="muted mt-1.5">{sub}</p>
          </div>
        </div>

        <div className="mt-6">
          {game === "rps" ? (
            <div className="mx-auto grid max-w-lg grid-cols-3 gap-3 sm:gap-4" role="group" aria-label="Your move">
              {(Object.keys(RPS) as (keyof typeof RPS)[]).map((k) => (
                <motion.button key={k} whileHover={!myLock ? { y: -6, rotate: k === "rock" ? -2 : k === "scissors" ? 2 : 0 } : undefined} whileTap={{ scale: 0.94 }}
                  disabled={!!myLock || !!busy} onClick={() => lock(k)} aria-label={RPS[k].label} aria-pressed={picked === k}
                  animate={{ y: picked === k ? -10 : 0, opacity: myLock && picked !== k ? 0.3 : 1 }}
                  className="focus-ring relative flex aspect-[5/6] flex-col items-center justify-center gap-2 rounded-2xl disabled:cursor-default"
                  style={{ background: "linear-gradient(170deg,#fffdf8,#f1eadc)", color: "#2a1d13",
                    boxShadow: picked === k ? "0 0 0 3px var(--brand), 0 5px 0 #cfc6b6, 0 14px 18px -10px rgba(0,0,0,.6)" : "0 0 0 1px rgba(0,0,0,.1), 0 5px 0 #cfc6b6, 0 12px 16px -10px rgba(0,0,0,.55)" }}>
                  <span className="text-5xl sm:text-6xl">{RPS[k].emoji}</span><span className="display text-lg font-semibold">{RPS[k].label}</span>
                </motion.button>
              ))}
            </div>
          ) : game === "sync_number" ? (
            <div className="space-y-5">
              <p className="display-wide mx-auto w-fit rounded-2xl px-8 py-2 text-center text-7xl font-bold tabular-nums" style={{ background: "#18110c", color: "#ffd27a", textShadow: "0 0 18px rgba(255,190,80,.55)", boxShadow: "inset 0 3px 8px rgba(0,0,0,.8), 0 1px 0 rgba(255,255,255,.08)" }}>{num}</p>
              <input type="range" min={1} max={100} value={num} disabled={!!myLock} onChange={(e) => setNum(Number(e.target.value))}
                className="w-full accent-[var(--brand)]" aria-label="Your number" />
              <Button size="lg" className="w-full" disabled={!!myLock} loading={!!busy} onClick={() => lock(String(num))}><Lock size={18} />Lock {num}</Button>
            </div>
          ) : game === "sync_color" ? (
            <div className="space-y-5">
              <ColorPicker value={color} onChange={setColor} disabled={!!myLock} />
              <Button size="lg" className="w-full" disabled={!!myLock || !/^#[0-9a-f]{6}$/i.test(color)} loading={!!busy} onClick={() => lock(color)}><Lock size={18} />Lock this colour</Button>
            </div>
          ) : (
            <div className={`grid gap-3 ${(p.options?.length ?? 0) === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2"}`} role="group" aria-label="Options">
              {(p.options ?? []).map((_: string, i: number) => (
                <motion.button key={i} whileTap={{ y: 3 }} disabled={!!myLock || !!busy} onClick={() => lock(String(i))}
                  aria-pressed={picked === String(i)} data-testid={`option-${i}`}
                  animate={{ opacity: myLock && picked !== String(i) && picked !== null ? 0.35 : 1 }}
                  className="focus-ring group flex min-h-[4.5rem] items-center gap-4 rounded-2xl px-4 py-3.5 text-left text-lg font-semibold text-white disabled:cursor-default"
                  style={{ background: picked === String(i) ? "linear-gradient(180deg,#4a6ee6,#2e56d6)" : "linear-gradient(180deg,#2c2520,#1d1814)",
                    boxShadow: picked === String(i) ? "inset 0 0 0 2px #ffd27a, 0 4px 0 #1b3896, 0 0 22px rgba(255,210,122,.35)" : "inset 0 1px 0 rgba(255,255,255,.1), inset 0 0 0 1px rgba(255,210,122,.25), 0 4px 0 #0e0b08" }}>
                  <span className="display grid h-9 w-9 shrink-0 rotate-45 place-items-center rounded-md text-base font-bold"
                    style={{ background: "linear-gradient(135deg,#ffe2a1,#d9a23a)", color: "#3a2706", boxShadow: "0 2px 0 #8a6114" }}>
                    <span className="-rotate-45">{game === "quiz" ? "ABCD"[i] : i + 1}</span>
                  </span>
                  <span className="flex-1">{optionLabel(p, i, me, names, opp.id)}</span>
                </motion.button>
              ))}
            </div>
          )}
        </div>
      </Panel>

      <div className="grid grid-cols-2 gap-3" data-testid="lock-status">
        {[{ id: me, label: "You", locked: !!myLock }, { id: opp.id, label: opp.nickname, locked: oppLocked }].map((x) => (
          <div key={x.id} className="surface flex items-center gap-3 rounded-2xl px-4 py-3">
            {x.locked
              ? <WaxSeal size={38} fresh />
              : <motion.span animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.6 }} className="well grid h-9 w-9 place-items-center rounded-full muted"><Hourglass size={16} /></motion.span>}
            <div className="min-w-0"><p className="truncate font-semibold">{x.label}</p>
              <p className="muted text-xs">{x.locked ? "Sealed" : "Thinking…"}</p></div>
            {x.locked && <Check size={18} className="ml-auto text-[var(--felt)]" />}
          </div>
        ))}
      </div>
      {myLock && <p className="hash muted text-center" title="Your commitment">Your seal: {myLock.hash.slice(0, 24)}…</p>}
    </div>
  );
}
