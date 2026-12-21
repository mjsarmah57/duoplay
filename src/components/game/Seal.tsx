"use client";
import { motion } from "framer-motion";
import { Lock } from "lucide-react";

/** The signature element: a sealed commitment. */
export function Seal({ hash, lockedAt, who, compact, fresh }: { hash: string; lockedAt: string; who: string; compact?: boolean; fresh?: boolean }) {
  return (
    <motion.div initial={fresh ? { scale: 0.9, opacity: 0, rotate: -2 } : false} animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 18 }}
      className={`seal rounded-3xl ${compact ? "p-4" : "p-6"}`} data-testid="seal">
      <div className="flex items-center gap-4">
        <motion.div initial={fresh ? { y: -12 } : false} animate={{ y: 0 }} transition={{ delay: 0.15, type: "spring", stiffness: 400 }}
          className={`grid shrink-0 place-items-center rounded-2xl bg-[var(--brand)] text-white ${compact ? "h-11 w-11" : "h-16 w-16"}`}>
          <Lock size={compact ? 20 : 30} />
        </motion.div>
        <div className="min-w-0">
          <p className={`display font-bold ${compact ? "text-lg" : "text-2xl"}`}>{who} sealed at {new Date(lockedAt).toLocaleTimeString()}</p>
          <p className="hash muted mt-1" title="SHA-256 commitment" data-testid="seal-hash">{hash}</p>
        </div>
      </div>
    </motion.div>
  );
}
