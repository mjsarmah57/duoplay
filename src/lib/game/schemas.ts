import { z } from "zod";

export const AVATARS = ["nova", "blaze", "orbit", "pixel", "lumen", "echo", "drift", "spark"] as const;
export const GAME_TYPES = ["number", "color", "word", "rps", "tictactoe", "quiz", "wyr", "memory", "sync_number", "sync_color", "couple", "codebreaker", "hangman", "connect4", "ludo", "snakes", "dots", "reversi"] as const;
export type GameType = (typeof GAME_TYPES)[number];

export const nickname = z.string().trim().min(2).max(20).regex(/^[A-Za-z0-9 _.\-]+$/, "Letters, numbers, spaces, _ . - only");
export const avatar = z.enum(AVATARS);

// .strict() everywhere: any unexpected field (e.g. a forged "playerId",
// "score" or "winner") makes the request fail instead of being ignored.
export const ProfileBody = z.object({ nickname, avatar }).strict();
export const DeleteAccountBody = z.object({ confirm: z.literal("DELETE", { message: "Type DELETE to confirm" }) }).strict();

export const RoomSettings = z.object({
  min: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  max: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  attempts: z.number().int().min(1).max(20).optional(),
  time_limit_sec: z.number().int().min(15).max(600).optional(),
  setting_time_sec: z.number().int().min(15).max(600).optional(),
  reconnect_sec: z.number().int().min(15).max(600).optional(),
  difficulty: z.enum(["easy", "medium", "hard"]).optional(),
  length: z.number().int().min(4).max(7).optional(),
  pairs: z.union([z.literal(6), z.literal(8), z.literal(10)]).optional(),
  questions: z.number().int().min(3).max(15).optional(),
  category: z.enum(["mixed", "general", "science", "geography", "tech", "india"]).optional(),
  pack: z.enum(["mix", "know_me", "more_likely", "this_or_that", "trivia", "daily", "custom"]).optional(),
  mode: z.enum(["digits", "colors"]).optional(),
  colors: z.union([z.literal(6), z.literal(8)]).optional(),
  repeats: z.boolean().optional(),
  lives: z.number().int().min(4).max(12).optional(),
  tokens: z.union([z.literal(2), z.literal(4)]).optional(),
  size: z.number().int().min(3).max(5).optional(),
}).strict();
export type RoomSettingsInput = z.infer<typeof RoomSettings>;

export const CreateRoomBody = z.object({
  gameType: z.enum(GAME_TYPES),
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]),
  settings: RoomSettings.default({}),
}).strict();

export const UpdateRoomBody = CreateRoomBody;

export const JoinRoomBody = z.union([
  z.object({ code: z.string().trim().toUpperCase().regex(/^[A-HJ-NP-Z2-9]{6}$/, "Room codes are 6 characters") }).strict(),
  z.object({ token: z.string().min(32).max(64).regex(/^[A-Za-z0-9_\-]+$/) }).strict(),
]);

export const ReadyBody = z.object({ ready: z.boolean() }).strict();
export const LockBody = z.object({ answer: z.string().trim().min(1).max(24) }).strict();
export const GuessBody = z.object({
  guess: z.string().trim().min(1).max(24),
  clientMoveId: z.string().uuid(),
}).strict();

export const RoomCodeParam = z.string().regex(/^[A-HJ-NP-Za-hj-np-z2-9]{6}$/).transform((s) => s.toUpperCase());
export const UuidParam = z.string().uuid();
export const ReactBody = z.object({ emoji: z.enum(["👏", "😂", "😮", "🔥", "❤️", "😭", "🤔", "😈"]) }).strict();

export const AnswerBody = z.object({ answer: z.string().trim().min(1).max(16) }).strict();
/** cell: a square, column, line or token; -1 means "roll the die" (Ludo, Snakes & Ladders). */
export const MoveBody = z.object({ cell: z.number().int().min(-1).max(63), clientMoveId: z.string().uuid() }).strict();
export const ChatBody = z.object({ body: z.string().trim().min(1).max(300) }).strict();
export const FriendBody = z.object({ userId: z.string().uuid() }).strict();
export const FriendRespondBody = z.object({ userId: z.string().uuid(), accept: z.boolean() }).strict();
export const CustomQuestionBody = z.object({
  kind: z.enum(["this_or_that", "more_likely", "know_me"]),
  text: z.string().trim().min(3).max(200),
  options: z.array(z.string().trim().min(1).max(60)).min(2).max(4).optional(),
}).strict();
