-- =====================================================================
-- DuoPlay — 0001 schema
-- Works on Supabase Postgres and on embedded PGlite (local dev/tests).
-- All game writes go through SECURITY DEFINER functions in 0002 that are
-- callable ONLY by the server's privileged connection, never by browsers.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Compatibility shims (no-ops on Supabase, where these already exist)
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
end $$;

create schema if not exists auth;

do $$
begin
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'auth' and p.proname = 'uid'
  ) then
    execute $f$
      create function auth.uid() returns uuid language sql stable as $b$
        select coalesce(
          nullif(current_setting('request.jwt.claim.sub', true), ''),
          (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
        )::uuid
      $b$;
    $f$;
    -- only when we created the shim (local/tests); Supabase manages its own grants
    execute 'grant usage on schema auth to anon, authenticated';
  end if;
end $$;

-- Private schema: never exposed through the Supabase Data API.
create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. users  (id == auth.users.id on Supabase; local guests get their own)
-- ---------------------------------------------------------------------
create table public.users (
  id          uuid primary key,
  is_guest    boolean not null default true,
  email       text,
  created_at  timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- 2. player_profiles
create table public.player_profiles (
  user_id     uuid primary key references public.users(id),
  nickname    text not null check (char_length(nickname) between 2 and 20
                                   and nickname ~ '^[A-Za-z0-9 _.\-]+$'),
  avatar      text not null default 'nova' check (avatar ~ '^[a-z0-9\-]{2,20}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 3. game_rooms
create table public.game_rooms (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  invite_token  text not null unique check (char_length(invite_token) >= 32),
  host_id       uuid not null references public.users(id),
  status        text not null default 'open' check (status in ('open','playing','closed')),
  game_type     text not null check (game_type in ('number','color')),
  best_of       int  not null default 3 check (best_of in (1,3,5)),
  settings      jsonb not null default '{}'::jsonb,
  max_players   int  not null default 2 check (max_players = 2),
  expires_at    timestamptz not null default now() + interval '24 hours',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index game_rooms_host_idx on public.game_rooms(host_id, created_at desc);

-- 4. room_players
create table public.room_players (
  room_id       uuid not null references public.game_rooms(id),
  user_id       uuid not null references public.users(id),
  seat          int  not null check (seat in (1,2)),
  is_ready      boolean not null default false,
  joined_at     timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  primary key (room_id, user_id),
  unique (room_id, seat)
);
create index room_players_user_idx on public.room_players(user_id);

-- 5. game_sessions
create table public.game_sessions (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid not null references public.game_rooms(id),
  game_type     text not null check (game_type in ('number','color')),
  best_of       int  not null check (best_of in (1,3,5)),
  settings      jsonb not null,
  player1_id    uuid not null references public.users(id),
  player2_id    uuid not null references public.users(id),
  status        text not null default 'active' check (status in ('active','finished','abandoned')),
  current_round int  not null default 1,
  winner_id     uuid references public.users(id),
  created_at    timestamptz not null default now(),
  finished_at   timestamptz,
  check (player1_id <> player2_id)
);
create index game_sessions_room_idx on public.game_sessions(room_id, created_at desc);
create unique index game_sessions_one_active_per_room
  on public.game_sessions(room_id) where status = 'active';

-- 6. game_rounds
create table public.game_rounds (
  id               uuid primary key default gen_random_uuid(),
  session_id       uuid not null references public.game_sessions(id),
  round_number     int  not null check (round_number between 1 and 5),
  setter_id        uuid not null references public.users(id),
  guesser_id       uuid not null references public.users(id),
  status           text not null default 'setting' check (status in ('setting','guessing','finished')),
  max_attempts     int  not null check (max_attempts between 1 and 20),
  attempts_used    int  not null default 0,
  time_limit_sec   int  not null check (time_limit_sec between 15 and 600),
  setting_deadline timestamptz not null,
  guess_deadline   timestamptz,
  started_at       timestamptz not null default now(),
  locked_at        timestamptz,
  ended_at         timestamptz,
  outcome          text check (outcome in ('solved','failed','timeout','setter_timeout','forfeit')),
  winner_id        uuid references public.users(id),
  points_setter    int not null default 0,
  points_guesser   int not null default 0,
  unique (session_id, round_number),
  check (setter_id <> guesser_id),
  check (attempts_used between 0 and max_attempts)
);

-- 7. secret_commitments  (public part: the hash. The answer lives in private.*)
create table public.secret_commitments (
  id            uuid primary key default gen_random_uuid(),
  round_id      uuid not null references public.game_rounds(id),
  player_id     uuid not null references public.users(id),
  commitment    text not null check (commitment ~ '^[0-9a-f]{64}$'),
  algorithm     text not null default 'sha256' check (algorithm = 'sha256'),
  scheme        text not null default 'duoplay-commit-v1',
  locked_at     timestamptz not null default now(),
  revealed      boolean not null default false,
  revealed_at   timestamptz,
  unique (round_id, player_id)          -- one commitment per player per round
);

-- private: the actual secret + salt. No API role can ever read it.
create table private.secret_answers (
  round_id      uuid not null references public.game_rounds(id),
  player_id     uuid not null references public.users(id),
  answer        text not null check (answer !~ '[\n\r]' and char_length(answer) <= 64),
  salt          text not null check (salt ~ '^[0-9a-f]{64}$'),
  created_at    timestamptz not null default now(),
  primary key (round_id, player_id)
);

-- 8. game_moves
create table public.game_moves (
  id              uuid primary key default gen_random_uuid(),
  round_id        uuid not null references public.game_rounds(id),
  player_id       uuid not null references public.users(id),
  client_move_id  uuid not null,
  move_number     int  not null check (move_number >= 1),
  guess           text not null check (char_length(guess) <= 64),
  result          jsonb not null,
  created_at      timestamptz not null default now(),
  unique (round_id, client_move_id),
  unique (round_id, move_number)
);
create index game_moves_round_idx on public.game_moves(round_id, move_number);

-- 9. game_results  (write-once)
create table public.game_results (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null unique references public.game_sessions(id),
  winner_id      uuid references public.users(id),
  player1_id     uuid not null references public.users(id),
  player2_id     uuid not null references public.users(id),
  player1_rounds int  not null,
  player2_rounds int  not null,
  player1_points int  not null,
  player2_points int  not null,
  finish_reason  text not null check (finish_reason in ('completed','forfeit')),
  created_at     timestamptz not null default now()
);
create index game_results_p1_idx on public.game_results(player1_id, created_at desc);
create index game_results_p2_idx on public.game_results(player2_id, created_at desc);

-- 10. player_statistics
create table public.player_statistics (
  user_id        uuid primary key references public.users(id),
  games_played   int not null default 0,
  wins           int not null default 0,
  losses         int not null default 0,
  draws          int not null default 0,
  rounds_won     int not null default 0,
  total_points   int not null default 0,
  updated_at     timestamptz not null default now()
);

-- 11. friendships  (Phase 4 — table ready)
create table public.friendships (
  user_id     uuid not null references public.users(id),
  friend_id   uuid not null references public.users(id),
  status      text not null default 'pending' check (status in ('pending','accepted','blocked')),
  created_at  timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

-- 12. chat_messages  (Phase 4 — table ready)
create table public.chat_messages (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.game_rooms(id),
  user_id     uuid not null references public.users(id),
  body        text not null check (char_length(body) between 1 and 500),
  created_at  timestamptz not null default now()
);
create index chat_messages_room_idx on public.chat_messages(room_id, created_at);

-- 13. game_audit_logs  (append-only, never contains secrets)
create table public.game_audit_logs (
  id          bigint generated always as identity primary key,
  room_id     uuid references public.game_rooms(id),
  session_id  uuid references public.game_sessions(id),
  round_id    uuid references public.game_rounds(id),
  actor_id    uuid references public.users(id),
  event       text not null,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index game_audit_logs_room_idx on public.game_audit_logs(room_id, created_at);

-- 14. daily_challenges  (Phase 4 — table ready)
create table public.daily_challenges (
  id              uuid primary key default gen_random_uuid(),
  challenge_date  date not null unique,
  game_type       text not null,
  title           text not null,
  settings        jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);

-- Rate-limit ledger (private)
create table private.rate_events (
  id          bigint generated always as identity primary key,
  user_id     uuid not null,
  action      text not null,
  created_at  timestamptz not null default now()
);
create index rate_events_lookup_idx on private.rate_events(user_id, action, created_at desc);

-- =====================================================================
-- Immutability triggers — enforced in the database itself, so even a
-- buggy server route or a leaked service key cannot rewrite history.
-- =====================================================================
create function private.forbid_change() returns trigger language plpgsql as $$
begin
  raise exception 'DP:IMMUTABLE:% rows cannot be %', tg_table_name, lower(tg_op);
end $$;

create function private.guard_commitment_update() returns trigger language plpgsql as $$
begin
  if new.commitment  is distinct from old.commitment
  or new.player_id   is distinct from old.player_id
  or new.round_id    is distinct from old.round_id
  or new.locked_at   is distinct from old.locked_at
  or new.algorithm   is distinct from old.algorithm
  or new.scheme      is distinct from old.scheme
  or (old.revealed and not new.revealed) then
    raise exception 'DP:ALREADY_LOCKED:commitment is immutable once locked';
  end if;
  return new;
end $$;

create trigger secret_commitments_no_update before update on public.secret_commitments
  for each row execute function private.guard_commitment_update();
create trigger secret_commitments_no_delete before delete on public.secret_commitments
  for each row execute function private.forbid_change();
create trigger secret_answers_immutable before update or delete on private.secret_answers
  for each row execute function private.forbid_change();
create trigger game_moves_immutable before update or delete on public.game_moves
  for each row execute function private.forbid_change();
create trigger game_results_immutable before update or delete on public.game_results
  for each row execute function private.forbid_change();
create trigger audit_logs_immutable before update or delete on public.game_audit_logs
  for each row execute function private.forbid_change();

-- =====================================================================
-- Row Level Security — defence in depth for anyone holding the anon key.
-- Browsers never need direct table access; the app reads through the
-- server. These policies make direct PostgREST access safe regardless.
-- =====================================================================
create function private.is_room_member(p_room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.room_players
                 where room_id = p_room and user_id = auth.uid());
$$;
create function private.is_session_member(p_session uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.game_sessions
                 where id = p_session and auth.uid() in (player1_id, player2_id));
$$;
create function private.is_round_member(p_round uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.game_rounds
                 where id = p_round and auth.uid() in (setter_id, guesser_id));
$$;
create function private.round_finished(p_round uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.game_rounds where id = p_round and status = 'finished');
$$;
grant usage on schema private to authenticated;  -- only to resolve the helpers above
grant execute on function private.is_room_member(uuid), private.is_session_member(uuid),
  private.is_round_member(uuid), private.round_finished(uuid) to authenticated;

alter table public.users              enable row level security;
alter table public.player_profiles    enable row level security;
alter table public.game_rooms         enable row level security;
alter table public.room_players       enable row level security;
alter table public.game_sessions      enable row level security;
alter table public.game_rounds        enable row level security;
alter table public.secret_commitments enable row level security;
alter table public.game_moves         enable row level security;
alter table public.game_results       enable row level security;
alter table public.player_statistics  enable row level security;
alter table public.friendships        enable row level security;
alter table public.chat_messages      enable row level security;
alter table public.game_audit_logs    enable row level security;
alter table public.daily_challenges   enable row level security;

-- Writes: nobody but the server. Revoke DML from API roles outright.
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;
grant select on public.daily_challenges to anon;

create policy users_self on public.users for select to authenticated
  using (id = auth.uid());
create policy profiles_read on public.player_profiles for select to authenticated
  using (true);
create policy rooms_member on public.game_rooms for select to authenticated
  using (private.is_room_member(id));
create policy room_players_member on public.room_players for select to authenticated
  using (private.is_room_member(room_id));
create policy sessions_member on public.game_sessions for select to authenticated
  using (private.is_session_member(id));
create policy rounds_member on public.game_rounds for select to authenticated
  using (private.is_round_member(id));
create policy commitments_member on public.secret_commitments for select to authenticated
  using (private.is_round_member(round_id));
-- Guesses: the guesser sees their own; the setter only after the round ends.
create policy moves_visibility on public.game_moves for select to authenticated
  using (player_id = auth.uid()
         or (private.is_round_member(round_id) and private.round_finished(round_id)));
create policy results_member on public.game_results for select to authenticated
  using (auth.uid() in (player1_id, player2_id));
create policy stats_read on public.player_statistics for select to authenticated
  using (true);
create policy friendships_self on public.friendships for select to authenticated
  using (auth.uid() in (user_id, friend_id));
create policy chat_member on public.chat_messages for select to authenticated
  using (private.is_room_member(room_id));
create policy audit_member on public.game_audit_logs for select to authenticated
  using (room_id is not null and private.is_room_member(room_id));
create policy daily_read on public.daily_challenges for select to anon, authenticated
  using (true);
