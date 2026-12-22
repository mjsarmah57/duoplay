"use client";
import { useEffect, useState } from "react";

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
    <div className="flex items-center gap-2.5" aria-label={`${label}: ${secs} seconds left`} role="timer">
      <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-white/45 sm:inline">{label}</span>
      <div className="relative overflow-hidden rounded-lg px-2.5 py-1" style={{ background: "#0f0b08", boxShadow: "inset 0 2px 4px rgba(0,0,0,.8), 0 1px 0 rgba(255,255,255,.08)" }}>
        <span className="display-wide relative text-xl font-bold tabular-nums" style={{ color: urgent ? "#ff6b5e" : "#ffd27a", textShadow: `0 0 10px ${urgent ? "#ff4b3e" : "#ffb84a"}99` }}>
          {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>
        <span className="absolute inset-x-0 bottom-0 h-[3px] transition-[width] duration-300" style={{ width: `${pct}%`, background: urgent ? "#ff6b5e" : "#ffb84a" }} />
      </div>
    </div>
  );
}
