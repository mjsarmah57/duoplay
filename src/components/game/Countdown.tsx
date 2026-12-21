"use client";
import { useEffect, useState } from "react";
import { Timer } from "lucide-react";

export function useRemaining(deadline: string | null, now: () => number) {
  const [left, setLeft] = useState(() => (deadline ? new Date(deadline).getTime() - now() : 0));
  useEffect(() => {
    if (!deadline) return;
    const tick = () => setLeft(new Date(deadline).getTime() - now());
    tick(); const i = setInterval(tick, 250);
    return () => clearInterval(i);
  }, [deadline, now]);
  return Math.max(0, left);
}

export function Countdown({ deadline, total, now, label }: { deadline: string | null; total: number; now: () => number; label: string }) {
  const left = useRemaining(deadline, now);
  const secs = Math.ceil(left / 1000);
  const pct = deadline ? Math.min(100, (left / (total * 1000)) * 100) : 0;
  const urgent = secs <= 10;
  return (
    <div className="min-w-[7rem]" aria-label={`${label}: ${secs} seconds left`} role="timer">
      <div className="flex items-center justify-end gap-1.5 text-sm font-semibold" style={{ color: urgent ? "var(--p2)" : "var(--muted)" }}>
        <Timer size={15} /><span className="display text-xl tabular-nums" style={{ color: urgent ? "var(--p2)" : "var(--text)" }}>
          {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }}>
        <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${pct}%`, background: urgent ? "var(--p2)" : "var(--brand)" }} />
      </div>
    </div>
  );
}
