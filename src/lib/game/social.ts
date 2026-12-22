import type { Db } from "@/lib/db/types";

export async function listFriends(db: Db, userId: string) {
  const rows = await db.query<Record<string, any>>(
    `select f.user_id, f.friend_id, f.status, f.created_at, p.user_id as other_id, p.nickname, p.avatar,
            st.games_played, st.wins
       from public.friendships f
       join public.player_profiles p on p.user_id = case when f.user_id = $1 then f.friend_id else f.user_id end
       left join public.player_statistics st on st.user_id = p.user_id
      where $1 in (f.user_id, f.friend_id) order by f.created_at desc`, [userId]);
  const head2head = await db.query<Record<string, any>>(
    `select case when player1_id = $1 then player2_id else player1_id end as other,
            count(*)::int as games, count(*) filter (where winner_id = $1)::int as my_wins,
            round(avg(compatibility), 1) as compat
       from public.game_results where $1 in (player1_id, player2_id) group by 1`, [userId]);
  const h = new Map(head2head.map((x) => [x.other, x]));
  const recent = await db.query<Record<string, any>>(
    `select distinct on (o.user_id) o.user_id, o.nickname, o.avatar, gr.created_at
       from public.game_results gr
       join public.player_profiles o on o.user_id = case when gr.player1_id = $1 then gr.player2_id else gr.player1_id end
       join public.users u on u.id = o.user_id and u.deleted_at is null
      where $1 in (gr.player1_id, gr.player2_id)
      order by o.user_id, gr.created_at desc`, [userId]);
  const known = new Set(rows.map((r) => r.other_id));
  const mk = (r: Record<string, any>) => ({
    id: r.other_id, nickname: r.nickname, avatar: r.avatar,
    games: h.get(r.other_id)?.games ?? 0, myWins: h.get(r.other_id)?.my_wins ?? 0,
    compatibility: h.get(r.other_id)?.compat != null ? Number(h.get(r.other_id)!.compat) : null,
  });
  return {
    friends: rows.filter((r) => r.status === "accepted").map(mk),
    incoming: rows.filter((r) => r.status === "pending" && r.friend_id === userId).map(mk),
    outgoing: rows.filter((r) => r.status === "pending" && r.user_id === userId).map(mk),
    suggestions: recent.filter((r) => !known.has(r.user_id))
      .map((r) => mk({ ...r, other_id: r.user_id })),
  };
}

export async function leaderboard(db: Db, userId: string, scope: "global" | "friends", game: string) {
  const friendFilter = scope === "friends"
    ? `and (s.user_id = $1 or s.user_id in (select case when user_id = $1 then friend_id else user_id end
         from public.friendships where status = 'accepted' and $1 in (user_id, friend_id)))` : "";
  const table = game === "all" ? "public.player_statistics" : "public.player_game_stats";
  const gameFilter = game === "all" ? "" : "and s.game_type = $2";
  const rows = await db.query<Record<string, any>>(
    `select s.user_id, (s.user_id = $1::uuid) as is_me, p.nickname, p.avatar, s.games_played, s.wins, s.losses, s.total_points,
            case when s.games_played > 0 then round(100.0 * s.wins / s.games_played) else 0 end as win_rate
       from ${table} s join public.player_profiles p on p.user_id = s.user_id
      where s.games_played > 0 ${friendFilter} ${gameFilter}
      order by s.wins desc, s.total_points desc, s.games_played asc limit 50`,
    game === "all" ? [userId] : [userId, game]);
  return rows.map((r, i) => ({ rank: i + 1, id: r.user_id, nickname: r.nickname, avatar: r.avatar, me: Boolean(r.is_me),
    games: r.games_played, wins: r.wins, losses: r.losses, points: r.total_points, winRate: Number(r.win_rate) }));
}

export async function history(db: Db, userId: string, before?: string) {
  const rows = await db.query<Record<string, any>>(
    `select gr.session_id, gr.winner_id, gr.finish_reason, gr.created_at, gr.compatibility, gs.game_type, gs.best_of,
            gr.player1_id, gr.player1_rounds, gr.player2_rounds, gr.player1_points, gr.player2_points,
            ro.code as room_code, op.nickname, op.avatar
       from public.game_results gr
       join public.game_sessions gs on gs.id = gr.session_id
       join public.game_rooms ro on ro.id = gs.room_id
       join public.player_profiles op on op.user_id = case when gr.player1_id = $1 then gr.player2_id else gr.player1_id end
      where $1 in (gr.player1_id, gr.player2_id) and ($2::timestamptz is null or gr.created_at < $2::timestamptz)
      order by gr.created_at desc limit 30`, [userId, before ?? null]);
  const stats = await db.query<Record<string, any>>(
    `select game_type, games_played, wins, losses, draws, total_points, best_compat from public.player_game_stats where user_id = $1
      order by games_played desc`, [userId]);
  return {
    games: rows.map((g) => {
      const p1 = g.player1_id === userId;
      return {
        sessionId: g.session_id, gameType: g.game_type, roomCode: g.room_code, at: new Date(g.created_at).toISOString(),
        result: g.winner_id === userId ? "win" : g.winner_id ? "loss" : "draw",
        score: `${p1 ? g.player1_rounds : g.player2_rounds}–${p1 ? g.player2_rounds : g.player1_rounds}`,
        points: p1 ? g.player1_points : g.player2_points, reason: g.finish_reason,
        compatibility: g.compatibility != null ? Number(g.compatibility) : null,
        opponent: { nickname: g.nickname, avatar: g.avatar },
      };
    }),
    perGame: stats.map((s) => ({ gameType: s.game_type, games: s.games_played, wins: s.wins, losses: s.losses, draws: s.draws,
      points: s.total_points, bestCompat: s.best_compat != null ? Number(s.best_compat) : null })),
    nextCursor: rows.length === 30 ? new Date(rows[29].created_at).toISOString() : null,
  };
}
