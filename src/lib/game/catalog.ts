import { Hash, Palette, Type, Scissors, Grid3x3, Brain, Scale, Layers, Heart, Waves, Droplets, KeyRound, SpellCheck, CircleDot, Dices, Spline, SquareDashed, Contrast, type LucideIcon } from "lucide-react";
import type { GameType } from "./schemas";

export type Family = "secret" | "duel" | "board";
export interface GameInfo {
  id: GameType; name: string; icon: LucideIcon; family: Family; group: "Classic" | "Board games" | "Trust Mode" | "Couples & friends";
  blurb: string; bestOf: boolean; coop?: boolean;
}

export const GAMES: GameInfo[] = [
  { id: "codebreaker", name: "Code Breaker", icon: KeyRound, family: "secret", group: "Classic", bestOf: true,
    blurb: "Lock a code of digits or colours. Your partner learns which are in the exact spot, and which are just in the code." },
  { id: "number", name: "Guess the Number", icon: Hash, family: "secret", group: "Classic", bestOf: true,
    blurb: "One locks a number, the other hunts it down with Too High / Too Low." },
  { id: "color", name: "Guess the Color", icon: Palette, family: "secret", group: "Classic", bestOf: true,
    blurb: "Lock a secret shade. Chase it with a palette and a similarity meter." },
  { id: "word", name: "Guess the Word", icon: Type, family: "secret", group: "Classic", bestOf: true,
    blurb: "Lock a word. Green for right spot, yellow for right letter." },
  { id: "hangman", name: "Hangman", icon: SpellCheck, family: "secret", group: "Classic", bestOf: true,
    blurb: "Lock a word or phrase. Letters appear as they're guessed — wrong ones cost a heart." },
  { id: "ludo", name: "Ludo", icon: Dices, family: "board", group: "Board games", bestOf: false,
    blurb: "Race your tokens home. Six to leave base, captures send them back. Every roll comes from a sealed seed." },
  { id: "snakes", name: "Snakes & Ladders", icon: Spline, family: "board", group: "Board games", bestOf: true,
    blurb: "Climb the ladders, dodge the snakes, land exactly on 100. Dice sealed before the first roll." },
  { id: "connect4", name: "Connect Four", icon: CircleDot, family: "board", group: "Board games", bestOf: true,
    blurb: "Drop discs, get four in a row. The server applies gravity and checks every line." },
  { id: "dots", name: "Dots and Boxes", icon: SquareDashed, family: "board", group: "Board games", bestOf: true,
    blurb: "Draw lines between dots. Close a box to score it and go again." },
  { id: "reversi", name: "Reversi", icon: Contrast, family: "board", group: "Board games", bestOf: true,
    blurb: "Outflank to flip your opponent's discs. Most discs when the board fills wins." },
  { id: "tictactoe", name: "Tic Tac Toe", icon: Grid3x3, family: "board", group: "Board games", bestOf: true,
    blurb: "Server-checked turns. No sneaky double moves." },
  { id: "memory", name: "Memory Match", icon: Layers, family: "board", group: "Classic", bestOf: false,
    blurb: "One shuffled board, dealt and sealed by the server." },
  { id: "rps", name: "Rock Paper Scissors", icon: Scissors, family: "duel", group: "Trust Mode", bestOf: true,
    blurb: "Both moves sealed, revealed together. Ties replay." },
  { id: "quiz", name: "Quick Quiz Battle", icon: Brain, family: "duel", group: "Trust Mode", bestOf: false,
    blurb: "Same questions, same clock. Faster right answers score more." },
  { id: "sync_number", name: "Number Mind Meld", icon: Waves, family: "duel", group: "Trust Mode", bestOf: false, coop: true,
    blurb: "Both secretly pick 1–100. Score how in sync you are." },
  { id: "sync_color", name: "Colour Mind Meld", icon: Droplets, family: "duel", group: "Trust Mode", bestOf: false, coop: true,
    blurb: "Both secretly pick a colour. How close did your minds get?" },
  { id: "wyr", name: "Would You Rather", icon: Scale, family: "duel", group: "Couples & friends", bestOf: false, coop: true,
    blurb: "Answer privately, reveal together, see your match %." },
  { id: "couple", name: "Couple Mode", icon: Heart, family: "duel", group: "Couples & friends", bestOf: false, coop: true,
    blurb: "How well do you know me, who's more likely, this or that — plus your own questions." },
];
export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g])) as Record<GameType, GameInfo>;
export const gameName = (id: string) => GAME_BY_ID[id as GameType]?.name ?? id;

export const COUPLE_PACKS = [
  { id: "mix", name: "Mix of everything" }, { id: "know_me", name: "How well do you know me?" },
  { id: "more_likely", name: "Who is more likely to…" }, { id: "this_or_that", name: "This or That" },
  { id: "trivia", name: "Relationship trivia" }, { id: "daily", name: "Today's couple questions" },
  { id: "custom", name: "Our own questions" },
] as const;
