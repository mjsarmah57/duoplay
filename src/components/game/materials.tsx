"use client";
/**
 * Physical materials shared by every board: glossy plastic, painted wood,
 * card stock and wax. Pure CSS/SVG — no images to load.
 */
import { motion } from "framer-motion";
import { Lock } from "lucide-react";
import { shade } from "./material-styles";
export * from "./material-styles";

/** Red wax seal with an embossed lock — the mark of a locked commitment. */
export function WaxSeal({ size = 64, fresh, color = "#b3261e" }: { size?: number; fresh?: boolean; color?: string }) {
  const id = `wax-${size}-${color.slice(1)}`;
  return (
    <motion.span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}
      initial={fresh ? { scale: 1.6, opacity: 0, rotate: -18 } : false} animate={{ scale: 1, opacity: 1, rotate: -8 }}
      transition={{ type: "spring", stiffness: 320, damping: 16 }} aria-hidden>
      <svg viewBox="0 0 64 64" width={size} height={size} className="absolute inset-0 drop-shadow-[0_3px_3px_rgba(0,0,0,.35)]">
        <defs>
          <radialGradient id={id} cx="38%" cy="32%" r="75%">
            <stop offset="0" stopColor={shade(color, 0.35)} /><stop offset=".55" stopColor={color} /><stop offset="1" stopColor={shade(color, -0.45)} />
          </radialGradient>
        </defs>
        {/* uneven blob of poured wax */}
        <path fill={`url(#${id})`} d="M32 2c5 0 7 3 11 4s8 1 10 5 0 7 2 11 6 6 6 10-4 6-5 10 1 8-3 11-8 1-11 4-5 5-10 5-7-3-11-4-8-1-10-5 0-7-2-11-6-6-6-10 4-6 5-10-1-8 3-11 8-1 11-4 5-5 10-5z" />
        <circle cx="32" cy="32" r="19" fill="none" stroke={shade(color, -0.4)} strokeWidth="2.2" opacity=".75" />
        <circle cx="32" cy="32" r="19" fill="none" stroke={shade(color, 0.4)} strokeWidth="1" opacity=".5" transform="translate(-.8 -.8)" />
      </svg>
      <Lock size={size * 0.3} strokeWidth={2.6} className="relative" style={{ color: shade(color, -0.45), filter: `drop-shadow(-0.6px -0.6px 0 ${shade(color, 0.35)})` }} />
    </motion.span>
  );
}

/** Lamp-style scoreboard bulb: lit when a round is won. */
export function Bulb({ lit, color, size = 14 }: { lit: boolean; color: string; size?: number }) {
  return (
    <span className="inline-block rounded-full transition-all duration-500" style={{
      width: size, height: size,
      background: lit ? `radial-gradient(circle at 40% 35%, #fff 0 12%, ${shade(color, 0.3)} 30%, ${color} 70%)` : "radial-gradient(circle at 40% 35%, #5a4a3d, #241a12)",
      boxShadow: lit ? `0 0 10px 2px ${color}aa, inset 0 -1px 2px rgba(0,0,0,.4)` : "inset 0 1px 2px rgba(0,0,0,.7), 0 1px 0 rgba(255,255,255,.08)",
    }} />
  );
}
