/**
 * Builds the per-player, redacted view of a room.
 *
 * Redaction rules (the heart of "hidden answer protection"):
 *  - A secret answer and its salt are included ONLY for rounds whose status
 *    is 'finished'. They are read from private.secret_answers with that
 *    condition in the SQL itself, so an unfinished secret is never even
 *    loaded into server memory for a state response.
 *  - Guesses are visible to the guesser; the setter sees only the count
 *    until the round ends.
 *  - The commitment hash is public from the moment it is locked — the
 *    guesser must have it BEFORE guessing so the reveal can be verified.
 */
import type { Db } from "@/lib/db/types";
import { GameError } from "./errors";

export interface PlayerView {
  id: string; nickname: string; avatar: string; seat: number; ready: boolean;
  connected: boolean; lastSeenAt: string; isHost: boolean;
}
export interface MoveView { moveNumber: number; guess: string; result: Record<string, unknown>; createdAt: string }
export interface RoundView {
  id: string; number: number; status: "setting" | "guessing" | "answering" | "playing" | "finished";
  setterId: string; guesserId: string; myRole: "setter" | "guesser";
  maxAttempts: number; attemptsUsed: number; timeLimitSec: number;
  settingDeadline: string; guessDeadline: string | null; lockedAt: string | null; endedAt: string | null;
  outcome: string | null; winnerId: string | null; pointsSetter: number; pointsGuesser: number;
  commitment: { hash: string; scheme: string; lockedAt: string; revealed: boolean } | null;
  moves: MoveView[] | null;          // null = hidden from you right now
  reveal: { answer: string; salt: string } | null;
  // v2: duel (Trust Mode) + board families
  prompt: Record<string, any> | null;
  board: Record<string, any> | null;
  result: Record<string, any> | null;
  turnUserId: string | null;
  locks: { playerId: string; hash: string; lockedAt: string }[];   // every player commitment (hash only)
  reveals: { playerId: string; answer: string; salt: string }[];   // finished rounds only
  server: { hash: string; lockedAt: string; reveal: { secret: string; salt: string } | null } | null;
}
export interface SessionView {
  id: string; status: "active" | "finished" | "abandoned"; gameType: string; bestOf: number;
  settings: Record<string, unknown>; currentRound: number; winnerId: string | null;
  createdAt: string; finishedAt: string | null;
  score: Record<string, { rounds: number; points: number }>;
  compatibility: number | null;
  rounds: RoundView[];
  audit: { event: string; actorId: string | null; roundId: string | null; details: Record<string, unknown>; at: string }[];
}
export interface RoomState {
  serverTime: string;
  me: { id: string; seat: number };
  room: { id: string; code: string; status: string; gameType: string; bestOf: number;
          settings: Record<string, unknown>; hostId: string; inviteToken: string; expiresAt: string };
  players: PlayerView[];
  session: SessionView | null;
  chat: { id: string; userId: string; body: string; at: string }[];
  customQuestions: { id: string; authorId: string; kind: string; text: string; options: string[] }[];
  reactions: { id: string; userId: string; emoji: string; at: string }[];
}

const CONNECTED_WINDOW_MS = 25_000;
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

export async function getRoomState(db: Db, userId: string, roomId: string): Promise<RoomState> {
  const [room] = await db.query<Record<string, any>>(
    `select r.*, now() as server_now from public.game_rooms r
      where r.id = $1 and exists (select 1 from public.room_players p where p.room_id = r.id and p.user_id = $2)`,
    [roomId, userId]);
  if (!room) throw new GameError("NOT_A_MEMBER", "Room not found");
  const now = new Date(room.server_now);

  const players = await db.query<Record<string, any>>(
    `select p.user_id, p.seat, p.is_ready, p.last_seen_at, pr.nickname, pr.avatar
       from public.room_players p join public.player_profiles pr on pr.user_id = p.user_id
      where p.room_id = $1 order by p.seat`, [roomId]);
  const me = players.find((p) => p.user_id === userId)!;

  const [s] = await db.query<Record<string, any>>(
    `select * from public.game_sessions where room_id = $1 order by created_at desc limit 1`, [roomId]);

  let session: SessionView | null = null;
  if (s) {
    const rounds = await db.query<Record<string, any>>(
      `select r.*, c.commitment, c.scheme, c.locked_at as c_locked_at, c.revealed,
              case when r.status = 'finished' then a.answer end as reveal_answer,
              case when r.status = 'finished' then a.salt end as reveal_salt
         from public.game_rounds r
         left join public.secret_commitments c on c.round_id = r.id and c.player_id = r.setter_id
         left join private.secret_answers a on a.round_id = r.id and a.player_id = r.setter_id
                                           and r.status = 'finished'
        where r.session_id = $1 order by r.round_number`, [s.id]);
    const roundIds = rounds.map((r) => r.id);
    const moves = roundIds.length ? await db.query<Record<string, any>>(
      `select round_id, move_number, guess, result, created_at from public.game_moves
        where round_id = any($1::uuid[]) order by move_number`, [roundIds]) : [];
    const locks = roundIds.length ? await db.query<Record<string, any>>(
      `select round_id, player_id, commitment, locked_at from public.secret_commitments
        where round_id = any($1::uuid[]) order by locked_at`, [roundIds]) : [];
    // Secrets are read ONLY for finished rounds — enforced in the SQL itself.
    const reveals = roundIds.length ? await db.query<Record<string, any>>(
      `select a.round_id, a.player_id, a.answer, a.salt from private.secret_answers a
         join public.game_rounds r on r.id = a.round_id
        where a.round_id = any($1::uuid[]) and r.status = 'finished'`, [roundIds]) : [];
    const serverReveals = roundIds.length ? await db.query<Record<string, any>>(
      `select x.round_id, x.secret, x.salt from private.server_secrets x
         join public.game_rounds r on r.id = x.round_id
        where x.round_id = any($1::uuid[]) and r.status = 'finished'`, [roundIds]) : [];
    const audit = await db.query<Record<string, any>>(
      `select event, actor_id, round_id, details, created_at from public.game_audit_logs
        where session_id = $1 order by id`, [s.id]);

    const score: SessionView["score"] = { [s.player1_id]: { rounds: 0, points: 0 }, [s.player2_id]: { rounds: 0, points: 0 } };
    const roundViews: RoundView[] = rounds.map((r) => {
      const finished = r.status === "finished";
      const result = typeof r.result === "string" ? JSON.parse(r.result) : r.result;
      if (finished) {
        if (r.winner_id && score[r.winner_id]) score[r.winner_id].rounds++;
        for (const pid of Object.keys(score)) score[pid].points += Number(result?.points?.[pid] ?? 0);
      }
      // Secret family: guesses hidden from the setter until the end. Board games: moves are public.
      const canSeeMoves = finished || r.guesser_id === userId || r.board != null;
      const sv = serverReveals.find((x) => x.round_id === r.id);
      return {
        id: r.id, number: r.round_number, status: r.status,
        setterId: r.setter_id, guesserId: r.guesser_id,
        myRole: r.setter_id === userId ? "setter" : "guesser",
        maxAttempts: r.max_attempts, attemptsUsed: r.attempts_used, timeLimitSec: r.time_limit_sec,
        settingDeadline: iso(r.setting_deadline)!, guessDeadline: iso(r.guess_deadline),
        lockedAt: iso(r.locked_at), endedAt: iso(r.ended_at),
        outcome: r.outcome, winnerId: r.winner_id,
        pointsSetter: r.points_setter, pointsGuesser: r.points_guesser,
        commitment: r.commitment ? { hash: r.commitment, scheme: r.scheme, lockedAt: iso(r.c_locked_at)!, revealed: r.revealed } : null,
        moves: canSeeMoves ? moves.filter((m) => m.round_id === r.id).map((m) => ({
          moveNumber: m.move_number, guess: m.guess,
          result: typeof m.result === "string" ? JSON.parse(m.result) : m.result, createdAt: iso(m.created_at)!,
        })) : null,
        reveal: finished && r.reveal_answer != null ? { answer: r.reveal_answer, salt: r.reveal_salt } : null,
        prompt: typeof r.prompt === "string" ? JSON.parse(r.prompt) : r.prompt,
        board: typeof r.board === "string" ? JSON.parse(r.board) : r.board,
        result: finished ? result : null,
        turnUserId: r.turn_user_id,
        locks: locks.filter((l) => l.round_id === r.id).map((l) => ({ playerId: l.player_id, hash: l.commitment, lockedAt: iso(l.locked_at)! })),
        reveals: finished ? reveals.filter((x) => x.round_id === r.id).map((x) => ({ playerId: x.player_id, answer: x.answer, salt: x.salt })) : [],
        server: r.server_commitment ? { hash: r.server_commitment, lockedAt: iso(r.server_committed_at)!,
          reveal: finished && sv ? { secret: sv.secret, salt: sv.salt } : null } : null,
      };
    });

    session = {
      id: s.id, status: s.status, gameType: s.game_type, bestOf: s.best_of,
      settings: typeof s.settings === "string" ? JSON.parse(s.settings) : s.settings,
      currentRound: s.current_round, winnerId: s.winner_id,
      createdAt: iso(s.created_at)!, finishedAt: iso(s.finished_at), score, rounds: roundViews,
      compatibility: (() => {
        const c = roundViews.filter((r) => r.result && r.result.compat != null).map((r) => Number(r.result!.compat));
        return c.length ? Math.round((c.reduce((a, b) => a + b, 0) / c.length) * 10) / 10 : null;
      })(),
      audit: audit.map((a) => ({ event: a.event, actorId: a.actor_id, roundId: a.round_id,
        details: typeof a.details === "string" ? JSON.parse(a.details) : a.details, at: iso(a.created_at)! })),
    };
  }

  const reactions = await db.query<Record<string, any>>(
    `select id, user_id, body, created_at from public.chat_messages
      where room_id = $1 and kind = 'reaction' and created_at > now() - interval '20 seconds' order by created_at desc limit 12`, [roomId]);
  const chat = await db.query<Record<string, any>>(
    `select * from (select id, user_id, body, created_at from public.chat_messages
      where room_id = $1 and kind = 'chat' order by created_at desc limit 60) t order by created_at`, [roomId]);
  const custom = await db.query<Record<string, any>>(
    `select id, author_id, kind, text, options from public.custom_questions where room_id = $1 order by created_at`, [roomId]);

  return {
    serverTime: now.toISOString(),
    chat: chat.map((c) => ({ id: c.id, userId: c.user_id, body: c.body, at: iso(c.created_at)! })),
    customQuestions: custom.map((c) => ({ id: c.id, authorId: c.author_id, kind: c.kind, text: c.text,
      options: typeof c.options === "string" ? JSON.parse(c.options) : c.options })),
    reactions: reactions.map((r) => ({ id: r.id, userId: r.user_id, emoji: r.body, at: iso(r.created_at)! })),
    me: { id: userId, seat: me.seat },
    room: {
      id: room.id, code: room.code, status: room.status, gameType: room.game_type, bestOf: room.best_of,
      settings: typeof room.settings === "string" ? JSON.parse(room.settings) : room.settings,
      hostId: room.host_id, inviteToken: room.invite_token, expiresAt: iso(room.expires_at)!,
    },
    players: players.map((p) => ({
      id: p.user_id, nickname: p.nickname, avatar: p.avatar, seat: p.seat, ready: p.is_ready,
      lastSeenAt: iso(p.last_seen_at)!, isHost: p.user_id === room.host_id,
      connected: now.getTime() - new Date(p.last_seen_at).getTime() < CONNECTED_WINDOW_MS,
    })),
    session,
  };
}

export async function getDashboard(db: Db, userId: string) {
  const [profile] = await db.query<Record<string, any>>(
    `select nickname, avatar from public.player_profiles where user_id = $1`, [userId]);
  const [stats] = await db.query<Record<string, any>>(
    `select games_played, wins, losses, draws, rounds_won, total_points from public.player_statistics where user_id = $1`, [userId]);
  const recent = await db.query<Record<string, any>>(
    `select gr.session_id, gr.winner_id, gr.finish_reason, gr.created_at, gs.game_type, gs.best_of,
            gr.player1_id, gr.player2_id, gr.player1_rounds, gr.player2_rounds,
            ro.code as room_code, op.nickname as opponent_nickname, op.avatar as opponent_avatar,
            op.user_id as opponent_id
       from public.game_results gr
       join public.game_sessions gs on gs.id = gr.session_id
       join public.game_rooms ro on ro.id = gs.room_id
       join public.player_profiles op on op.user_id = case when gr.player1_id = $1 then gr.player2_id else gr.player1_id end
      where $1 in (gr.player1_id, gr.player2_id)
      order by gr.created_at desc limit 10`, [userId]);
  const rooms = await db.query<Record<string, any>>(
    `select r.code, r.game_type, r.status, r.updated_at,
            (select count(*)::int from public.room_players x where x.room_id = r.id) as players
       from public.game_rooms r join public.room_players p on p.room_id = r.id
      where p.user_id = $1 and r.status <> 'closed' and r.expires_at > now()
      order by r.updated_at desc limit 5`, [userId]);
  const seen = new Map<string, { id: string; nickname: string; avatar: string; games: number }>();
  for (const g of recent) {
    const e = seen.get(g.opponent_id) ?? { id: g.opponent_id, nickname: g.opponent_nickname, avatar: g.opponent_avatar, games: 0 };
    e.games++; seen.set(g.opponent_id, e);
  }
  const [{ n: pendingFriends }] = await db.query<{ n: number }>(
    `select count(*)::int as n from public.friendships where friend_id = $1 and status = 'pending'`, [userId]);
  const [{ r: daily }] = await db.query<{ r: any }>(`select private.daily_challenge(current_date) as r`);
  return {
    pendingFriends, daily: typeof daily === "string" ? JSON.parse(daily) : daily,
    profile: profile ?? null,
    stats: stats ?? { games_played: 0, wins: 0, losses: 0, draws: 0, rounds_won: 0, total_points: 0 },
    recentGames: recent.map((g) => {
      const mine = g.player1_id === userId ? g.player1_rounds : g.player2_rounds;
      const theirs = g.player1_id === userId ? g.player2_rounds : g.player1_rounds;
      return {
        sessionId: g.session_id, gameType: g.game_type, bestOf: g.best_of, roomCode: g.room_code,
        result: g.winner_id === userId ? "win" : g.winner_id ? "loss" : "draw",
        score: `${mine}–${theirs}`, reason: g.finish_reason, at: iso(g.created_at),
        opponent: { nickname: g.opponent_nickname, avatar: g.opponent_avatar },
      };
    }),
    activeRooms: rooms.map((r) => ({ code: r.code, gameType: r.game_type, status: r.status, players: r.players })),
    recentPlayers: [...seen.values()],
  };
}
