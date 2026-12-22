"use client";
import { motion } from "framer-motion";
import { WaxSeal } from "./materials";

/** A sealed envelope: the commitment, printed like a postmark under a wax seal. */
export function Seal({ hash, lockedAt, who, compact, fresh }: { hash: string; lockedAt: string; who: string; compact?: boolean; fresh?: boolean }) {
  const time = new Date(lockedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
  return (
    <motion.div initial={fresh ? { y: 14, opacity: 0, rotate: 1.5 } : false} animate={{ y: 0, opacity: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 240, damping: 20 }}
      className={`seal surface relative overflow-hidden rounded-2xl ${compact ? "px-4 py-3.5" : "px-6 py-6"}`} data-testid="seal">
      {/* envelope flap */}
      <svg className="pointer-events-none absolute inset-x-0 top-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden>
        <path d="M0 0 L50 46 L100 0" fill="none" stroke="var(--line)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="relative flex items-center gap-4">
        <WaxSeal size={compact ? 50 : 72} fresh={fresh} />
        <div className="min-w-0">
          <p className={`display font-semibold ${compact ? "text-lg" : "text-2xl"}`}>{who} sealed it at {time}</p>
          <p className="hash muted mt-1 opacity-80" title="SHA-256 commitment — compare it after the reveal" data-testid="seal-hash">{hash}</p>
        </div>
      </div>
    </motion.div>
  );
}
