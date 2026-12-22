# DuoPlay

**Two players. One connection. Zero cheating.**

Private two-player mini-games with cryptographically sealed answers. This repo covers **all five roadmap phases**:

- the platform: auth, dashboard, rooms, lobby and live sync
- **18 games** on one server-authoritative anti-cheat engine (including Ludo, Snakes & Ladders, Dots and Boxes and Reversi, with dice derived from a sealed seed)
- **Trust Mode** and **Couple Mode**
- social features: chat, emoji reactions, friends, history, leaderboards, daily challenges
- production hardening

| Group | Games |
|---|---|
| Classic | Code Breaker (numbers or colours, exact/partial feedback) · Guess the Number · Guess the Color · Guess the Word · Hangman · Memory Match |
| Board games | Ludo · Snakes & Ladders · Connect Four · Dots and Boxes · Reversi · Tic Tac Toe |
| Trust Mode (both commit, simultaneous reveal) | Rock Paper Scissors · Quick Quiz Battle · Number Mind Meld · Colour Mind Meld |
| Couples & friends | Would You Rather · Couple Mode (packs: how well do you know me, who's more likely, this or that, relationship trivia, today's couple questions, your own private questions) |

---

## Run it locally (2 minutes, no accounts needed)

```bash
npm install
npm run dev
```

Open http://localhost:3000. Then open a **second browser** (or an incognito window) to play against yourself.

Local mode needs no credentials:
- **Database:** embedded Postgres (PGlite, WASM), stored in `.data/pglite`. Migrations apply automatically on first request. Delete `.data/` to reset.
- **Auth:** guest players with an HMAC-signed, httpOnly session cookie.
- **Realtime:** Server-Sent Events from the Next.js server.

It runs the same SQL engine, RLS policies and triggers as production.

## Tests

```bash
npm test            # 87 unit + integration tests (real Postgres engine via PGlite)
npm run build && npm run test:e2e   # 15 Playwright tests: two separate browser contexts play the games
```

| Spec requirement (§15)            | Where it's tested |
|-----------------------------------|-------------------|
| Changing a locked answer          | `anticheat.test.ts` §1 (API, direct SQL UPDATE/DELETE, after reconnect); E2E re-lock returns 409 |
| Reading another player's secret   | §2: no answer/salt in either player's state; setter can't see guesses; E2E checks Bob's API payload |
| Guess out of turn                 | §3: before lock, setter guessing, guesser locking, outsiders |
| Duplicate moves                   | §4: replayed move id, concurrent duplicates, rapid-fire rate limit |
| Modifying game results            | §5: results/moves/audit are write-once; browser roles can't write scores |
| Joining a full room               | §6: third player, two simultaneous joiners |
| Guessing after the timer          | §7: late guess rejected, round awarded; setter who never locks forfeits |
| Reconnecting                      | §8: state/attempts/commitment survive rejoin; forfeit only after window. E2E reloads mid-round |
| Tampering with room IDs           | §9 + E2E (404 for outsiders, 401 anonymous) |
| Forging player IDs                | §10 (strict schemas reject `playerId`; commitment binds player) + E2E |
| Invalid commitments               | §11: TS and Postgres hashes identical; tampered answer/salt/round/hash detected |
| Unauthorized DB access            | §12: `anon`/`authenticated` can't read `private.*`, can't call game functions; RLS hides rows |

---

### Phase 3–5 tests (`tests/integration/games.test.ts`, `tests/e2e/games-v2.spec.ts`)
Per game, the suite checks rules and anti-cheat properties:
- Word: hint correctness, including duplicate letters.
- RPS: the first move is hidden until both lock; moves can't change; ties replay; timeouts.
- Quiz: the answer key is sealed when the question is asked and hidden until both answer; scoring; no repeated questions.
- Would You Rather and Couple Mode: compatibility, "Me / My partner" normalisation, predictor scoring, private custom questions.
- Tic Tac Toe: turn and square validation, wins, draws, turn timeouts, replays.
- Memory: the layout stays hidden, faces are revealed only when flipped, the layout is verified at the end, and idle turns pass.
- Social: chat membership and limits; friend requests only between people who've played together; per-game stats; daily challenges; cleanup.

## Code Breaker, Hangman, Connect Four

- **Code Breaker** (Mastermind / Bulls & Cows): the setter seals a 3–6 symbol code made of numbers 0–9 or 6/8 colours, with repeats on or off. After each guess the database returns **● exact** (right symbol, right position) and **○ partial** (right symbol, wrong position), computed with correct duplicate handling. The code never leaves Postgres until the round ends.
- **Hangman:** the setter seals a word or phrase. Only revealed letters are published (as a mask). Wrong letters and wrong solves cost hearts; correct letters are free.
- **Connect Four:** a 7×6 board where the server applies gravity, rejects full columns and out-of-turn moves, and detects horizontal, vertical and diagonal fours. Each turn has a timer.

## Ludo, Snakes & Ladders, Dots and Boxes, Reversi

Migration `0009` adds four board games. Rules live in the database (`private.board_move`).

- **Ludo** (2 players, red vs gold, 2 or 4 tokens): 6 to leave base; a 6, a capture or reaching home rolls again;
  three 6s in a row lose the turn; star and start squares are safe; exact count to finish. An idle player's move is
  played for them when the timer runs out.
- **Snakes & Ladders**: classic board; exact roll to land on 100, overshooting stays put.
- **Dots and Boxes** (3×3 to 5×5): closing a box scores it and keeps the turn.
- **Reversi**: standard flips; a player with no move is skipped; the game ends when neither can move.

**Fair dice.** At round start the server seals a secret 256-bit seed (`server_commitment`, same scheme as every other
seal). Roll *n* is derived from the seed alone: for i = 0, 1, 2…, take the first byte *b* of
SHA-256(`"<seed>:<n>:<i>"`); the first *b* < 252 gives *b* mod 6 + 1. Nobody, the server included, can change a roll
after the seal. When the round ends the seed is revealed and each browser recomputes every roll
(`src/lib/crypto/dice.ts`), shown in the fairness panel.

Tests: `tests/integration/games4.test.ts` (15 rule tests, controlling dice by choosing which sealed roll comes next),
`tests/e2e/games-v4.spec.ts` (two-browser play for all four).

## Game families

| Family | Flow | Hidden information |
|---|---|---|
| `secret` (number, color, word, codebreaker, hangman) | Setter locks a secret, guesser guesses; roles alternate | The setter's answer, sealed and evaluated inside Postgres |
| `duel` / **Trust Mode** (rps, quiz, wyr, couple, sync) | Both players commit privately; the round resolves when both have locked or time runs out | Both answers sealed; quiz answer keys are **sealed by the server** when the question is asked |
| `board` (tictactoe, memory, connect4) | Server-validated turns, per-turn timer | Memory's card layout is **sealed by the server** at deal time; only flipped cards are revealed |

Server-side secrets use the same commitment scheme, with the all-zero UUID as the "player". The results screen verifies every seal in the browser: each player's answer plus the server's key or layout.

## How the anti-cheat engine works

```
Browser ──HTTPS──► Next.js route (Zod .strict(), identity from session only)
                        │
                        ▼
              private.<game function>()   ← one Postgres transaction, SELECT … FOR UPDATE
                        │
      ┌─────────────────┼──────────────────────────┐
      ▼                 ▼                          ▼
private.secret_answers  public.secret_commitments  public.game_audit_logs
(answer + salt; no API  (SHA-256 hash; immutable   (append-only, no secrets)
 role can read it)       by trigger)
                        │
                        ▼
      Realtime "room changed" ping (no data) ──► each client refetches its own redacted state
```

**Locking.** The server generates a 256-bit salt. Inside one transaction, `private.lock_secret()` canonicalises the answer, computes the commitment, stores the answer in `private.secret_answers`, writes the hash, and opens guessing. Because guessing opens in that same transaction, the commitment always exists before the opponent can guess. Triggers reject any `UPDATE` or `DELETE` of a commitment or answer, even from the service connection.

**Commitment format (`duoplay-commit-v1`).** Newline-separated fields; no field may contain a newline, so the encoding is unambiguous:

```
SHA-256( "duoplay-commit-v1\n" + round_id + "\n" + player_id + "\n" + game_type + "\n" + answer + "\n" + salt_hex )
```

The same function exists in SQL (`private.commit_hash`) and TypeScript (`src/lib/crypto/commitment.ts`). A test asserts they agree.

**Guess evaluation happens inside Postgres** (`private.evaluate`). An unfinished secret never reaches application memory or any browser. State responses read answers only `where status = 'finished'`.

**Verification.** After each round, both browsers recompute the hash with Web Crypto. Each browser also stores the hash it first received (sessionStorage) and checks the final one matches. That catches a server swapping the commitment mid-round.

**What the seal does *not* prove** (spec §6.H). It proves the revealed answer equals the locked one. It doesn't prove the setter chose sensibly. It also doesn't stop a compromised *server operator*, who can read `private.secret_answers`, from leaking answers. Removing that trust would need client-side commitments (the browser generates the salt and reveals it itself). That's a natural upgrade for Trust Mode in a later phase.

**Other protections**
- Turns, deadlines and attempt counts are enforced in SQL. Timers resolve lazily on every read and action, so no cron job is needed.
- Rate limits are stored in the database, so they hold across serverless instances. Limits: 1 guess per 250 ms and 40/min; 10 rooms/hour; 20 join attempts per 10 min (failed lookups count, which throttles code guessing); emoji 20/min. There's also a per-instance burst limiter.
- Every API body uses Zod `.strict()`: unknown fields such as `playerId`, `winner` or `score` cause a 400 error.
- POSTs from another origin are rejected. Cookies are httpOnly and SameSite=Lax. Security headers are set in `next.config.mjs`.
- Outsiders get the same 404 for "room doesn't exist" and "not your room", so codes can't be enumerated.
- RLS is enabled on all 14 tables, and API roles have no INSERT/UPDATE/DELETE at all. Browsers never need direct table access; RLS is defence in depth for whoever holds the anon key.
- Disconnects: the game state lives in Postgres. There's a heartbeat every 8 s and a configurable reconnection window (`reconnect_sec`, default 60 s). After it passes, the opponent may claim the win. Leaving mid-game forfeits.

---

## Production: Supabase + Vercel

### 1. Supabase project
1. Create a project at supabase.com.
2. **Apply the schema.** Copy the *Session pooler* connection string from Project Settings → Database, then run:
   ```bash
   DATABASE_URL="postgresql://postgres.xxxx:PASSWORD@aws-0-REGION.pooler.supabase.com:5432/postgres" npm run db:migrate
   ```
3. **Authentication → Providers**
   - **Email:** enabled (used for magic links).
   - **Anonymous sign-ins:** enable this for the "Play as a guest" button.
   - **Google:** create an OAuth client in Google Cloud Console (Web app). Set its redirect URI to `https://YOUR-PROJECT.supabase.co/auth/v1/callback`, then paste the client ID and secret into Supabase.
4. **Authentication → URL configuration:** set Site URL to your domain. Add `https://YOUR-DOMAIN/auth/callback` and `http://localhost:3000/auth/callback` to the redirect allow-list.

### 2. Environment variables (Vercel → Settings → Environment Variables)

| Variable | Value | Exposed to browser? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | yes (safe) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key | yes (safe, RLS-protected) |
| `DATABASE_URL` | **Transaction pooler** string (port **6543**) | **no** |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key (only sends Realtime pings) | **no** |

Setting the two `NEXT_PUBLIC_SUPABASE_*` variables switches the app to Supabase mode automatically: Google, email and anonymous auth, plus Supabase Realtime broadcasts. To run Supabase mode locally, put the same values in `.env.local`.

### 3. Deploy
Push to GitHub and import into Vercel. The framework preset is Next.js with no extra settings. The production build refuses to start on the embedded database unless `DATABASE_URL` is set.

---

## Project structure

```
db/migrations/          0001 schema + RLS + immutability triggers
                        0002 game engine (transactional plpgsql)
                        0003 emoji reactions
                        0004 engine v2: all families, Trust Mode, chat, friends, custom questions, daily, cleanup
                        0006 pinned search_path (Supabase advisor)
                        0007 Code Breaker, Hangman, Connect Four (wraps earlier functions as *_base)
                        0005 question banks (GENERATED from src/lib/content/banks.ts via `npm run content`)
src/lib/crypto/         commitment scheme (isomorphic: server + browser)
src/lib/game/           service (mutations), state (redacted views), schemas (Zod), rpc, errors
src/lib/db/             Postgres (postgres.js) / PGlite adapters, migration runner
src/lib/auth/           Supabase or local signed-cookie sessions
src/lib/realtime/       "room changed" notifications (Supabase broadcast / SSE)
src/app/api/            route handlers: rooms, rounds, profile, auth
src/app/                landing, signin, dashboard, join, room/[code]
src/components/game/    Lobby, GameScreen, GameBoard (secret), DuelBoard (Trust Mode), BoardGames (TTT, Memory),
                        Fairness, Results, Chat, CustomQuestions, ColorPicker
src/app/                + history, leaderboard, friends pages; /api/health, /api/cron/cleanup
tests/                  unit, integration (PGlite), e2e (Playwright, two browser contexts)
```

## Production operations (Phase 5)

- **Health:** `GET /api/health` returns `200 {ok, db, migrations}`. Point an uptime monitor (UptimeRobot, Better Stack) at it.
- **Housekeeping:** `vercel.json` schedules `/api/cron/cleanup` daily. It prunes the rate-limit ledger and closes expired rooms. Set `CRON_SECRET` in Vercel; the route refuses requests without it.
- **Logs:** server errors are emitted as single-line JSON with a `ref` id. The user sees the same ref ("Something went wrong (ref abc123)"), so a support report can be matched to a log line in Vercel → Logs. To add Sentry later, wrap `errorResponse` in `src/lib/api/handler.ts`.
- **Indexes:** every hot path has one: room membership, rounds per session, moves per round, results per player, the leaderboard ranking, the friendships lookup, and rate-limit pruning. Run Supabase → Advisors → Performance after launch.
- **Rate limits:** per signed-in user, 120 requests per 10 s at the API. There's a generous per-IP flood guard, because couples and campuses share IPs. Stricter per-action limits (guesses, moves, chat, rooms, joins, friend requests) live in the database.
- **PWA:** installable, with an offline page. Game data is never cached.

## Status

| Phase | Status |
|---|---|
| 1 Foundation: auth (guest/Google/email), landing, dashboard, rooms | Done |
| 2 Core multiplayer: realtime, Number, Color, immutable lock, commitments, verification | Done |
| 3 More games: Word, RPS, Tic Tac Toe, Quiz, Memory, Would You Rather (+ Mind Meld) | Done |
| Trust Mode, Couple Mode (7 packs, private custom questions, daily questions, compatibility) | Done |
| 4 Social: chat, reactions, friends, history, per-game stats, leaderboards (global/friends, per game), daily challenges | Done |
| 5 Production: health, cron cleanup, structured logs, indexes, rate limits, PWA, more security tests, deploy docs | Done |
| Premium tier / payments, voice chat | Not built. Your brief puts these in a later phase |

**Known limits**
- **Supabase mode is untested.** Everything was exercised end to end in local mode. The Supabase paths (Google/email/anonymous auth, Realtime broadcast, pooled `DATABASE_URL`) follow the documented APIs, but couldn't be run without project credentials. Polling every 5 s is the fallback. Test this first when you connect.
- Quick Play creates an instant room with defaults. There's no matchmaking with strangers yet.
- The quiz bank has 60 questions and the couple/WYR banks have 112 prompts, so long-time players will see repeats. Add more in `src/lib/content/banks.ts`, then run `npm run content`.
- Guess the Word accepts any letters of the right length. There's no dictionary check, so names and slang work, which suits couples.
- The server operator can read sealed answers (see the note on what a seal does not prove, above).
