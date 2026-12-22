"use client";
import { useState } from "react";
import { Loader2, Trophy } from "lucide-react";
import { Panel, Segmented } from "@/components/ui";
import { Avatar } from "@/components/Avatar";
import { useFetch } from "@/lib/client/useFetch";
import { GAMES } from "@/lib/game/catalog";

type Row = { rank: number; id: string; nickname: string; avatar: string; me: boolean; games: number; wins: number; losses: number; points: number; winRate: number };

export function Leaderboard() {
  const [scope, setScope] = useState<"global" | "friends">("global");
  const [game, setGame] = useState("all");
  const { data, error } = useFetch<{ rows: Row[] }>(`/api/leaderboard?scope=${scope}&game=${game}`);
  return (
    <>
      <h1 className="display-wide mt-4 text-4xl font-semibold">Leaderboard</h1>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Segmented label="Scope" value={scope} options={[{ value: "global", label: "Everyone" }, { value: "friends", label: "Friends" }]} onChange={setScope} />
        <label htmlFor="lb-game" className="sr-only">Game</label>
        <select id="lb-game" className="input w-auto py-2" value={game} onChange={(e) => setGame(e.target.value)}>
          <option value="all">All games</option>
          {GAMES.filter((g) => !g.coop).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </div>
      <Panel className="mt-5 p-2 sm:p-3">
        {error ? <p className="p-6 text-center" style={{ color: "var(--danger)" }}>{error}</p> : !data ? <Loader2 className="mx-auto my-10 animate-spin text-[var(--link)]" aria-label="Loading" /> :
          data.rows.length === 0 ? (
            <div className="py-12 text-center"><Trophy className="mx-auto muted" size={28} /><p className="mt-3 font-semibold">Nobody here yet</p>
              <p className="muted mt-1 text-sm">{scope === "friends" ? "Add friends after a game to compare records." : "Finish a game to get on the board."}</p></div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="muted"><tr><th className="px-3 py-2 font-medium">#</th><th className="font-medium">Player</th><th className="text-right font-medium">Wins</th><th className="hidden text-right font-medium sm:table-cell">Win rate</th><th className="px-3 text-right font-medium">Points</th></tr></thead>
              <tbody>{data.rows.map((r) => (
                <tr key={r.id} className="border-t border-[var(--line)]" style={r.me ? { background: "color-mix(in srgb, var(--brand) 12%, transparent)" } : undefined}>
                  <td className="px-3 py-3 font-bold" style={{ color: r.rank <= 3 ? "var(--brand)" : undefined }}>{r.rank}</td>
                  <td><span className="flex items-center gap-2.5"><Avatar avatar={r.avatar} size={30} /><span className="font-semibold">{r.nickname}{r.me && <span className="muted font-normal"> (you)</span>}</span></span></td>
                  <td className="text-right font-bold tabular-nums">{r.wins}</td>
                  <td className="hidden text-right tabular-nums sm:table-cell">{r.winRate}% <span className="muted">of {r.games}</span></td>
                  <td className="px-3 text-right tabular-nums">{r.points}</td>
                </tr>))}</tbody>
            </table>
          )}
      </Panel>
    </>
  );
}
