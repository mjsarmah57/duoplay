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
      <stop offset="0" stopColor="#fff" /><stop offset=".12" stopColor={shade(c, 0.55)} />
      <stop offset=".3" stopColor={shade(c, 0.1)} /><stop offset=".7" stopColor={c} /><stop offset="1" stopColor={shade(c, -0.45)} />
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
  ludo: ({ id }) => {
    const u = 5.6, ox = 38, oy = 8;                       // 15×15 board in 84 units
    const X = (c: number) => ox + c * u, Y = (r: number) => oy + r * u;
    return (
      <g>
        <g filter={`url(#${id}-drop)`}><rect x={ox - 2} y={oy - 2} width={15 * u + 4} height={15 * u + 4} rx="3" fill="#8a5a2f" /></g>
        <rect x={ox} y={oy} width={15 * u} height={15 * u} fill="#fbf7ef" />
        {[[0, 0, RED], [0, 9, GREEN], [9, 9, GOLD], [9, 0, BLUE]].map(([r, c, col]) => (
          <g key={`${r}${c}`}><rect x={X(c as number)} y={Y(r as number)} width={6 * u} height={6 * u} fill={col as string} />
            <rect x={X((c as number) + 0.9)} y={Y((r as number) + 0.9)} width={4.2 * u} height={4.2 * u} rx="1.5" fill="#fbf7ef" /></g>
        ))}
        <rect x={X(1)} y={Y(7)} width={5 * u} height={u} fill={RED} /><rect x={X(9)} y={Y(7)} width={5 * u} height={u} fill={GOLD} />
        <rect x={X(7)} y={Y(1)} width={u} height={5 * u} fill={GREEN} /><rect x={X(7)} y={Y(9)} width={u} height={5 * u} fill={BLUE} />
        <path d={`M${X(6)} ${Y(6)} L${X(7.5)} ${Y(7.5)} L${X(6)} ${Y(9)}Z`} fill={RED} /><path d={`M${X(9)} ${Y(6)} L${X(9)} ${Y(9)} L${X(7.5)} ${Y(7.5)}Z`} fill={GOLD} />
        <path d={`M${X(6)} ${Y(6)} L${X(9)} ${Y(6)} L${X(7.5)} ${Y(7.5)}Z`} fill={GREEN} /><path d={`M${X(6)} ${Y(9)} L${X(9)} ${Y(9)} L${X(7.5)} ${Y(7.5)}Z`} fill={BLUE} />
        {[[2.5, 2.5, "r"], [4.5, 2.5, "r"], [6.5, 3.5, "r"], [8.5, 12.5, "y"], [12.5, 10.5, "y"], [7.5, 11.5, "y"]].map(([r, c, k], i) => (
          <Ball key={i} id={id} x={X(c as number)} y={Y(r as number)} r={u * 0.42} c={k as string} />
        ))}
        <g transform="translate(12 52) rotate(-12)" filter={`url(#${id}-drop)`}>
          <rect width="22" height="22" rx="5" fill={`url(#${id}-card)`} />
          {[[6, 6], [16, 6], [11, 11], [6, 16], [16, 16]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2" fill="#2a1d13" />)}
        </g>
      </g>
    );
  },
  snakes: ({ id }) => (
    <g>
      <g filter={`url(#${id}-drop)`}><rect x="33" y="3" width="94" height="94" rx="5" fill="#2f8f5c" /></g>
      {Array.from({ length: 25 }, (_, i) => (
        <rect key={i} x={37 + (i % 5) * 17.2} y={7 + Math.floor(i / 5) * 17.2} width="17.2" height="17.2" fill={(i + Math.floor(i / 5)) % 2 ? "#e9cf9e" : "#f6e7c8"} />
      ))}
      <g transform="translate(52 84) rotate(-58)">
        {[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x={6 + k * 9} y="-5" width="2" height="10" fill="#a8743f" />)}
        <rect x="0" y="-6" width="62" height="2" rx="1" fill="#8a5a2f" /><rect x="0" y="4" width="62" height="2" rx="1" fill="#8a5a2f" />
      </g>
      <path d="M108 18 C 84 34, 120 52, 96 66 S 84 86, 74 88" stroke="#1d6540" strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M108 18 C 84 34, 120 52, 96 66 S 84 86, 74 88" stroke="#3fb46d" strokeWidth="5.5" fill="none" strokeLinecap="round" />
      <ellipse cx="108" cy="17" rx="6" ry="4.6" fill="#3fb46d" stroke="#1d6540" strokeWidth="1" />
      <circle cx="105.5" cy="16" r="1.3" fill="#fff" /><circle cx="110.5" cy="16" r="1.3" fill="#fff" />
      <Ball id={id} x={46} y={66} r={5.5} c="r" /><Ball id={id} x={98} y={42} r={5.5} c="y" />
    </g>
  ),
  dots: ({ id }) => {
    const g = 20, ox = 40, oy = 10, P = (c: number, r: number) => [ox + c * g, oy + r * g];
    const red = [[0, 0, 1, 0], [0, 0, 0, 1], [1, 0, 1, 1], [0, 1, 1, 1], [2, 2, 3, 2], [3, 1, 3, 2]];
    const gold = [[1, 0, 2, 0], [2, 1, 2, 2], [0, 2, 0, 3], [1, 3, 2, 3], [3, 3, 4, 3]];
    return (
      <g>
        <g filter={`url(#${id}-drop)`}><rect x="30" y="2" width="100" height="96" fill="#fdfcf7" transform="rotate(-1.5 80 50)" /></g>
        <rect x={ox + 1} y={oy + 1} width={g - 2} height={g - 2} fill={RED} fillOpacity=".16" />
        <text x={ox + g / 2} y={oy + g / 2 + 5} textAnchor="middle" fontSize="13" fontFamily="var(--font-chalk)" fontWeight="700" fill="#c8302a">A</text>
        {red.map(([a, b, c, d], i) => { const [x1, y1] = P(a, b), [x2, y2] = P(c, d); return <line key={`r${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#c8302a" strokeWidth="2.6" strokeLinecap="round" />; })}
        {gold.map(([a, b, c, d], i) => { const [x1, y1] = P(a, b), [x2, y2] = P(c, d); return <line key={`y${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#b7790b" strokeWidth="2.6" strokeLinecap="round" />; })}
        {Array.from({ length: 25 }, (_, i) => { const [x, y] = P(i % 5, Math.floor(i / 5)); return <circle key={i} cx={x} cy={y} r="2.4" fill="#2a1d13" />; })}
      </g>
    );
  },
  reversi: ({ id }) => {
    const layout = ["..RY..", ".YRRY.", "RRRYY.", ".YYR..", "..R..."];
    return (
      <g>
        <g filter={`url(#${id}-drop)`}><rect x="26" y="4" width="108" height="92" rx="6" fill="#3a2719" /></g>
        <rect x="31" y="9" width="98" height="82" rx="3" fill="#25804f" />
        {layout.map((row, r) => row.split("").map((v, c) => (
          <g key={`${r}${c}`}>
            <rect x={31 + c * 16.33} y={9 + r * 16.4} width="16.33" height="16.4" fill="none" stroke="#000" strokeOpacity=".25" strokeWidth=".6" />
            {v !== "." && <Ball id={id} x={39.2 + c * 16.33} y={17.2 + r * 16.4} r={6.4} c={v === "R" ? "r" : "y"} />}
          </g>
        )))}
      </g>
    );
  },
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
