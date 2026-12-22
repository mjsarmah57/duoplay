"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, X } from "lucide-react";
import type { GameType } from "@/lib/game/schemas";
import { RULES } from "@/lib/game/rules";
import { GAME_BY_ID } from "@/lib/game/catalog";
import { GamePreview } from "../GamePreview";

/** The rules of one game, as a list. */
export function RulesList({ game, className = "" }: { game: GameType; className?: string }) {
  return (
    <ul className={`space-y-2 text-sm ${className}`}>
      {RULES[game].map((r, i) => (
        <li key={i} className="flex gap-2.5"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--p1)]" />{r}</li>
      ))}
    </ul>
  );
}

/** A "How to play" button that opens the rules as a sheet. `dark` styles it for the scoreboard bar. */
export function HowToPlay({ game, dark }: { game: GameType; dark?: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc);
  }, [open]);
  const info = GAME_BY_ID[game];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-testid="how-to-play"
        className={`focus-ring inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold transition ${dark ? "text-white/60 hover:bg-white/10 hover:text-white" : "muted hover:text-[var(--text)]"}`}>
        <BookOpen size={14} />How to play
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 grid place-items-end bg-black/60 sm:place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div role="dialog" aria-modal="true" aria-labelledby="rules-title" onClick={(e) => e.stopPropagation()}
              initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }}
              className="surface max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-6 !shadow-2xl sm:rounded-3xl">
              <div className="flex items-start justify-between gap-3">
                <h2 id="rules-title" className="display text-2xl font-semibold">How to play {info?.name}</h2>
                <button onClick={() => setOpen(false)} className="focus-ring muted rounded-lg p-1 hover:text-[var(--text)]" aria-label="Close" autoFocus><X size={20} /></button>
              </div>
              <div className="well mt-4 overflow-hidden rounded-2xl"><GamePreview game={game} className="mx-auto block h-36 w-auto" /></div>
              <RulesList game={game} className="mt-5" />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
