/**
 * duoplay-commit-v1 — canonical commitment scheme.
 *
 * This file is isomorphic: the server uses it to cross-check the database,
 * and every browser uses it (via Web Crypto) to independently verify a
 * revealed answer against the hash it received BEFORE guessing began.
 *
 *   preimage   = "duoplay-commit-v1\n" + round_id + "\n" + player_id + "\n"
 *                + game_type + "\n" + answer + "\n" + salt_hex
 *   commitment = lowercase hex( SHA-256( UTF-8(preimage) ) )
 *
 * round_id / player_id are lowercase UUIDs, salt is 32 random bytes as 64
 * hex chars, answer is canonicalised (numbers: plain integer; colours:
 * lowercase #rrggbb). No field may contain "\n", so the format is unambiguous.
 */
export const COMMIT_SCHEME = "duoplay-commit-v1";

export interface CommitmentInput {
  roundId: string;
  playerId: string;
  gameType: string;
  answer: string;
  salt: string;
}

export function canonicalPreimage(i: CommitmentInput): string {
  for (const [k, v] of Object.entries(i)) {
    if (/[\n\r]/.test(v)) throw new Error(`Field ${k} must not contain newlines`);
  }
  return [COMMIT_SCHEME, i.roundId.toLowerCase(), i.playerId.toLowerCase(), i.gameType, i.answer, i.salt].join("\n");
}

export function canonicalAnswer(gameType: string, raw: string): string {
  if (gameType === "number") {
    if (!/^-?\d{1,7}$/.test(raw.trim())) throw new Error("Invalid number");
    return String(parseInt(raw, 10));
  }
  if (gameType === "color") {
    const v = raw.trim().toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(v)) throw new Error("Invalid colour");
    return v;
  }
  throw new Error("Unknown game");
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  return toHex(await globalThis.crypto.subtle.digest("SHA-256", data));
}

export async function computeCommitment(i: CommitmentInput): Promise<string> {
  return sha256Hex(canonicalPreimage(i));
}

export interface VerificationResult {
  valid: boolean;
  recomputed: string;
  expected: string;
}

export async function verifyCommitment(i: CommitmentInput, expected: string): Promise<VerificationResult> {
  const recomputed = await computeCommitment(i);
  // constant-time-ish compare (not security critical client-side, but cheap)
  const a = recomputed, b = expected.toLowerCase();
  let diff = a.length ^ b.length;
  for (let k = 0; k < Math.min(a.length, b.length); k++) diff |= a.charCodeAt(k) ^ b.charCodeAt(k);
  return { valid: diff === 0, recomputed, expected: b };
}

export function randomSaltHex(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
