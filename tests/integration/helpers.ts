import { randomUUID } from "node:crypto";
import { createPgliteDb } from "@/lib/db/pglite";
import { runMigrations } from "@/lib/db/migrations";
import type { Db } from "@/lib/db/types";
import * as svc from "@/lib/game/service";
import { getRoomState } from "@/lib/game/state";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function freshDb(): Promise<Db> {
  const db = await createPgliteDb();
  await runMigrations(db);
  return db;
}

export async function makeUser(db: Db, nickname: string) {
  const id = randomUUID();
  await svc.ensureUser(db, { id, isGuest: true }, { nickname, avatar: "nova" });
  return id;
}

/** Two players in a room, both ready, game started. */
export async function startedGame(db: Db, game: string = "number", bestOf = 3,
                                  settings: Record<string, unknown> = {}) {
  const alice = await makeUser(db, "Alice");
  const bob = await makeUser(db, "Bob");
  const room = await svc.createRoom(db, alice, game as never, bestOf, settings);
  await svc.joinRoom(db, bob, { code: room.code });
  await svc.setReady(db, alice, room.room_id, true);
  await svc.setReady(db, bob, room.room_id, true);
  await svc.startGame(db, alice, room.room_id);
  const st = await getRoomState(db, alice, room.room_id);
  const round = st.session!.rounds[0];
  return { alice, bob, roomId: room.room_id, code: room.code, roundId: round.id };
}

export async function expectCode(p: Promise<unknown>, code: string) {
  try {
    await p;
  } catch (e) {
    const c = (e as { code?: string }).code;
    if (c !== code) throw new Error(`Expected ${code} but got ${c ?? (e as Error).message}`);
    return;
  }
  throw new Error(`Expected ${code} but call succeeded`);
}

export { randomUUID };
