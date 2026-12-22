/**
 * Dice rolls derived from a sealed seed — the same rule the database uses
 * (private.dice_roll): for i = 0,1,2…, b = first byte of SHA-256("<seed>:<n>:<i>");
 * the first b < 252 gives b mod 6 + 1. Runs in browsers (Web Crypto) and Node.
 */
export async function diceRoll(seed: string, n: number): Promise<number> {
  const subtle = globalThis.crypto.subtle;
  for (let i = 0; i < 256; i++) {
    const h = new Uint8Array(await subtle.digest("SHA-256", new TextEncoder().encode(`${seed}:${n}:${i}`)));
    if (h[0] < 252) return (h[0] % 6) + 1;
  }
  return 1;
}

/** Recompute every recorded roll from the revealed seed. */
export async function verifyRolls(seed: string, rolls: { roll: number; dice: number }[]) {
  const bad: number[] = [];
  for (const r of rolls) if ((await diceRoll(seed, r.roll)) !== r.dice) bad.push(r.roll);
  return { ok: bad.length === 0, checked: rolls.length, bad };
}
