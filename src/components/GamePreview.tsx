"use client";
/**
 * Miniature still lifes of each game, drawn with the same pieces and materials
 * as the real boards. Pure SVG, so they stay crisp from a 48px thumbnail to a card.
 */
import { useId } from "react";
import type { GameType } from "@/lib/game/schemas";
import { shade } from "./game/material-styles";

const RED = "#d6382f", GOLD = "#f1b12a", BLUE = "#2e56d6", GREEN = "#2f8f5c";
const PEGS = ["#d6382f", "#ee7a24", "#f2c230", "#2f9a4f", "#1fa5b8", "#2e56d6", "#7c4bc4", "#e0598b"];

type P = { id: string };

/** Shared gradients: glossy spheres per colour, wood, chalk slate, card stock. */
function Defs({ id }: P) {
  const sphere = (name: string, c: string) => (
    <radialGradient key={name} id={`${id}-${name}`} cx=".36" cy=".3" r=".75">
      <stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset=".16" stopColor="#fff" stopOpacity=".15" />
      <stop offset=".24" stopColor={shade(c, 0.1)} /><stop offset=".7" stopColor={c} /><stop offset="1" stopColor={shade(c, -0.45)} />
    </radialGradient>
  );
  return (
    <defs>
      {[["r", RED], ["y", GOLD], ["b", BLUE], ["g", GREEN], ...PEGS.map((c, i) => [`p${i}`, c])].map(([n, c]) => sphere(n, c))}
      <linearGradient id={`${id}-wood`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#dcb176" /><stop offset="1" stopColor="#c38c4f" /></linearGradient>
      <linearGradient id={`${id}-blue`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4a6ee6" /><stop offset="1" stopColor="#2448bf" /></linearGradient>
      <linearGradient id={`${id}-dark`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#36302a" /><stop offset="1" stopColor="#221d19" /></linearGradient>
      <linearGradient id={`${id}-card`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fffdf8" /><stop offset="1" stopColor="#efe7d8" /></linearGradient>
      <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f7e6c4" /><stop offset="1" stopColor="#e8cc98" /></linearGradient>
      <pattern id={`${id}-lattice`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" fill="#2d52c8" /><path d="M0 0H6M0 0V6" stroke="#fff" strokeOpacity=".2" strokeWidth="1.4" />
      </pattern>
      <filter id={`${id}-drop`} x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="2.5" stdDeviation="2" floodOpacity=".4" /></filter>
    </defs>
  );
}

const Ball = ({ id, x, y, r, c }: P & { x: number; y: number; r: number; c: string }) => <circle cx={x} cy={y} r={r} fill={`url(#${id}-${c})`} />;
const Hole = ({ x, y, r }: { x: number; y: number; r: number }) => <circle cx={x} cy={y} r={r} fill="#000" fillOpacity=".38" />;

const SCENES: Record<GameType, (p: P) => React.ReactNode> = {
  codebreaker: ({ id }) => {
    const rows = [[0, 2, 5, 7], [2, 0, 4, 5], [5, 2, 7, 0]];
    const keys = [[1, 2], [2, 1], [4, 0]];
    return (
      <g filter={`url(#${id}-drop)`}>
        <rect x="28" y="8" width="104" height="86" rx="10" fill={`url(#${id}-dark)`} />
        <rect x="34" y="13" width="92" height="12" rx="4" fill="#4a423b" />
        <path d="M76 17h8v5h-8z M78 17v-2a2 2 0 0 1 4 0v2" stroke="#ffffff70" fill="none" strokeWidth="1.2" />
        {rows.map((row, r) => (
          <g key={r}>
            {row.map((c, i) => <Ball key={i} id={id} x={47 + i * 17} y={39 + r * 19} r={7} c={`p${c}`} />)}
            {[0, 1, 2, 3].map((k) => {
              const [e, p] = keys[r]; const kind = k < e ? "r" : k < e + p ? "w" : "n";
              return <circle key={k} cx={112 + (k % 2) * 7} cy={35 + r * 19 + Math.floor(k / 2) * 7} r="2.6"
                fill={kind === "r" ? RED : kind === "w" ? "#f3efe6" : "#000"} fillOpacity={kind === "n" ? 0.4 : 1} />;
            })}
          </g>
        ))}
      </g>
    );
  },
  number: ({ id }) => (
    <g>
      <text x="80" y="44" textAnchor="middle" fontFamily="var(--font-display)" fontSize="34" fontWeight="600" fill="currentColor">42?</text>
      <g filter={`url(#${id}-drop)`}>
        <rect x="14" y="58" width="132" height="26" rx="3" fill={`url(#${id}-wood)`} />
        {Array.from({ length: 21 }, (_, i) => <path key={i} d={`M${18 + i * 6.2} 58v${i % 5 ? 5 : 9}`} stroke="#5a3d1a" strokeOpacity=".7" strokeWidth=".8" />)}
        <rect x="14" y="58" width="38" height="26" fill="#3c230a" fillOpacity=".25" />
        <rect x="104" y="58" width="42" height="26" fill="#3c230a" fillOpacity=".25" />
        {[52, 104].map((x) => <g key={x}><path d={`M${x} 52v12`} stroke="#6b5a48" strokeWidth="1.2" /><Ball id={id} x={x} y={52} r={4} c="r" /></g>)}
      </g>
    </g>
  ),
  color: ({ id }) => (
    <g>
      {[["#e0598b", -14, 34], ["#7c4bc4", 0, 64], ["#1fa5b8", 14, 94]].map(([c, rot, x]) => (
        <g key={c as string} transform={`rotate(${rot} ${x} 90)`} filter={`url(#${id}-drop)`}>
          <rect x={(x as number) - 19} y="14" width="38" height="72" rx="2" fill="#fbf8f1" />
          <rect x={(x as number) - 15} y="18" width="30" height="46" rx="1" fill={c as string} />
          <rect x={(x as number) - 13} y="70" width="20" height="3" rx="1.5" fill="#2a1d13" fillOpacity=".5" />
          <rect x={(x as number) - 13} y="76" width="12" height="2.5" rx="1.2" fill="#2a1d13" fillOpacity=".3" />
        </g>
      ))}
    </g>
  ),
  word: ({ id }) => {
    const rows: [string, string[]][] = [["PLANE", ["n", "p", "y", "n", "y"]], ["APPLE", ["g", "g", "g", "g", "g"]]];
    const fill = { g: "#3f9e69", y: GOLD, n: "#cdb38c", p: "#cdb38c" } as Record<string, string>;
    return (
      <g filter={`url(#${id}-drop)`}>
        {rows.map(([w, st], r) => w.split("").map((ch, i) => (
          <g key={`${r}${i}`}>
            <rect x={22 + i * 24} y={18 + r * 34} width="21" height="27" rx="3" fill={fill[st[i]]} />
            <text x={32.5 + i * 24} y={37 + r * 34} textAnchor="middle" fontFamily="var(--font-display)" fontSize="15" fontWeight="600"
              fill={st[i] === "g" ? "#fff" : "#3a2815"} fillOpacity={st[i] === "n" ? 0.6 : 1}>{ch}</text>
          </g>
        )))}
      </g>
    );
  },
  hangman: ({ id }) => (
    <g>
      <rect x="10" y="6" width="140" height="88" rx="7" fill="#8a5a2f" filter={`url(#${id}-drop)`} />
      <rect x="16" y="12" width="128" height="76" rx="4" fill="#24342c" />
      <g stroke="#f2efe6" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity=".9">
        <path d="M30 70h34M42 70V22h28v7M42 31l8-9" />
        <circle cx="70" cy="35" r="6" /><path d="M70 41v14M70 45l-6 6M70 45l6 6" />
        {[90, 104, 118, 132].map((x) => <path key={x} d={`M${x - 5} 66h10`} />)}
      </g>
      <text x="104" y="62" textAnchor="middle" fontFamily="var(--font-chalk)" fontSize="15" fill="#f2efe6">A</text>
      <text x="132" y="62" textAnchor="middle" fontFamily="var(--font-chalk)" fontSize="15" fill="#f2efe6">E</text>
    </g>
  ),
  connect4: ({ id }) => {
    const cells: Record<string, string> = { "5-3": "r", "5-2": "y", "5-4": "r", "4-3": "y", "4-2": "r", "3-3": "y", "5-1": "y", "4-4": "y", "5-5": "r" };
    return (
      <g filter={`url(#${id}-drop)`}>
        <rect x="27" y="6" width="106" height="88" rx="7" fill={`url(#${id}-blue)`} />
        {Array.from({ length: 42 }, (_, i) => {
          const r = Math.floor(i / 7), c = i % 7, x = 37 + c * 14.4, y = 16 + r * 13.6, v = cells[`${r}-${c}`];
          return v ? <Ball key={i} id={id} x={x} y={y} r={5.6} c={v} /> : <Hole key={i} x={x} y={y} r={5.6} />;
        })}
      </g>
    );
  },
  tictactoe: ({ id }) => (
    <g>
      <rect x="35" y="5" width="90" height="90" rx="8" fill={`url(#${id}-wood)`} filter={`url(#${id}-drop)`} />
      <path d="M65 12v76M95 12v76M42 35h76M42 65h76" stroke="#6b4720" strokeOpacity=".55" strokeWidth="1.6" />
      <g strokeLinecap="round" strokeWidth="7">
        <path d="M71 41l18 18M89 41l-18 18" stroke={RED} />
        <path d="M101 11l18 18M119 11l-18 18" stroke={RED} />
      </g>
      <circle cx="50" cy="20" r="8.5" fill="none" stroke={GOLD} strokeWidth="6" />
      <circle cx="110" cy="80" r="8.5" fill="none" stroke={GOLD} strokeWidth="6" />
    </g>
  ),
  memory: ({ id }) => (
    <g filter={`url(#${id}-drop)`}>
      {[0, 1, 2, 3].map((i) => {
        const x = 18 + i * 32, face = i === 1 || i === 2;
        return (
          <g key={i} transform={`rotate(${[-6, -2, 3, 7][i]} ${x + 13} 50)`}>
            <rect x={x} y="22" width="27" height="38" rx="3" fill="#fbf7ef" />
            <rect x={x + 2.5} y="24.5" width="22" height="33" rx="2" fill={face ? `url(#${id}-card)` : `url(#${id}-lattice)`} />
            {face && <text x={x + 13.5} y="47" textAnchor="middle" fontSize="15">🍕</text>}
          </g>
        );
      })}
    </g>
  ),
  rps: ({ id }) => (
    <g filter={`url(#${id}-drop)`}>
      {["✊", "✋", "✌️"].map((e, i) => (
        <g key={e} transform={`rotate(${[-8, 0, 8][i]} ${44 + i * 36} 90)`}>
          <rect x={26 + i * 36} y={18 - (i === 1 ? 6 : 0)} width="36" height="48" rx="5" fill={`url(#${id}-card)`} />
          <text x={44 + i * 36} y={49 - (i === 1 ? 6 : 0)} textAnchor="middle" fontSize="20">{e}</text>
        </g>
      ))}
    </g>
  ),
  quiz: ({ id }) => (
    <g filter={`url(#${id}-drop)`}>
      <rect x="14" y="8" width="132" height="22" rx="5" fill={`url(#${id}-dark)`} />
      <rect x="24" y="16" width="70" height="5" rx="2.5" fill="#fff" fillOpacity=".7" />
      {[0, 1, 2, 3].map((i) => {
        const x = 14 + (i % 2) * 68, y = 38 + Math.floor(i / 2) * 28, on = i === 1;
        return (
          <g key={i}>
            <rect x={x} y={y} width="64" height="22" rx="5" fill={on ? BLUE : "#221c17"} stroke={on ? "#ffd27a" : "#ffd27a44"} strokeWidth={on ? 1.6 : 0.8} />
            <rect x={x + 6} y={y + 5} width="12" height="12" rx="2" fill="#e6b450" transform={`rotate(45 ${x + 12} ${y + 11})`} />
            <text x={x + 12} y={y + 14.5} textAnchor="middle" fontSize="8" fontWeight="700" fill="#3a2706">{"ABCD"[i]}</text>
            <rect x={x + 24} y={y + 9} width="30" height="4" rx="2" fill="#fff" fillOpacity=".6" />
          </g>
        );
      })}
    </g>
  ),
  sync_number: ({ id }) => (
    <g filter={`url(#${id}-drop)`}>
      {[["37", RED, 14], ["41", GOLD, 86]].map(([n, c, x]) => (
        <g key={n as string}>
          <rect x={x as number} y="22" width="60" height="44" rx="7" fill="#120d0a" stroke="#ffd27a33" />
          <text x={(x as number) + 30} y="55" textAnchor="middle" fontFamily="var(--font-display)" fontSize="28" fontWeight="700" fill={c as string}>{n}</text>
        </g>
      ))}
      <text x="80" y="88" textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor" opacity=".7">96% in sync</text>
    </g>
  ),
  sync_color: () => (
    <g>
      <circle cx="64" cy="46" r="29" fill="#1fa5b8" />
      <circle cx="96" cy="46" r="29" fill="#2e6fd6" fillOpacity=".82" />
      <text x="80" y="94" textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor" opacity=".7">91% match</text>
    </g>
  ),
  wyr: ({ id }) => (
    <g filter={`url(#${id}-drop)`}>
      <rect x="10" y="18" width="64" height="64" rx="8" fill={BLUE} />
      <rect x="86" y="18" width="64" height="64" rx="8" fill="#221c17" stroke="#ffd27a55" />
      <text x="42" y="57" textAnchor="middle" fontSize="24">🏔️</text>
      <text x="118" y="57" textAnchor="middle" fontSize="24">🏖️</text>
      <circle cx="80" cy="50" r="12" fill={GOLD} />
      <text x="80" y="54" textAnchor="middle" fontSize="9" fontWeight="800" fill="#3a2706">OR</text>
    </g>
  ),
  couple: ({ id }) => (
    <g>
      <g filter={`url(#${id}-drop)`}>
        <rect x="22" y="14" width="56" height="70" rx="6" fill={`url(#${id}-card)`} transform="rotate(-8 50 49)" />
        <rect x="82" y="14" width="56" height="70" rx="6" fill={`url(#${id}-card)`} transform="rotate(8 110 49)" />
      </g>
      <path d="M80 40c-6-10-22-7-20 5 2 9 20 20 20 20s18-11 20-20c2-12-14-15-20-5z" fill={RED} />
      <text x="80" y="94" textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor" opacity=".7">88% compatible</text>
    </g>
  ),
};

/** A miniature of the game; it scales to whatever box it is given. */
export function GamePreview({ game, className = "" }: { game: GameType; className?: string }) {
  const id = useId().replace(/:/g, "");
  const Scene = SCENES[game];
  if (!Scene) return null;
  return (
    <svg viewBox="0 0 160 100" className={className} role="img" aria-hidden data-testid={`preview-${game}`}>
      <Defs id={id} />
      <Scene id={id} />
    </svg>
  );
}
