import type { AVATARS } from "@/lib/game/schemas";
type A = (typeof AVATARS)[number];
const SHAPES: Record<A, { from: string; to: string; d: string }> = {
  nova:  { from: "#2e56d6", to: "#1fa5b8", d: "M20 6l3.5 9.5L33 19l-9.5 3.5L20 32l-3.5-9.5L7 19l9.5-3.5z" },
  blaze: { from: "#d6382f", to: "#ee7a24", d: "M20 6c6 7 9 11 9 16a9 9 0 01-18 0c0-3 2-6 4-8 0 4 2 6 4 6-2-5 0-10 1-14z" },
  orbit: { from: "#1fa5b8", to: "#2e56d6", d: "M20 13a7 7 0 110 14 7 7 0 010-14zM6 20c0-3 6-6 14-6s14 3 14 6-6 6-14 6S6 23 6 20z" },
  pixel: { from: "#2f9a4f", to: "#1fa5b8", d: "M10 10h8v8h-8zM22 10h8v8h-8zM10 22h8v8h-8zM22 22h8v8h-8z" },
  lumen: { from: "#f1b12a", to: "#ee7a24", d: "M20 8a12 12 0 100 24 9 9 0 010-24z" },
  echo:  { from: "#7c4bc4", to: "#e0598b", d: "M8 20a12 12 0 0124 0h-4a8 8 0 00-16 0zm6 0a6 6 0 0112 0h-4a2 2 0 00-4 0z" },
  drift: { from: "#2e56d6", to: "#7c4bc4", d: "M6 24c5-8 9-8 14 0s9 8 14 0v6c-5 8-9 8-14 0s-9-8-14 0zM6 14c5-8 9-8 14 0s9 8 14 0" },
  spark: { from: "#e0598b", to: "#d6382f", d: "M22 6L10 22h9l-2 12 13-17h-9z" },
};
export function Avatar({ avatar, size = 44, ring }: { avatar: string; size?: number; ring?: string }) {
  const s = SHAPES[(avatar in SHAPES ? avatar : "nova") as A];
  const id = `av-${avatar}`;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="shrink-0 rounded-full"
      style={ring ? { boxShadow: `0 0 0 3px var(--surface), 0 0 0 5px ${ring}` } : undefined}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={s.from} /><stop offset="1" stopColor={s.to} /></linearGradient></defs>
      <circle cx="20" cy="20" r="20" fill={`url(#${id})`} />
      <circle cx="20" cy="20" r="18.6" fill="none" stroke="#000" strokeOpacity=".22" strokeWidth="1.6" />
      <ellipse cx="15" cy="11" rx="9" ry="5" fill="#fff" fillOpacity=".22" transform="rotate(-25 15 11)" />
      <path d={s.d} fill="#fff" fillOpacity=".92" stroke="#fff" strokeOpacity=".9" strokeWidth={avatar === "drift" ? 2 : 0} />
    </svg>
  );
}
