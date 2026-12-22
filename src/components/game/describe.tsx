"use client";
import type { RoundView } from "@/lib/game/state";
import { Answer } from "./Fairness";
import { RPS, promptText, optionLabel } from "./DuelBoard";
import { CodeView } from "./SecretGames";

const OUT: Record<string, string> = {
  solved: "cracked it", failed: "survived", timeout: "ran out of time", setter_timeout: "secret never locked",
  forfeit: "forfeit", tie: "tie — throw again", draw: "draw", void: "nobody answered", turn_timeout: "turn timed out",
};

/** One-line human summary of a finished round, for any game. */
export function describeRound(r: RoundView, gameType: string, names: Record<string, string>, meId: string, settings?: Record<string, any>): { visual?: React.ReactNode; text: string } {
  const res = r.result ?? {};
  const ans = (res.answers ?? {}) as Record<string, string | null>;
  // Always list players in seat order (names is built from players sorted by seat),
  // never in JSON key order, which depends on the UUIDs.
  const ids = [...Object.keys(names).filter((id) => id in ans), ...Object.keys(ans).filter((id) => !(id in names))];
  const other = ids.find((i) => i !== meId) ?? "";
  const nm = (id: string | null | undefined) => (id ? names[id] ?? "Player" : "—");
  const wins = (id: string | null | undefined) => (id === meId ? "You win" : `${nm(id)} wins`);
  switch (gameType) {
    case "codebreaker":
      return {
        visual: r.reveal ? <CodeView code={r.reveal.answer} mode={String(settings?.mode ?? "digits")} size={24} /> : undefined,
        text: r.outcome === "solved" ? `${nm(r.guesserId)} cracked it in ${r.attemptsUsed} ${r.attemptsUsed === 1 ? "try" : "tries"}`
          : r.outcome === "setter_timeout" ? `${nm(r.setterId)} didn't lock in time` : `${nm(r.setterId)}'s code stayed unbroken`,
      };
    case "hangman":
      return {
        visual: r.reveal ? <span className="display text-lg font-bold uppercase tracking-wider">{r.reveal.answer}</span> : undefined,
        text: r.outcome === "solved" ? `${nm(r.guesserId)} solved it with ${r.maxAttempts - r.attemptsUsed} ${r.maxAttempts - r.attemptsUsed === 1 ? "heart" : "hearts"} left`
          : r.outcome === "setter_timeout" ? `${nm(r.setterId)} didn't lock in time` : `${nm(r.setterId)}'s word survived`,
      };
    case "ludo":
      return { text: r.winnerId ? `${wins(r.winnerId)} — every token home` : "No winner" };
    case "snakes":
      return { text: r.winnerId ? `${wins(r.winnerId)} — first to 100` : "No winner" };
    case "dots": {
      const bx = res.boxes ?? {};
      return { text: `${r.winnerId ? wins(r.winnerId) : "Draw"}${bx.R != null ? `, ${bx.R}–${bx.Y} boxes` : r.outcome === "turn_timeout" ? " on time" : ""}` };
    }
    case "reversi": {
      const d = res.discs ?? {};
      return { text: `${r.winnerId ? wins(r.winnerId) : "Draw"}${d.R != null ? `, ${Math.max(d.R, d.Y)}–${Math.min(d.R, d.Y)} discs` : r.outcome === "turn_timeout" ? " on time" : ""}` };
    }
    case "connect4":
      return { text: r.winnerId ? `${nm(r.winnerId)} connected four${r.outcome === "turn_timeout" ? " (on time)" : ""}` : "Board full — draw" };
    case "number": case "color": case "word":
      return {
        visual: r.reveal ? <Answer gameType={gameType} answer={r.reveal.answer} /> : undefined,
        text: r.outcome === "solved" ? `${nm(r.guesserId)} cracked it in ${r.attemptsUsed}`
          : r.outcome === "setter_timeout" ? `${nm(r.setterId)} didn't lock in time` : `${nm(r.setterId)}'s secret ${OUT[r.outcome ?? ""] ?? "held"}`,
      };
    case "rps":
      return {
        visual: <span className="text-2xl">{ids.map((i) => (ans[i] ? RPS[ans[i] as keyof typeof RPS].emoji : "⏳")).join(" vs ")}</span>,
        text: r.winnerId ? `${wins(r.winnerId)} the throw` : OUT[r.outcome ?? ""] ?? "",
      };
    case "tictactoe":
      return { text: r.winnerId ? `${wins(r.winnerId)}${r.outcome === "turn_timeout" ? " on time" : ""}` : "Draw" };
    case "memory":
      return { text: r.winnerId ? `${nm(r.winnerId)} found the most pairs` : "Even split" };
    case "sync_number": case "sync_color":
      return {
        visual: <span className="flex items-center gap-2">{ids.map((i) => ans[i] ? <Answer key={i} gameType={gameType} answer={ans[i]!} /> : <span key={i}>—</span>)}</span>,
        text: `${res.compat ?? 0}% in sync`,
      };
    case "quiz": {
      const p = r.prompt ?? {};
      return { text: `${p.text} — ${p.options?.[res.key] ?? "?"}. ${ids.filter((i) => res.correct?.[i]).map(nm).join(" & ") || "Nobody"} got it` };
    }
    default: {
      const p = r.prompt ?? {};
      const label = (who: string) => (ans[who] != null ? optionLabel(p, Number(ans[who]), who, names, ids.find((x) => x !== who) ?? "") : "no answer");
      const q = p.mode === "predict"
        ? String(p.text ?? "").replace(/\{their\}/g, p.subject_id === meId ? "your" : `${nm(p.subject_id)}'s`)
        : promptText(p, meId, names);
      return { text: `${q} ${nm(meId)}: ${label(meId)} · ${nm(other)}: ${label(other)} — ${res.match ? "match ✓" : "different"}` };
    }
  }
}
