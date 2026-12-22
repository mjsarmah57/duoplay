"use client";
import { useState } from "react";
import Link from "next/link";
import { Loader2, History as HistoryIcon } from "lucide-react";
import { Panel, Button } from "@/components/ui";
import { Avatar } from "@/components/Avatar";
import { useFetch } from "@/lib/client/useFetch";
import { apiFetch } from "@/lib/client/api";
import { gameName, GAME_BY_ID } from "@/lib/game/catalog";

type Game = { sessionId: string; gameType: string; roomCode: string; at: string; result: string; score: string; points: number; reason: string; compatibility: number | null; opponent: { nickname: string; avatar: string } };
type Data = { games: Game[]; perGame: { gameType: string; games: number; wins: number; losses: number; draws: number; points: number; bestCompat: number | null }[]; nextCursor: string | null };

export function History() {
  const { data, error, setData } = useFetch<Data>("/api/me/history");
  const [more, setMore] = useState(false);
  const loadMore = async () => {
    if (!data?.nextCursor) return; setMore(true);
    const next = await apiFetch<Data>(`/api/me/history?before=${encodeURIComponent(data.nextCursor)}`);
    setData({ ...data, games: [...data.games, ...next.games], nextCursor: next.nextCursor }); setMore(false);
  };
  if (error) return <p className="mt-10 text-center" style={{ color: "var(--danger)" }}>{error}</p>;
  if (!data) return <Loader2 className="mx-auto mt-20 animate-spin text-[var(--link)]" size={32} aria-label="Loading" />;
  return (
    <>
      <h1 className="display-wide mt-4 text-4xl font-semibold">Game history</h1>
      {data.perGame.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {data.perGame.map((g) => {
            const I = GAME_BY_ID[g.gameType as keyof typeof GAME_BY_ID]?.icon ?? HistoryIcon;
            const coop = GAME_BY_ID[g.gameType as keyof typeof GAME_BY_ID]?.coop;
            return (
              <Panel key={g.gameType} className="p-4">
                <div className="flex items-center gap-2 text-sm font-semibold"><I size={16} className="text-[var(--link)]" />{gameName(g.gameType)}</div>
                <p className="display mt-2 text-2xl font-bold">{coop ? `${g.bestCompat ?? 0}%` : `${g.wins}–${g.losses}`}</p>
                <p className="muted text-xs">{coop ? `best sync · ${g.games} played` : `${g.games} played${g.draws ? ` · ${g.draws} draws` : ""} · ${g.points} pts`}</p>
              </Panel>
            );
          })}
        </div>
      )}
      <Panel className="mt-6">
        {data.games.length === 0 ? (
          <div className="py-10 text-center"><HistoryIcon className="mx-auto muted" size={28} /><p className="mt-3 font-semibold">No finished games yet</p>
            <p className="muted mt-1 text-sm">Every finished game lands here with its fairness proof.</p>
            <Link href="/dashboard" className="mt-4 inline-block font-semibold text-[var(--link)]">Start a game</Link></div>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {data.games.map((g) => (
              <li key={g.sessionId}>
                <Link href={`/room/${g.roomCode}`} className="focus-ring flex items-center gap-3 rounded-xl py-3">
                  <Avatar avatar={g.opponent.avatar} size={38} />
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{gameName(g.gameType)} vs {g.opponent.nickname}</span>
                    <span className="muted text-sm">{new Date(g.at).toLocaleString()}{g.reason === "forfeit" ? " · forfeit" : ""}</span></span>
                  {g.compatibility != null && !["quiz"].includes(g.gameType) && GAME_BY_ID[g.gameType as keyof typeof GAME_BY_ID]?.coop
                    ? <span className="display text-xl font-bold text-[var(--p1)]">{g.compatibility}%</span>
                    : <><span className="display text-xl font-bold">{g.score}</span>
                      <span className="w-12 text-right text-sm font-bold" style={{ color: g.result === "win" ? "var(--felt)" : g.result === "loss" ? "var(--p1)" : "var(--muted)" }}>
                        {g.result === "win" ? "Won" : g.result === "loss" ? "Lost" : "Draw"}</span></>}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {data.nextCursor && <Button variant="secondary" className="mt-4 w-full" onClick={loadMore} loading={more}>Load older games</Button>}
      </Panel>
    </>
  );
}
