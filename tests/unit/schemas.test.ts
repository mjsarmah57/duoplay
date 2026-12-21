import { describe, it, expect } from "vitest";
import { CreateRoomBody, JoinRoomBody, GuessBody, ProfileBody } from "@/lib/game/schemas";
import { generateRoomCode, generateInviteToken } from "@/lib/game/service";

describe("input validation", () => {
  it("accepts valid room creation and fills defaults", () => {
    const r = CreateRoomBody.parse({ gameType: "color", bestOf: 5 });
    expect(r.settings).toEqual({});
  });
  it("rejects unknown games, bad best-of and out-of-range settings", () => {
    expect(CreateRoomBody.safeParse({ gameType: "chess", bestOf: 3 }).success).toBe(false);
    expect(CreateRoomBody.safeParse({ gameType: "number", bestOf: 4 }).success).toBe(false);
    expect(CreateRoomBody.safeParse({ gameType: "number", bestOf: 3, settings: { attempts: 99 } }).success).toBe(false);
  });
  it("normalises room codes and rejects ambiguous characters", () => {
    expect(JoinRoomBody.parse({ code: "abcdef" })).toEqual({ code: "ABCDEF" });
    expect(JoinRoomBody.safeParse({ code: "ABCDE0" }).success).toBe(false);
  });
  it("requires a UUID move id for idempotency", () => {
    expect(GuessBody.safeParse({ guess: "4", clientMoveId: "1" }).success).toBe(false);
  });
  it("validates nicknames", () => {
    expect(ProfileBody.safeParse({ nickname: "<script>", avatar: "nova" }).success).toBe(false);
    expect(ProfileBody.safeParse({ nickname: "Mugdha", avatar: "nova" }).success).toBe(true);
  });
  it("generates well-formed codes and tokens", () => {
    for (let i = 0; i < 200; i++) expect(generateRoomCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(generateInviteToken().length).toBeGreaterThanOrEqual(32);
  });
});
