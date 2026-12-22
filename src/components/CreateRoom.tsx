"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Label, Segmented } from "./ui";
import { apiFetch, ApiError } from "@/lib/client/api";
import { useToast } from "./Providers";
import { GAMES, GAME_BY_ID, COUPLE_PACKS } from "@/lib/game/catalog";
import type { GameType as GT } from "@/lib/game/schemas";
import clsx from "./clsx";
import { GamePreview } from "./GamePreview";
import { RulesList } from "./game/HowToPlay";

export type GameType = GT;
export interface RoomConfig { gameType: GameType; bestOf: 1 | 3 | 5; settings: Record<string, number | string | boolean> }

const GROUPS = ["Classic", "Board games", "Trust Mode", "Couples & friends"] as const;

function NumField({ k, label, def, s, set, disabled, min, max }: { k: string; label: string; def: number; s: Record<string, any>; set: (k: string, v: number) => void; disabled?: boolean; min?: number; max?: number }) {
  return (
    <div><Label htmlFor={`cfg-${k}`}>{label}</Label>
      <input id={`cfg-${k}`} className="input" type="number" inputMode="numeric" disabled={disabled} min={min} max={max}
        value={typeof s[k] === "number" ? s[k] : def} onChange={(e) => set(k, Number(e.target.value))} /></div>
  );
}

export function RoomConfigForm({ value, onChange, disabled, compact }: { value: RoomConfig; onChange: (v: RoomConfig) => void; disabled?: boolean; compact?: boolean }) {
  const s = value.settings;
  const set = (k: string, v: number | string | boolean) => onChange({ ...value, settings: { ...s, [k]: v } });
  const info = GAME_BY_ID[value.gameType];
  const str = (k: string, d: string) => (typeof s[k] === "string" ? (s[k] as string) : d);
  return (
    <div className="space-y-5">
      <div className="space-y-4">
        {GROUPS.map((group) => (
          <div key={group}>
            <p className="muted mb-2 text-sm font-medium">{group}</p>
            <div className={clsx("grid gap-2", compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}>
              {GAMES.filter((g) => g.group === group).map((g) => (
                <button key={g.id} type="button" disabled={disabled} aria-pressed={value.gameType === g.id}
                  onClick={() => onChange({ gameType: g.id, bestOf: g.bestOf ? value.bestOf : 1, settings: {} })}
                  className={clsx("focus-ring flex flex-col gap-1.5 rounded-xl p-2 text-left text-sm font-semibold disabled:opacity-60",
                    value.gameType === g.id ? "btn-toy" : "btn-tray")}>
                  <span className={clsx("block overflow-hidden rounded-lg", value.gameType === g.id ? "bg-black/20" : "well")}>
                    <GamePreview game={g.id} className="block aspect-[16/10] w-full" />
                  </span>
                  <span className="flex items-center gap-1.5 px-1 pb-0.5">
                    <g.icon size={15} className={clsx("shrink-0", value.gameType === g.id ? "text-white" : "text-[var(--link)]")} />{g.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="well flex items-center gap-4 rounded-2xl p-3" data-testid="game-preview">
        <GamePreview game={value.gameType} className="w-28 shrink-0 sm:w-36" />
        <div className="min-w-0">
          <p className="display text-lg font-semibold">{info.name}</p>
          <p className="muted text-sm">{info.blurb}</p>
          <details className="mt-1.5 text-sm">
            <summary className="focus-ring cursor-pointer select-none rounded font-semibold text-[var(--link)]">How to play</summary>
            <RulesList game={value.gameType} className="mt-2" />
          </details>
        </div>
      </div>

      {info.bestOf && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-medium">Match length</span>
          <Segmented label="Match length" disabled={disabled} value={value.bestOf}
            options={[{ value: 1, label: "1 round" }, { value: 3, label: "Best of 3" }, { value: 5, label: "Best of 5" }]}
            onChange={(v) => onChange({ ...value, bestOf: v as 1 | 3 | 5 })} />
        </div>
      )}

      {value.gameType === "number" && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <NumField k="min" label="From" def={1} s={s} set={set} disabled={disabled} />
          <NumField k="max" label="To" def={100} s={s} set={set} disabled={disabled} />
          <NumField k="attempts" label="Attempts" def={7} s={s} set={set} disabled={disabled} />
          <NumField k="time_limit_sec" label="Seconds" def={90} s={s} set={set} disabled={disabled} />
        </div>
      )}
      {value.gameType === "color" && (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><Label>Difficulty</Label>
            <Segmented label="Difficulty" disabled={disabled} value={str("difficulty", "medium")}
              options={[{ value: "easy", label: "Easy" }, { value: "medium", label: "Medium" }, { value: "hard", label: "Hard" }]}
              onChange={(v) => set("difficulty", v)} />
            <p className="muted mt-2 text-xs">Easy: 85% match, 8 tries, hints · Medium: 92%, 7 tries, hints · Hard: 96%, 6 tries, no hints</p>
          </div>
          <div className="w-28"><NumField k="time_limit_sec" label="Seconds" def={120} s={s} set={set} disabled={disabled} /></div>
        </div>
      )}
      {value.gameType === "codebreaker" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-4">
            <div><Label>Code made of</Label>
              <Segmented label="Code made of" disabled={disabled} value={str("mode", "digits")}
                options={[{ value: "digits", label: "Numbers 0–9" }, { value: "colors", label: "Colours" }]}
                onChange={(v) => onChange({ ...value, settings: { ...s, mode: v, ...(v === "colors" ? { colors: 6 } : {}) } })} /></div>
            {str("mode", "digits") === "colors" && (
              <div><Label>Palette</Label>
                <Segmented label="Palette size" disabled={disabled} value={typeof s.colors === "number" ? s.colors : 6}
                  options={[{ value: 6, label: "6 colours" }, { value: 8, label: "8 colours" }]} onChange={(v) => set("colors", v)} /></div>
            )}
            <div><Label>Repeats</Label>
              <Segmented label="Repeats" disabled={disabled} value={s.repeats === true ? "yes" : "no"}
                options={[{ value: "no", label: "Off" }, { value: "yes", label: "On" }]}
                onChange={(v) => onChange({ ...value, settings: { ...s, repeats: v === "yes" } as never })} /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <NumField k="length" label="Code length" def={4} s={s} set={set} disabled={disabled} min={3} max={6} />
            <NumField k="attempts" label="Tries" def={10} s={s} set={set} disabled={disabled} min={1} max={20} />
            <NumField k="time_limit_sec" label="Seconds" def={300} s={s} set={set} disabled={disabled} />
          </div>
          <p className="muted text-xs">After each guess, a red pin means right symbol in the right hole; a white pin means right symbol, wrong hole.</p>
        </div>
      )}
      {value.gameType === "hangman" && (
        <div className="grid grid-cols-2 gap-3">
          <NumField k="lives" label="Hearts (wrong guesses allowed)" def={7} s={s} set={set} disabled={disabled} min={4} max={12} />
          <NumField k="time_limit_sec" label="Seconds" def={240} s={s} set={set} disabled={disabled} />
        </div>
      )}
      {value.gameType === "ludo" && (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><Label>Tokens each</Label>
            <Segmented label="Tokens each" disabled={disabled} value={s.tokens === 2 ? 2 : 4}
              options={[{ value: 2, label: "2 — quick game" }, { value: 4, label: "4 — classic" }]} onChange={(v) => set("tokens", v)} /></div>
          <div className="w-32"><NumField k="time_limit_sec" label="Secs per move" def={30} s={s} set={set} disabled={disabled} min={10} max={120} /></div>
        </div>
      )}
      {value.gameType === "snakes" && (
        <div className="w-40"><NumField k="time_limit_sec" label="Secs per roll" def={20} s={s} set={set} disabled={disabled} min={10} max={120} /></div>
      )}
      {value.gameType === "dots" && (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><Label>Board</Label>
            <Segmented label="Board size" disabled={disabled} value={typeof s.size === "number" ? s.size : 4}
              options={[{ value: 3, label: "3×3" }, { value: 4, label: "4×4" }, { value: 5, label: "5×5" }]} onChange={(v) => set("size", v)} /></div>
          <div className="w-32"><NumField k="time_limit_sec" label="Secs per turn" def={30} s={s} set={set} disabled={disabled} min={10} max={120} /></div>
        </div>
      )}
      {value.gameType === "reversi" && (
        <div className="w-40"><NumField k="time_limit_sec" label="Secs per turn" def={30} s={s} set={set} disabled={disabled} min={10} max={120} /></div>
      )}
      {value.gameType === "connect4" && (
        <div className="w-40"><NumField k="time_limit_sec" label="Secs per turn" def={30} s={s} set={set} disabled={disabled} /></div>
      )}
      {value.gameType === "word" && (
        <div className="grid grid-cols-3 gap-3">
          <NumField k="length" label="Letters" def={5} s={s} set={set} disabled={disabled} min={4} max={7} />
          <NumField k="attempts" label="Attempts" def={6} s={s} set={set} disabled={disabled} />
          <NumField k="time_limit_sec" label="Seconds" def={180} s={s} set={set} disabled={disabled} />
        </div>
      )}
      {value.gameType === "memory" && (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><Label>Board size</Label>
            <Segmented label="Pairs" disabled={disabled} value={typeof s.pairs === "number" ? s.pairs : 8}
              options={[{ value: 6, label: "6 pairs" }, { value: 8, label: "8 pairs" }, { value: 10, label: "10 pairs" }]}
              onChange={(v) => set("pairs", v)} /></div>
          <div className="w-32"><NumField k="time_limit_sec" label="Secs per turn" def={30} s={s} set={set} disabled={disabled} /></div>
        </div>
      )}
      {(value.gameType === "rps" || value.gameType === "tictactoe") && (
        <div className="w-40"><NumField k="time_limit_sec" label={value.gameType === "rps" ? "Secs per throw" : "Secs per turn"} def={value.gameType === "rps" ? 20 : 30} s={s} set={set} disabled={disabled} /></div>
      )}
      {value.gameType === "quiz" && (
        <div className="space-y-3">
          <div><Label>Category</Label>
            <Segmented label="Category" disabled={disabled} value={str("category", "mixed")}
              options={[["mixed", "Mixed"], ["general", "General"], ["science", "Science"], ["geography", "Geography"], ["tech", "Tech"], ["india", "India"]].map(([v, l]) => ({ value: v, label: l }))}
              onChange={(v) => set("category", v)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <NumField k="questions" label="Questions" def={5} s={s} set={set} disabled={disabled} min={3} max={15} />
            <NumField k="time_limit_sec" label="Secs per question" def={20} s={s} set={set} disabled={disabled} />
          </div>
        </div>
      )}
      {value.gameType === "couple" && (
        <div className="space-y-3">
          <div><Label htmlFor="cfg-pack">Question pack</Label>
            <select id="cfg-pack" className="input" disabled={disabled} value={str("pack", "mix")} onChange={(e) => set("pack", e.target.value)}>
              {COUPLE_PACKS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {str("pack", "mix") === "custom" && <p className="muted mt-2 text-xs">Add your questions in the lobby. They're visible only to the two of you.</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumField k="questions" label="Questions" def={8} s={s} set={set} disabled={disabled} min={3} max={15} />
            <NumField k="time_limit_sec" label="Secs per question" def={45} s={s} set={set} disabled={disabled} />
          </div>
        </div>
      )}
      {(value.gameType === "wyr" || value.gameType === "sync_number" || value.gameType === "sync_color") && (
        <div className="grid grid-cols-2 gap-3">
          <NumField k="questions" label="Rounds" def={value.gameType === "wyr" ? 7 : 5} s={s} set={set} disabled={disabled} min={3} max={15} />
          <NumField k="time_limit_sec" label="Secs per round" def={value.gameType === "sync_color" ? 30 : value.gameType === "wyr" ? 30 : 20} s={s} set={set} disabled={disabled} />
        </div>
      )}
    </div>
  );
}

export function CreateRoom({ initial }: { initial?: Partial<RoomConfig> }) {
  const router = useRouter(); const toast = useToast();
  const [cfg, setCfg] = useState<RoomConfig>({ gameType: "number", bestOf: 3, settings: {}, ...initial });
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try {
      const r = await apiFetch<{ code: string }>("/api/rooms", { body: cfg });
      router.push(`/room/${r.code}`);
    } catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't create the room", "error"); setBusy(false); }
  };
  return (
    <div className="space-y-6">
      <RoomConfigForm value={cfg} onChange={setCfg} compact />
      <Button size="lg" className="w-full" onClick={create} loading={busy}>Create private room</Button>
    </div>
  );
}
