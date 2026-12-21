import { describe, it, expect } from "vitest";
import { canonicalPreimage, canonicalAnswer, computeCommitment, verifyCommitment, randomSaltHex } from "@/lib/crypto/commitment";
import { createHash } from "node:crypto";

const base = {
  roundId: "11111111-2222-4333-8444-555555555555",
  playerId: "AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE",
  gameType: "number", answer: "42", salt: "ab".repeat(32),
};

describe("duoplay-commit-v1", () => {
  it("has a fixed, documented preimage format", () => {
    expect(canonicalPreimage(base)).toBe(
      `duoplay-commit-v1\n11111111-2222-4333-8444-555555555555\naaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee\nnumber\n42\n${"ab".repeat(32)}`);
  });
  it("matches Node's SHA-256 (Web Crypto and node:crypto agree)", async () => {
    const expected = createHash("sha256").update(canonicalPreimage(base), "utf8").digest("hex");
    expect(await computeCommitment(base)).toBe(expected);
  });
  it("refuses fields containing newlines (no ambiguity attacks)", () => {
    expect(() => canonicalPreimage({ ...base, answer: "4\n2" })).toThrow();
  });
  it("verifies valid and rejects tampered reveals", async () => {
    const c = await computeCommitment(base);
    expect((await verifyCommitment(base, c)).valid).toBe(true);
    expect((await verifyCommitment({ ...base, answer: "41" }, c)).valid).toBe(false);
    expect((await verifyCommitment(base, c.toUpperCase())).valid).toBe(true);
  });
  it("canonicalises answers", () => {
    expect(canonicalAnswer("number", "007")).toBe("7");
    expect(canonicalAnswer("number", "-5")).toBe("-5");
    expect(canonicalAnswer("color", " #8B5CF6 ")).toBe("#8b5cf6");
    expect(() => canonicalAnswer("color", "purple")).toThrow();
    expect(() => canonicalAnswer("number", "1e3")).toThrow();
  });
  it("generates 256-bit random salts", () => {
    const a = randomSaltHex(), b = randomSaltHex();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
  });
});
