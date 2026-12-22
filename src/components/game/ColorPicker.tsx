"use client";
import { useMemo } from "react";

export function hslToHex(h: number, s: number, l: number) {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return "#" + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export const hexToRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const rgbToHex = (rgb: number[]) => "#" + rgb.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");

export function ColorPicker({ value, onChange, disabled }: { value: string; onChange: (hex: string) => void; disabled?: boolean }) {
  const palette = useMemo(() => {
    const out: string[] = [];
    for (const l of [72, 55, 38]) for (let h = 0; h < 360; h += 45) out.push(hslToHex(h + (l === 55 ? 20 : 0), l === 55 ? 85 : 70, l));
    return out;
  }, []);
  const rgb = /^#[0-9a-f]{6}$/i.test(value) ? hexToRgb(value) : [128, 128, 128];
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <label className="relative block h-24 w-20 shrink-0 cursor-pointer overflow-hidden rounded-[4px] p-1.5 pb-6" style={{ background: "#fbf8f1", boxShadow: "0 1px 0 rgba(0,0,0,.15), 0 8px 14px -8px rgba(0,0,0,.6)" }}>
          <span className="block h-full w-full rounded-[2px]" style={{ background: value }} />
          <span className="sr-only">Open colour picker</span>
          <input type="color" disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </label>
        <div className="flex-1">
          <label htmlFor="hex" className="muted text-sm font-medium">HEX</label>
          <input id="hex" className="input mt-1 font-mono uppercase" disabled={disabled} maxLength={7} value={value}
            onChange={(e) => { const v = e.target.value.startsWith("#") ? e.target.value : "#" + e.target.value; onChange(v.toLowerCase()); }} />
        </div>
      </div>
      <div className="grid grid-cols-8 gap-1.5 sm:gap-2" role="listbox" aria-label="Palette">
        {palette.map((c) => (
          <button key={c} type="button" role="option" aria-selected={c === value} aria-label={c} disabled={disabled} onClick={() => onChange(c)}
            className="focus-ring aspect-[4/5] rounded-[3px] transition hover:-translate-y-1"
            style={{ background: `linear-gradient(${c},${c}) top / 100% 76% no-repeat, #fbf8f1`, padding: 0,
              boxShadow: c === value ? "0 0 0 3px var(--brand), 0 6px 10px -4px rgba(0,0,0,.5)" : "0 1px 0 rgba(0,0,0,.15), 0 4px 8px -5px rgba(0,0,0,.5)",
              transform: c === value ? "translateY(-4px)" : undefined }} />
        ))}
      </div>
      <div className="space-y-2">
        {(["R", "G", "B"] as const).map((ch, i) => (
          <label key={ch} className="flex items-center gap-3 text-sm">
            <span className="w-4 font-mono font-bold">{ch}</span>
            <input type="range" min={0} max={255} disabled={disabled} value={rgb[i]} aria-label={`${ch} channel`}
              onChange={(e) => { const n = [...rgb]; n[i] = Number(e.target.value); onChange(rgbToHex(n)); }}
              className="flex-1 accent-[var(--brand)]" />
            <span className="w-9 text-right font-mono tabular-nums muted">{rgb[i]}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
