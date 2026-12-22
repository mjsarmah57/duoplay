/**
 * Game service — the only code path that mutates game state.
 * `userId` always comes from the verified session (never the request body).
 */
import { randomBytes, randomInt } from "node:crypto";
import type { Db } from "@/lib/db/types";
import { rpc } from "./rpc";
import { GameError } from "./errors";
import { randomSaltHex } from "@/lib/crypto/commitment";
import type { GameType, RoomSettingsInput } from "./schemas";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

export function generateRoomCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return s;
}

export function generateInviteToken(): string {
  return randomBytes(24).toString("base64url"); // 192 bits
}

export async function ensureUser(db: Db, u: { id: string; isGuest: boolean; email?: string | null },
                                 profile?: { nickname: string; avatar: string }) {
  return rpc(db, "ensure_user", [u.id, u.isGuest, u.email ?? null, profile?.nickname ?? null, profile?.avatar ?? null]);
}

export async function deleteAccount(db: Db, userId: string) {
  return rpc<{ ok: true; forfeited: number }>(db, "delete_account", [userId]);
}

export async function updateProfile(db: Db, userId: string, nickname: string, avatar: string) {
  return rpc(db, "update_profile", [userId, nickname, avatar]);
}

export async function createRoom(db: Db, userId: string, game: GameType, bestOf: number, settings: RoomSettingsInput) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await rpc<{ room_id: string; code: string }>(db, "create_room",
        [userId, generateRoomCode(), generateInviteToken(), game, bestOf, settings ?? {}]);
    } catch (e) {
      // Unique-code collision: try a fresh code.
      if (e instanceof Error && /duplicate key|unique/i.test(e.message) && !(e instanceof GameError)) continue;
      throw e;
    }
  }
  throw new GameError("INTERNAL", "Could not allocate a room code");
}

export async function joinRoom(db: Db, userId: string, by: { code?: string; token?: string }) {
  const r = await rpc<{ ok: boolean; error?: string; room_id?: string; code?: string; rejoined?: boolean }>(
    db, "join_room", [userId, by.code ?? null, by.token ?? null]);
  if (!r.ok) throw new GameError(r.error ?? "ROOM_NOT_FOUND", "Room not found");
  return r as { ok: true; room_id: string; code: string; rejoined: boolean };
}

/** Resolve a room code to an id, only if the user is a member. Same error for
 *  "doesn't exist" and "not yours" so codes/ids can't be enumerated. */
export async function resolveMemberRoom(db: Db, userId: string, code: string): Promise<string> {
  const rows = await db.query<{ id: string }>(
    `select r.id from public.game_rooms r join public.room_players p on p.room_id = r.id
      where r.code = $1 and p.user_id = $2`, [code.toUpperCase(), userId]);
  if (!rows[0]) throw new GameError("NOT_A_MEMBER", "Room not found");
  return rows[0].id;
}

/** Resolve a round to its room, only if the user is one of its two players. */
export async function resolvePlayerRound(db: Db, userId: string, roundId: string): Promise<string> {
  const rows = await db.query<{ room_id: string }>(
    `select s.room_id from public.game_rounds r join public.game_sessions s on s.id = r.session_id
      where r.id = $1 and $2 in (s.player1_id, s.player2_id)`, [roundId, userId]);
  if (!rows[0]) throw new GameError("ROUND_NOT_FOUND", "Round not found");
  return rows[0].room_id;
}

export const tick = (db: Db, roomId: string) => rpc<boolean>(db, "tick_room", [roomId]);

export const setReady = (db: Db, userId: string, roomId: string, ready: boolean) =>
  rpc(db, "set_ready", [userId, roomId, ready]);

export const updateRoom = (db: Db, userId: string, roomId: string, game: GameType, bestOf: number, settings: RoomSettingsInput) =>
  rpc(db, "update_room", [userId, roomId, game, bestOf, settings ?? {}]);

export const startGame = (db: Db, userId: string, roomId: string) => rpc(db, "start_game", [userId, roomId]);
export const heartbeat = (db: Db, userId: string, roomId: string) => rpc(db, "heartbeat", [userId, roomId]);
export const claimForfeit = (db: Db, userId: string, roomId: string) => rpc(db, "claim_forfeit", [userId, roomId]);
export const leaveRoom = (db: Db, userId: string, roomId: string) => rpc(db, "leave_room", [userId, roomId]);

/** Lock a secret. The salt is generated here with a CSPRNG; the database
 *  computes and stores the SHA-256 commitment in the same transaction. */
export async function lockSecret(db: Db, userId: string, roundId: string, answer: string) {
  const roomId = await resolvePlayerRound(db, userId, roundId);
  await tick(db, roomId);
  const res = await rpc<{ commitment: string; locked_at: string }>(db, "lock_secret",
    [userId, roundId, answer, randomSaltHex()]);
  return { ...res, roomId };
}

export async function submitGuess(db: Db, userId: string, roundId: string, clientMoveId: string, guess: string) {
  const roomId = await resolvePlayerRound(db, userId, roundId);
  await tick(db, roomId);
  const res = await rpc<{ move_number: number; result: unknown; attempts_left: number }>(db, "submit_guess",
    [userId, roundId, clientMoveId, guess]);
  return { ...res, roomId };
}


export const react = (db: Db, userId: string, roomId: string, emoji: string) => rpc(db, "react", [userId, roomId, emoji]);

/** Trust Mode: both players commit privately; the reveal happens when both have locked. */
export async function submitAnswer(db: Db, userId: string, roundId: string, answer: string) {
  const roomId = await resolvePlayerRound(db, userId, roundId);
  await tick(db, roomId);
  const res = await rpc<{ commitment: string; both_locked: boolean }>(db, "submit_answer",
    [userId, roundId, answer, randomSaltHex()]);
  return { ...res, roomId };
}

export async function boardMove(db: Db, userId: string, roundId: string, clientMoveId: string, cell: number) {
  const roomId = await resolvePlayerRound(db, userId, roundId);
  await tick(db, roomId);
  const res = await rpc<{ ok: boolean; result?: unknown }>(db, "board_move", [userId, roundId, clientMoveId, cell]);
  return { ...res, roomId };
}

export const sendChat = (db: Db, userId: string, roomId: string, body: string) => rpc(db, "send_chat", [userId, roomId, body]);
export const friendRequest = (db: Db, userId: string, target: string) => rpc<{ status: string }>(db, "friend_request", [userId, target]);
export const friendRespond = (db: Db, userId: string, requester: string, accept: boolean) => rpc(db, "friend_respond", [userId, requester, accept]);
export const friendRemove = (db: Db, userId: string, other: string) => rpc(db, "friend_remove", [userId, other]);
export const addCustomQuestion = (db: Db, userId: string, roomId: string, kind: string, text: string, options: string[] | undefined) =>
  rpc<{ id: string }>(db, "add_custom_question", [userId, roomId, kind, text, options ?? []]);
export const deleteCustomQuestion = (db: Db, userId: string, id: string) => rpc(db, "delete_custom_question", [userId, id]);
export const dailyChallenge = (db: Db, date: string) =>
  rpc<{ date: string; game: string; title: string; settings: Record<string, unknown> }>(db, "daily_challenge", [date]);
export const cleanup = (db: Db) => rpc<Record<string, number>>(db, "cleanup", []);
