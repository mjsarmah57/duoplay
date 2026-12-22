/**
 * How to play, per game. Each line matches what the database actually enforces.
 */
import type { GameType } from "./schemas";

export const RULES: Record<GameType, string[]> = {
  codebreaker: [
    "One player hides a code of numbered balls or coloured pegs. It's sealed the moment it's locked.",
    "The other player guesses the whole code each try.",
    "After each guess: a red pin for every symbol in the right hole, a white pin for every right symbol in the wrong hole.",
    "Crack it before the tries or the clock run out. Then you swap roles.",
  ],
  number: [
    "One player locks a secret number in the agreed range.",
    "The other guesses; each guess comes back Too High, Too Low or Correct.",
    "Find it within the attempts and time limit to win the round. Then you swap.",
  ],
  color: [
    "One player locks a secret colour.",
    "The other guesses colours; each guess shows how similar it is — and, below Hard difficulty, which way red, green and blue need to move.",
    "Reach the target similarity to win the round.",
  ],
  word: [
    "One player locks a real word of the agreed length.",
    "The other guesses words: green = right letter, right spot; yellow = in the word, wrong spot.",
    "Find the word within the attempts to win the round.",
  ],
  hangman: [
    "One player locks a word or short phrase. The other sees only the blanks.",
    "Guess letters one at a time. Right letters are written in; wrong letters cost a heart.",
    "You can try to solve the whole thing at any time — a wrong solve also costs a heart.",
    "Solve it before your hearts run out.",
  ],
  memory: [
    "One board of face-down cards, shuffled and sealed by the server before anyone flips.",
    "On your turn flip two cards. A match scores a pair and you go again; no match passes the turn.",
    "Most pairs when the board is clear wins.",
  ],
  ludo: [
    "Red against gold, from opposite corners. Tap the die to roll; then tap a glowing token to move it.",
    "You need a 6 to bring a token out of your yard.",
    "Rolling a 6, capturing a token or getting one home earns another roll — but three 6s in a row lose the turn.",
    "Landing on an opponent's token sends it back to their yard, except on start squares and ★ squares, which are safe.",
    "Tokens go round the board, up your coloured home column, and home with an exact roll.",
    "Get all your tokens home first to win. If the timer runs out, your move is made for you.",
    "Every roll comes from a dice seed sealed before the game; it's revealed at the end so you can check each roll.",
  ],
  snakes: [
    "Take turns tapping the die. Your pawn moves forward that many squares.",
    "Land at the foot of a ladder to climb it; land on a snake's head to slide down to its tail.",
    "You must land exactly on 100. A roll that would go past 100 leaves you where you are.",
    "First to 100 wins the round. Dice are sealed before the first roll and checked at the end.",
  ],
  connect4: [
    "Take turns dropping a disc into a column; it falls to the lowest free space.",
    "Four of your discs in a row — across, up or diagonally — wins the round.",
    "A full board with no four is a draw. Running out of time loses the round.",
  ],
  dots: [
    "Take turns drawing one line between two neighbouring dots.",
    "Draw the fourth side of a box to claim it — and draw again.",
    "When every box is claimed, whoever has more boxes wins. Running out of time loses the round.",
  ],
  reversi: [
    "Place a disc so that one or more of your opponent's discs lie in a straight line between it and another of yours.",
    "All the trapped discs flip to your colour. A move must flip at least one disc.",
    "If you have no legal move your turn is skipped. When neither player can move, most discs wins.",
  ],
  tictactoe: [
    "Take turns placing your piece on the 3×3 board.",
    "Three in a row — across, down or diagonally — wins the round. A full board is a draw.",
  ],
  rps: [
    "Both of you pick rock, paper or scissors in secret. Each pick is sealed when you lock it.",
    "Rock beats scissors, scissors beat paper, paper beats rock. Ties replay.",
    "Both picks are revealed together, so nobody can react to the other.",
  ],
  quiz: [
    "You both get the same question at the same time.",
    "Lock an answer; both answers are sealed and revealed together.",
    "Right answers score, and faster right answers score more.",
  ],
  sync_number: [
    "You both secretly pick a number from 1 to 100.",
    "Both picks are revealed together. The closer they are, the more in sync you score.",
  ],
  sync_color: [
    "You both secretly pick a colour.",
    "Both picks are revealed together. The closer the colours, the more in sync you are.",
  ],
  wyr: [
    "You both answer the same would-you-rather question in private.",
    "Answers are revealed together, and you see how often you matched.",
  ],
  couple: [
    "Questions about each other: how well do you know me, who's more likely, this or that — plus your own questions.",
    "You both answer in private; answers are revealed together.",
    "At the end you get a compatibility score.",
  ],
};
