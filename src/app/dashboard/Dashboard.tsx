"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, LogIn, Zap, X, Trophy, Heart, CalendarDays, Users } from "lucide-react";
import { GAME_BY_ID, gameName } from "@/lib/game/catalog";
import type { RoomConfig } from "@/components/CreateRoom";
import { Button, Panel } from "@/components/ui";
import { Avatar } from "@/components/Avatar";
import { CreateRoom } from "@/components/CreateRoom";
import { JoinForm } from "@/components/JoinForm";
import { apiFetch, ApiError } from "@/lib/client/api";
import { useToast } from "@/components/Providers";

type Data = {
  pendingFriends: number;
  daily: { date: string; game: string; title: string; settings: Record<string, unknown> };
  profile: { nickname: string; avatar: string };
  stats: { games_played: number; wins: number; losses: number; draws: number; rounds_won: number; total_points: number };
  recentGames: { sessionId: string; gameType: string; result: "win" | "loss" | "draw"; score: string; reason: string; at: string; roomCode: string; opponent: { nickname: string; avatar: string } }[];
  activeRooms: { code: string; gameType: string; status: string; players: number }[];
  recentPlayers: { id: string; nickname: string; avatar: string; games: number }[];
};

const GameIcon = ({ g }: { g: string }) => { const I = GAME_BY_ID[g as keyof typeof GAME_BY_ID]?.icon ?? Trophy; return <I size={18} />; };

export function Dashboard({ data, openCreate }: { data: Data; openCreate: boolean }) {
  const router = useRouter(); const toast = useToast();
  const [modal, setModal] = useState<"create" | "join" | null>(openCreate ? "create" : null);
  const [preset, setPreset] = useState<Partial<RoomConfig> | undefined>(undefined);
  const [daily, setDaily] = useState(false);
  const startDaily = async () => {
    setDaily(true);
    try { const r = await apiFetch<{ code: string }>("/api/daily", { method: "POST" }); router.push(`/room/${r.code}`); }
    catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't start", "error"); setDaily(false); }
  };
  const [quick, setQuick] = useState(false);
  const s = data.stats;
  const winRate = s.games_played ? Math.round((s.wins / s.games_played) * 100) : 0;

  const quickPlay = async () => {
    setQuick(true);
    try {
      const r = await apiFetch<{ code: string }>("/api/rooms", { body: { gameType: "number", bestOf: 3, settings: {} } });
      router.push(`/room/${r.code}`);
    } catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't start", "error"); setQuick(false); }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 pb-28 sm:px-6">
      <h1 className="display-wide mt-4 text-4xl font-extrabold sm:text-5xl">Hey {data.profile.nickname}</h1>
      <p className="muted mt-2 text-lg">{s.games_played ? `${s.games_played} games played. Fancy another?` : "Your first game is one link away."}</p>

      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        <button onClick={() => { setPreset(undefined); setModal("create"); }} className="focus-ring flex items-center gap-4 rounded-3xl bg-[var(--brand)] p-6 text-left text-white transition hover:brightness-110">
          <Plus size={28} /><span><span className="block text-lg font-bold">Create private room</span><span className="text-sm opacity-85">Choose a game, invite someone</span></span>
        </button>
        <button onClick={() => setModal("join")} className="focus-ring surface flex items-center gap-4 rounded-3xl p-6 text-left transition hover:border-[var(--brand)]">
          <LogIn size={28} className="text-[var(--brand)]" /><span><span className="block text-lg font-bold">Join room</span><span className="muted text-sm">Enter a 6-letter code</span></span>
        </button>
        <button onClick={quickPlay} disabled={quick} className="focus-ring surface flex items-center gap-4 rounded-3xl p-6 text-left transition hover:border-[var(--brand)] disabled:opacity-60">
          <Zap size={28} className="text-[var(--brand)]" /><span><span className="block text-lg font-bold">Quick play</span><span className="muted text-sm">Instant room: Guess the Number, best of 3</span></span>
        </button>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <button onClick={startDaily} disabled={daily} className="focus-ring seal flex items-center gap-4 rounded-3xl p-5 text-left transition hover:-translate-y-0.5 disabled:opacity-60" data-testid="daily">
          <CalendarDays size={26} className="shrink-0 text-[var(--brand)]" />
          <span className="min-w-0"><span className="muted block text-sm">Today's challenge · {gameName(data.daily.game)}</span><span className="block truncate text-lg font-bold">{data.daily.title}</span></span>
        </button>
        <button onClick={() => { setPreset({ gameType: "couple", bestOf: 1, settings: { pack: "mix" } }); setModal("create"); }}
          className="focus-ring surface flex items-center gap-4 rounded-3xl p-5 text-left transition hover:border-[var(--p2)]">
          <Heart size={26} className="shrink-0 text-[var(--p2)]" />
          <span><span className="block text-lg font-bold">Couple Mode</span><span className="muted text-sm">Know-me quizzes, this-or-that, your own questions</span></span>
        </button>
      </div>
      {data.pendingFriends > 0 && (
        <Link href="/friends" className="focus-ring mt-3 flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold" style={{ background: "var(--surface-2)" }}>
          <Users size={18} className="text-[var(--brand)]" />{data.pendingFriends} friend {data.pendingFriends === 1 ? "request" : "requests"} waiting
        </Link>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Panel>
            <h2 className="text-lg font-bold">Your record</h2>
            <dl className="mt-5 grid grid-cols-3 gap-4 sm:grid-cols-5">
              {[["Wins", s.wins], ["Losses", s.losses], ["Draws", s.draws], ["Win rate", `${winRate}%`], ["Points", s.total_points]].map(([k, v]) => (
                <div key={k as string}><dt className="muted text-sm">{k}</dt><dd className="display mt-1 text-3xl font-bold">{v}</dd></div>
              ))}
            </dl>
          </Panel>
          <Panel>
            <h2 className="text-lg font-bold">Recent games</h2>
            {data.recentGames.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center">
                <Trophy size={28} className="mx-auto muted" />
                <p className="mt-3 font-semibold">No games yet</p>
                <p className="muted mt-1 text-sm">Create a room and send the link. Finished games show up here with their fairness proof.</p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-[var(--line)]">
                {data.recentGames.map((g) => (
                  <li key={g.sessionId}>
                    <Link href={`/room/${g.roomCode}`} className="focus-ring flex items-center gap-3 rounded-xl py-3">
                      <Avatar avatar={g.opponent.avatar} size={36} />
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">vs {g.opponent.nickname}</span>
                        <span className="muted flex items-center gap-1.5 text-sm"><GameIcon g={g.gameType} />{new Date(g.at).toLocaleDateString()}{g.reason === "forfeit" && " · forfeit"}</span></span>
                      <span className="display text-xl font-bold">{g.score}</span>
                      <span className="w-12 text-right text-sm font-bold" style={{ color: g.result === "win" ? "var(--p1)" : g.result === "loss" ? "var(--p2)" : "var(--muted)" }}>
                        {g.result === "win" ? "Won" : g.result === "loss" ? "Lost" : "Draw"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel>
            <h2 className="text-lg font-bold">Open rooms</h2>
            {data.activeRooms.length === 0 ? <p className="muted mt-3 text-sm">Rooms you're in will appear here for 24 hours.</p> : (
              <ul className="mt-3 space-y-2">{data.activeRooms.map((r) => (
                <li key={r.code}><Link href={`/room/${r.code}`} className="focus-ring flex items-center justify-between rounded-xl px-3 py-2.5 hover:bg-[var(--surface-2)]">
                  <span className="flex items-center gap-2 font-mono font-semibold tracking-widest"><GameIcon g={r.gameType} />{r.code}</span>
                  <span className="muted text-sm">{r.status === "playing" ? "In game" : `${r.players}/2 players`}</span></Link></li>))}
              </ul>
            )}
          </Panel>
          <Panel>
            <h2 className="text-lg font-bold">Recently played with</h2>
            {data.recentPlayers.length === 0 ? <p className="muted mt-3 text-sm">People you play with show up here. Add them as friends from <Link href="/friends" className="font-semibold text-[var(--brand)]">Friends</Link>.</p> : (
              <ul className="mt-3 space-y-3">{data.recentPlayers.map((p) => (
                <li key={p.id} className="flex items-center gap-3"><Avatar avatar={p.avatar} size={34} /><span className="flex-1 font-semibold">{p.nickname}</span>
                  <span className="muted text-sm">{p.games} {p.games === 1 ? "game" : "games"}</span></li>))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <AnimatePresence>
        {modal && (
          <motion.div className="fixed inset-0 z-40 grid place-items-end bg-black/60 p-0 backdrop-blur-sm sm:place-items-center sm:p-4"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setModal(null)}>
            <motion.div role="dialog" aria-modal aria-label={modal === "create" ? "Create a room" : "Join a room"}
              initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={(e) => e.stopPropagation()}
              className="surface max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-3xl">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="display text-2xl font-bold">{modal === "create" ? "New private room" : "Join a room"}</h2>
                <Button variant="ghost" size="sm" onClick={() => setModal(null)} aria-label="Close"><X size={20} /></Button>
              </div>
              {modal === "create" ? <CreateRoom initial={preset} /> : <JoinForm />}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
