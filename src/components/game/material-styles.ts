/** Pure style helpers for physical materials — usable from server and client components. */
import type { CSSProperties } from "react";

/** Mix a hex colour toward black (amt<0) or white (amt>0). */
export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt));
  return "#" + ch.map((c) => c.toString(16).padStart(2, "0")).join("");
}

/** Glossy injection-moulded plastic sphere (pegs, balls). */
export function glossy(hex: string) {
  return [
    "radial-gradient(circle at 34% 28%, rgba(255,255,255,.95) 0 7%, rgba(255,255,255,.35) 13%, rgba(255,255,255,0) 26%)",
    `radial-gradient(circle at 62% 78%, ${shade(hex, 0.18)} 0, transparent 38%)`,
    `radial-gradient(circle at 45% 40%, ${shade(hex, 0.08)} 0, ${hex} 48%, ${shade(hex, -0.42)} 100%)`,
  ].join(",");
}

/** A flat plastic disc with a moulded rim (Connect Four counters, tokens). */
export function discFace(hex: string) {
  return [
    "radial-gradient(circle at 36% 30%, rgba(255,255,255,.55) 0 8%, rgba(255,255,255,0) 30%)",
    `radial-gradient(circle, ${hex} 0 54%, ${shade(hex, -0.3)} 56%, ${shade(hex, 0.12)} 61%, ${hex} 70%, ${shade(hex, -0.38)} 100%)`,
  ].join(",");
}

export const PIECE = {
  red: "#d6382f",
  gold: "#f1b12a",
} as const;

/** The plastic shell of a game board (frame colour, depth and highlights). */
export function plastic(hex: string) {
  return {
    background: `linear-gradient(180deg, ${shade(hex, 0.14)}, ${hex} 18%, ${hex} 82%, ${shade(hex, -0.18)})`,
    boxShadow: `inset 0 2px 0 ${shade(hex, 0.35)}, inset 0 -3px 0 ${shade(hex, -0.35)}, 0 6px 0 ${shade(hex, -0.5)}, 0 18px 30px -12px rgba(0,0,0,.55)`,
  } as CSSProperties;
}

/** A hole drilled through a board, showing depth. */
export const hole: CSSProperties = {
  background: "radial-gradient(circle at 50% 35%, rgba(0,0,0,.55), rgba(0,0,0,.25) 70%)",
  boxShadow: "inset 0 3px 5px rgba(0,0,0,.65), 0 1px 0 rgba(255,255,255,.18)",
};

