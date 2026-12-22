"use client";
import { useEffect, useState } from "react";
import { BadgeCheck, ShieldAlert, Loader2, ChevronDown } from "lucide-react";
import type { RoundView } from "@/lib/game/state";
import { verifyCommitment, canonicalPreimage } from "@/lib/crypto/commitment";
import { firstSeen } from "./seen";
import { verifyRolls } from "@/lib/crypto/dice";

export const DICE_GAMES = ["ludo", "snakes"];
const rollsOf = (round: RoundView) => (round.moves ?? []).filter((m) => m.guess === "roll").map((m) => m.result as { roll: number; dice: number });

export const SERVER_ID = "00000000-0000-0000-0000-000000000000";
type Status = "checking" | "verified" | "failed" | "none";

export interface Seal { key: string; label: string; playerId: string; hash: string; lockedAt: string; answer?: string; salt?: string }

/** Every commitment in a round: players' answers and the server's hidden key/layout. */
export function sealsOf(round: RoundView, names: Record<string, string>): Seal[] {
  const out: Seal[] = [];
  for (const l of round.locks) {
    const rv = round.reveals.find((r) => r.playerId === l.playerId);
    out.push({ key: `${round.id}:${l.playerId}`, label: `${names[l.playerId] ?? "Player"}'s answer`, playerId: l.playerId,
      hash: l.hash, lockedAt: l.lockedAt, answer: rv?.answer, salt: rv?.salt });
  }
  if (round.server) {
    const dice = typeof round.board?.rolls === "number";
    out.push({ key: `${round.id}:server`, label: dice ? "Dice seed (server)" : round.board ? "Board layout (server)" : "Answer key (server)", playerId: SERVER_ID,
      hash: round.server.hash, lockedAt: round.server.lockedAt, answer: round.server.reveal?.secret, salt: round.server.reveal?.salt });
  }
  return out;
}

/** Recomputes every SHA-256 commitment IN THIS BROWSER with Web Crypto. */
export function useVerification(round: RoundView, gameType: string) {
  const [res, setRes] = useState<{ status: Status; detail: Record<string, { ok: boolean; recomputed: string; swapped: boolean }>;
    dice?: { ok: boolean; checked: number; bad: number[] } }>({ status: "checking", detail: {} });
  useEffect(() => {
    const seals = sealsOf(round, {});
    const revealed = seals.filter((s) => s.answer != null && s.salt != null);
    if (!revealed.length) { setRes({ status: "none", detail: {} }); return; }
    let live = true;
    Promise.all(revealed.map(async (s) => {
      const v = await verifyCommitment({ roundId: round.id, playerId: s.playerId, gameType, answer: s.answer!, salt: s.salt! }, s.hash);
      const seen = firstSeen(s.key);
      const swapped = !!seen && seen.hash !== s.hash;
      return [s.key, { ok: v.valid && !swapped, recomputed: v.recomputed, swapped }] as const;
    })).then(async (list) => {
      // dice games: every recorded roll must follow from the revealed seed
      const seed = round.server?.reveal?.secret;
      const dice = DICE_GAMES.includes(gameType) && seed ? await verifyRolls(seed, rollsOf(round)) : undefined;
      if (!live) return;
      const detail = Object.fromEntries(list);
      setRes({ status: list.every(([, d]) => d.ok) && (dice?.ok ?? true) ? "verified" : "failed", detail, dice });
    });
    return () => { live = false; };
  }, [round, gameType]);
  return res;
}

export function VerifiedBadge({ status }: { status: Status }) {
  if (status === "checking") return <span className="inline-flex items-center gap-1.5 text-sm font-semibold muted"><Loader2 size={16} className="animate-spin" />Checking</span>;
  if (status === "none") return <span className="text-sm font-semibold muted">Nothing sealed</span>;
  const ok = status === "verified";
  return (
    <span data-testid="verify-badge" className="inline-flex -rotate-3 items-center gap-1.5 rounded-md px-2.5 py-0.5 text-xs font-extrabold tracking-[0.12em]"
      style={{ color: ok ? "var(--felt)" : "var(--danger)", border: "2px solid currentColor", boxShadow: "inset 0 0 0 1px currentColor", background: "color-mix(in srgb, currentColor 8%, transparent)" }}>
      {ok ? <BadgeCheck size={15} /> : <ShieldAlert size={15} />}{ok ? "VERIFIED" : "FAILED"}
    </span>
  );
}

export function Answer({ gameType, answer }: { gameType: string; answer: string }) {
  return gameType === "color" || gameType === "sync_color"
    ? <span className="inline-flex items-center gap-2"><span className="inline-block h-6 w-6 rounded-lg border border-[var(--line)]" style={{ background: answer }} /><span className="font-mono">{answer.toUpperCase()}</span></span>
    : <span className="display text-2xl font-bold">{gameType === "word" ? answer.toUpperCase() : answer}</span>;
}

export function FairnessCard({ round, gameType, names, title }: { round: RoundView; gameType: string; names: Record<string, string>; title?: React.ReactNode }) {
  const v = useVerification(round, gameType);
  const [open, setOpen] = useState(false);
  const seals = sealsOf(round, names);
  return (
    <div className="well rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3"><span className="font-semibold">Round {round.number}</span>{title}</div>
        <VerifiedBadge status={v.status} />
      </div>
      {seals.length > 0 && (
        <>
          <button onClick={() => setOpen(!open)} aria-expanded={open} className="focus-ring muted mt-3 inline-flex items-center gap-1 rounded text-sm hover:text-[var(--text)]">
            <ChevronDown size={16} className={open ? "rotate-180 transition" : "transition"} />{open ? "Hide proof" : `Show proof (${seals.length} ${seals.length === 1 ? "seal" : "seals"})`}
          </button>
          {open && seals.map((s) => {
            const d = v.detail[s.key]; const seen = firstSeen(s.key);
            return (
              <dl key={s.key} className="mt-4 grid gap-2.5 border-t border-[var(--line)] pt-4 text-sm sm:grid-cols-[10rem_1fr]">
                <dt className="muted">Sealed</dt><dd className="font-semibold">{s.label}</dd>
                <dt className="muted">Commitment created</dt><dd>{new Date(s.lockedAt).toLocaleString()}</dd>
                <dt className="muted">Round ID</dt><dd className="hash">{round.id}</dd>
                <dt className="muted">Commitment (SHA-256)</dt><dd className="hash">{s.hash}</dd>
                <dt className="muted">Recomputed here</dt><dd className="hash" style={{ color: d?.ok ? "var(--felt)" : "var(--danger)" }}>{d?.recomputed ?? "—"}</dd>
                {s.answer != null && s.salt != null && <>
                  <dt className="muted">Revealed value</dt><dd className="font-mono break-all">{s.answer}</dd>
                  <dt className="muted">Revealed salt</dt><dd className="hash">{s.salt}</dd>
                  <dt className="muted">Preimage</dt>
                  <dd className="hash whitespace-pre-wrap rounded-lg p-2" style={{ background: "var(--bg)" }}>{canonicalPreimage({ roundId: round.id, playerId: s.playerId, gameType, answer: s.answer, salt: s.salt })}</dd></>}
                {s.playerId === SERVER_ID && v.dice && <>
                  <dt className="muted">Dice rolls</dt>
                  <dd className="font-semibold" style={{ color: v.dice.ok ? "var(--felt)" : "var(--danger)" }} data-testid="dice-check">
                    {v.dice.ok ? `All ${v.dice.checked} rolls recomputed from the seed — they match` : `Rolls ${v.dice.bad.join(", ")} don't match the seed`}</dd></>}
                <dt className="muted">Seal you received</dt>
                <dd>{seen ? (seen.hash === s.hash ? `Matches — received ${new Date(seen.at).toLocaleTimeString()}` : "DIFFERENT from the one now shown") : "Not recorded on this device"}</dd>
              </dl>
            );
          })}
        </>
      )}
    </div>
  );
}
