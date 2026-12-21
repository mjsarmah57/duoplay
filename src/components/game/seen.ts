"use client";
import type { RoundView } from "@/lib/game/state";
/**
 * Remembers each commitment the first time this browser sees it, so the
 * final verification can also prove nobody swapped a seal mid-round.
 */
const k = (key: string) => `dp-seen-${key}`;
export function rememberSeals(r: RoundView) {
  try {
    for (const l of r.locks) if (!sessionStorage.getItem(k(`${r.id}:${l.playerId}`)))
      sessionStorage.setItem(k(`${r.id}:${l.playerId}`), JSON.stringify({ hash: l.hash, at: Date.now() }));
    if (r.server && !sessionStorage.getItem(k(`${r.id}:server`)))
      sessionStorage.setItem(k(`${r.id}:server`), JSON.stringify({ hash: r.server.hash, at: Date.now() }));
  } catch {}
}
export function firstSeen(key: string): { hash: string; at: number } | null {
  try { const v = sessionStorage.getItem(k(key)); return v ? JSON.parse(v) : null; } catch { return null; }
}
