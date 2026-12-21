-- =====================================================================
-- DuoPlay — 0002 game engine (authoritative, transactional)
--
-- Every state change happens inside one of these functions. Each call is
-- a single transaction; rows are locked with SELECT ... FOR UPDATE so two
-- concurrent requests can never both "win" a race (e.g. double-lock,
-- double-guess, joining a full room).
--
-- Identity (p_user) is ALWAYS supplied by the server from the verified
-- session — never from the request body. These functions are not
-- executable by anon/authenticated, so browsers cannot call them.
--
-- Errors are raised as  'DP:<CODE>:<message>'  and mapped to HTTP codes.
-- =====================================================================

create function private.err(p_code text, p_msg text default '') returns void
language plpgsql as $$
begin
  raise exception 'DP:%:%', p_code, p_msg;
end $$;

-- ---------------------------------------------------------------------
-- Commitment scheme  duoplay-commit-v1
--   preimage = "duoplay-commit-v1\n" || round_id || "\n" || player_id || "\n"
--              || game_type || "\n" || answer || "\n" || salt_hex
--   commitment = lowercase hex SHA-256 of the UTF-8 preimage
-- Fields never contain "\n" (enforced), so the encoding is unambiguous.
-- The same function exists in TypeScript (src/lib/crypto/commitment.ts) so
-- browsers can independently recompute it with Web Crypto.
-- ---------------------------------------------------------------------
create function private.commit_preimage(p_round uuid, p_player uuid, p_game text,
                                        p_answer text, p_salt text) returns text
language sql immutable as $$
  select 'duoplay-commit-v1' || E'\n' || lower(p_round::text) || E'\n' || lower(p_player::text)
         || E'\n' || p_game || E'\n' || p_answer || E'\n' || p_salt
$$;

create function private.commit_hash(p_round uuid, p_player uuid, p_game text,
                                    p_answer text, p_salt text) returns text
language sql immutable as $$
  select encode(sha256(convert_to(private.commit_preimage(p_round, p_player, p_game, p_answer, p_salt), 'UTF8')), 'hex')
$$;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create function private.audit(p_room uuid, p_session uuid, p_round uuid, p_actor uuid,
                              p_event text, p_details jsonb default '{}'::jsonb) returns void
language sql as $$
  insert into public.game_audit_logs(room_id, session_id, round_id, actor_id, event, details)
  values (p_room, p_session, p_round, p_actor, p_event, coalesce(p_details, '{}'::jsonb));
$$;

-- Database-backed rate limiter: works across every serverless instance.
create function private.rate_check(p_user uuid, p_action text, p_max int,
                                   p_window interval, p_min_gap interval default null) returns void
language plpgsql as $$
begin
  if p_min_gap is not null and exists (
    select 1 from private.rate_events
    where user_id = p_user and action = p_action and created_at > clock_timestamp() - p_min_gap
  ) then
    perform private.err('RATE_LIMITED', 'Slow down — too many requests');
  end if;
  if (select count(*) from private.rate_events
      where user_id = p_user and action = p_action and created_at > clock_timestamp() - p_window) >= p_max then
    perform private.err('RATE_LIMITED', 'Too many requests, try again later');
  end if;
  insert into private.rate_events(user_id, action, created_at) values (p_user, p_action, clock_timestamp());
end $$;

-- Validate + fill defaults for room settings. Server validates with Zod too;
-- this is the authoritative copy.
create function private.normalize_settings(p_game text, p_s jsonb) returns jsonb
language plpgsql as $$
declare
  s jsonb := coalesce(p_s, '{}'::jsonb);
  v_min int; v_max int; v_attempts int; v_time int; v_set int; v_recon int;
  v_diff text; v_threshold numeric; v_hints boolean;
begin
  begin
    v_time  := coalesce((s->>'time_limit_sec')::int, case when p_game = 'color' then 120 else 90 end);
    v_set   := coalesce((s->>'setting_time_sec')::int, 120);
    v_recon := coalesce((s->>'reconnect_sec')::int, 60);
    if p_game = 'number' then
      v_min := coalesce((s->>'min')::int, 1);
      v_max := coalesce((s->>'max')::int, 100);
      v_attempts := coalesce((s->>'attempts')::int, 7);
    elsif p_game = 'color' then
      v_diff := coalesce(s->>'difficulty', 'medium');
      if v_diff not in ('easy','medium','hard') then raise exception 'bad difficulty'; end if;
      v_threshold := case v_diff when 'easy' then 85 when 'medium' then 92 else 96 end;
      v_hints := v_diff <> 'hard';
      v_attempts := coalesce((s->>'attempts')::int, case v_diff when 'easy' then 8 when 'medium' then 7 else 6 end);
    else
      raise exception 'bad game';
    end if;
  exception when others then
    perform private.err('INVALID_SETTINGS', 'Settings are malformed');
  end;

  if v_time not between 15 and 600 or v_set not between 15 and 600 or v_recon not between 15 and 600
     or v_attempts not between 1 and 20 then
    perform private.err('INVALID_SETTINGS', 'Settings out of range');
  end if;

  if p_game = 'number' then
    if v_min < -1000000 or v_max > 1000000 or v_max - v_min < 9 then
      perform private.err('INVALID_SETTINGS', 'Range must span at least 10 numbers within ±1,000,000');
    end if;
    return jsonb_build_object('min', v_min, 'max', v_max, 'attempts', v_attempts,
      'time_limit_sec', v_time, 'setting_time_sec', v_set, 'reconnect_sec', v_recon);
  end if;
  return jsonb_build_object('difficulty', v_diff, 'threshold', v_threshold, 'hints', v_hints,
    'attempts', v_attempts, 'time_limit_sec', v_time, 'setting_time_sec', v_set, 'reconnect_sec', v_recon);
end $$;

create function private.validate_answer(p_game text, p_settings jsonb, p_value text, p_code text) returns text
language plpgsql as $$
begin
  if p_game = 'number' then
    if p_value !~ '^-?[0-9]{1,7}$'
       or p_value::int not between (p_settings->>'min')::int and (p_settings->>'max')::int then
      perform private.err(p_code, format('Pick a whole number from %s to %s', p_settings->>'min', p_settings->>'max'));
    end if;
    return (p_value::int)::text;          -- canonical: no leading zeros / plus signs
  elsif p_game = 'color' then
    if lower(p_value) !~ '^#[0-9a-f]{6}$' then
      perform private.err(p_code, 'Colour must be a hex value like #8b5cf6');
    end if;
    return lower(p_value);
  end if;
  perform private.err(p_code, 'Unknown game');
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------
create function private.ensure_user(p_user uuid, p_is_guest boolean, p_email text,
                                    p_nickname text, p_avatar text) returns jsonb
language plpgsql as $$
begin
  insert into public.users(id, is_guest, email) values (p_user, p_is_guest, p_email)
  on conflict (id) do update set last_seen_at = now(),
     is_guest = excluded.is_guest, email = coalesce(excluded.email, public.users.email);
  if p_nickname is not null then
    insert into public.player_profiles(user_id, nickname, avatar)
    values (p_user, p_nickname, coalesce(p_avatar, 'nova'))
    on conflict (user_id) do nothing;
  end if;
  insert into public.player_statistics(user_id) values (p_user) on conflict do nothing;
  return jsonb_build_object('user_id', p_user);
end $$;

create function private.update_profile(p_user uuid, p_nickname text, p_avatar text) returns jsonb
language plpgsql as $$
begin
  insert into public.player_profiles(user_id, nickname, avatar) values (p_user, p_nickname, p_avatar)
  on conflict (user_id) do update set nickname = excluded.nickname, avatar = excluded.avatar, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- Rooms
-- ---------------------------------------------------------------------
create function private.create_room(p_user uuid, p_code text, p_token text, p_game text,
                                    p_best_of int, p_settings jsonb) returns jsonb
language plpgsql as $$
declare v_room uuid; v_settings jsonb;
begin
  if not exists (select 1 from public.player_profiles where user_id = p_user) then
    perform private.err('PROFILE_REQUIRED', 'Choose a nickname first');
  end if;
  perform private.rate_check(p_user, 'create_room', 10, interval '1 hour');
  if p_best_of not in (1,3,5) then perform private.err('INVALID_SETTINGS', 'Best of 1, 3 or 5'); end if;
  v_settings := private.normalize_settings(p_game, p_settings);

  insert into public.game_rooms(code, invite_token, host_id, game_type, best_of, settings)
  values (p_code, p_token, p_user, p_game, p_best_of, v_settings) returning id into v_room;
  insert into public.room_players(room_id, user_id, seat) values (v_room, p_user, 1);
  perform private.audit(v_room, null, null, p_user, 'room_created',
                        jsonb_build_object('game', p_game, 'best_of', p_best_of));
  return jsonb_build_object('room_id', v_room, 'code', p_code);
end $$;

-- Returns {ok:false,error} for "not found" instead of raising, so the
-- rate-limit ledger entry is kept — this throttles room-code guessing.
create function private.join_room(p_user uuid, p_code text, p_token text) returns jsonb
language plpgsql as $$
declare r public.game_rooms; v_count int; v_seat int;
begin
  if not exists (select 1 from public.player_profiles where user_id = p_user) then
    perform private.err('PROFILE_REQUIRED', 'Choose a nickname first');
  end if;

  if p_token is not null then
    select * into r from public.game_rooms where invite_token = p_token for update;
  else
    select * into r from public.game_rooms where code = upper(p_code) for update;
  end if;

  if r.id is not null and exists (select 1 from public.room_players where room_id = r.id and user_id = p_user) then
    update public.room_players set last_seen_at = now() where room_id = r.id and user_id = p_user;
    perform private.audit(r.id, null, null, p_user, 'player_reconnected');
    return jsonb_build_object('ok', true, 'room_id', r.id, 'code', r.code, 'rejoined', true);
  end if;

  perform private.rate_check(p_user, 'join_room', 20, interval '10 minutes');
  if r.id is null then
    return jsonb_build_object('ok', false, 'error', 'ROOM_NOT_FOUND');
  end if;
  if r.status = 'closed' or r.expires_at < now() then
    perform private.err('ROOM_EXPIRED', 'This room has expired');
  end if;

  select count(*) into v_count from public.room_players where room_id = r.id;
  if v_count >= r.max_players or r.status = 'playing' then
    perform private.err('ROOM_FULL', 'This room already has two players');
  end if;

  select s into v_seat from generate_series(1,2) s
  where s not in (select seat from public.room_players where room_id = r.id) order by s limit 1;
  insert into public.room_players(room_id, user_id, seat) values (r.id, p_user, v_seat);
  update public.game_rooms set updated_at = now() where id = r.id;
  perform private.audit(r.id, null, null, p_user, 'player_joined', jsonb_build_object('seat', v_seat));
  return jsonb_build_object('ok', true, 'room_id', r.id, 'code', r.code, 'rejoined', false);
end $$;

create function private.require_member(p_user uuid, p_room uuid) returns public.room_players
language plpgsql as $$
declare rp public.room_players;
begin
  select * into rp from public.room_players where room_id = p_room and user_id = p_user;
  if rp.room_id is null then perform private.err('NOT_A_MEMBER', 'You are not in this room'); end if;
  return rp;
end $$;

create function private.update_room(p_user uuid, p_room uuid, p_game text, p_best_of int,
                                    p_settings jsonb) returns jsonb
language plpgsql as $$
declare r public.game_rooms;
begin
  select * into r from public.game_rooms where id = p_room for update;
  perform private.require_member(p_user, p_room);
  if r.host_id <> p_user then perform private.err('HOST_ONLY', 'Only the host can change settings'); end if;
  if r.status <> 'open' then perform private.err('INVALID_STATE', 'Game already in progress'); end if;
  if p_best_of not in (1,3,5) then perform private.err('INVALID_SETTINGS', 'Best of 1, 3 or 5'); end if;
  update public.game_rooms set game_type = p_game, best_of = p_best_of,
         settings = private.normalize_settings(p_game, p_settings), updated_at = now()
   where id = p_room;
  update public.room_players set is_ready = false where room_id = p_room;
  perform private.audit(p_room, null, null, p_user, 'room_settings_changed',
                        jsonb_build_object('game', p_game, 'best_of', p_best_of));
  return jsonb_build_object('ok', true);
end $$;

create function private.set_ready(p_user uuid, p_room uuid, p_ready boolean) returns jsonb
language plpgsql as $$
declare r public.game_rooms;
begin
  select * into r from public.game_rooms where id = p_room for update;
  perform private.require_member(p_user, p_room);
  if r.status <> 'open' then perform private.err('INVALID_STATE', 'Game already in progress'); end if;
  update public.room_players set is_ready = p_ready, last_seen_at = now()
   where room_id = p_room and user_id = p_user;
  return jsonb_build_object('ok', true);
end $$;

create function private.heartbeat(p_user uuid, p_room uuid) returns jsonb
language plpgsql as $$
declare rp public.room_players;
begin
  rp := private.require_member(p_user, p_room);
  if rp.last_seen_at < now() - interval '20 seconds' then
    perform private.audit(p_room, null, null, p_user, 'player_reconnected',
      jsonb_build_object('away_sec', extract(epoch from now() - rp.last_seen_at)::int));
  end if;
  update public.room_players set last_seen_at = now() where room_id = p_room and user_id = p_user;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- Rounds & sessions
-- ---------------------------------------------------------------------
create function private.new_round(p_session uuid, p_n int) returns uuid
language plpgsql as $$
declare s public.game_sessions; v_round uuid; v_setter uuid; v_guesser uuid;
begin
  select * into s from public.game_sessions where id = p_session;
  -- Roles alternate every round: odd rounds player1 sets, even rounds player2 sets.
  if p_n % 2 = 1 then v_setter := s.player1_id; v_guesser := s.player2_id;
  else v_setter := s.player2_id; v_guesser := s.player1_id; end if;

  insert into public.game_rounds(session_id, round_number, setter_id, guesser_id, max_attempts,
                                 time_limit_sec, setting_deadline)
  values (p_session, p_n, v_setter, v_guesser, (s.settings->>'attempts')::int,
          (s.settings->>'time_limit_sec')::int,
          now() + make_interval(secs => (s.settings->>'setting_time_sec')::int))
  returning id into v_round;
  update public.game_sessions set current_round = p_n where id = p_session;
  perform private.audit(s.room_id, p_session, v_round, null, 'round_started',
    jsonb_build_object('round', p_n, 'setter', v_setter, 'guesser', v_guesser));
  return v_round;
end $$;

create function private.start_game(p_user uuid, p_room uuid) returns jsonb
language plpgsql as $$
declare r public.game_rooms; p1 uuid; p2 uuid; v_session uuid; v_ready int;
begin
  select * into r from public.game_rooms where id = p_room for update;
  perform private.require_member(p_user, p_room);
  if r.host_id <> p_user then perform private.err('HOST_ONLY', 'Only the host can start'); end if;
  if r.status <> 'open' then perform private.err('INVALID_STATE', 'Game already in progress'); end if;
  select user_id into p1 from public.room_players where room_id = p_room and seat = 1;
  select user_id into p2 from public.room_players where room_id = p_room and seat = 2;
  if p1 is null or p2 is null then perform private.err('NEED_TWO_PLAYERS', 'Waiting for a second player'); end if;
  select count(*) into v_ready from public.room_players where room_id = p_room and is_ready;
  if v_ready < 2 then perform private.err('NOT_READY', 'Both players must be ready'); end if;

  insert into public.game_sessions(room_id, game_type, best_of, settings, player1_id, player2_id)
  values (p_room, r.game_type, r.best_of, r.settings, p1, p2) returning id into v_session;
  update public.game_rooms set status = 'playing', updated_at = now() where id = p_room;
  perform private.audit(p_room, v_session, null, p_user, 'game_started',
    jsonb_build_object('game', r.game_type, 'best_of', r.best_of));
  perform private.new_round(v_session, 1);
  return jsonb_build_object('ok', true, 'session_id', v_session);
end $$;

create function private.finish_session(p_session uuid, p_reason text, p_forced_winner uuid default null) returns void
language plpgsql as $$
declare s public.game_sessions; w1 int; w2 int; pt1 int; pt2 int; v_winner uuid;
begin
  select * into s from public.game_sessions where id = p_session for update;
  if s.status <> 'active' then return; end if;

  select count(*) filter (where winner_id = s.player1_id), count(*) filter (where winner_id = s.player2_id),
         coalesce(sum(case when setter_id = s.player1_id then points_setter else points_guesser end), 0),
         coalesce(sum(case when setter_id = s.player2_id then points_setter else points_guesser end), 0)
    into w1, w2, pt1, pt2
    from public.game_rounds where session_id = p_session and status = 'finished';

  v_winner := coalesce(p_forced_winner,
    case when w1 > w2 then s.player1_id when w2 > w1 then s.player2_id
         when pt1 > pt2 then s.player1_id when pt2 > pt1 then s.player2_id end);

  update public.game_sessions set status = case when p_reason = 'forfeit' then 'abandoned' else 'finished' end,
         winner_id = v_winner, finished_at = now() where id = p_session;

  insert into public.game_results(session_id, winner_id, player1_id, player2_id, player1_rounds,
       player2_rounds, player1_points, player2_points, finish_reason)
  values (p_session, v_winner, s.player1_id, s.player2_id, w1, w2, pt1, pt2, p_reason);

  update public.player_statistics ps set
    games_played = games_played + 1,
    wins   = wins   + coalesce(v_winner = ps.user_id, false)::int,
    losses = losses + (v_winner is not null and v_winner <> ps.user_id)::int,
    draws  = draws  + (v_winner is null)::int,
    rounds_won   = rounds_won + case when ps.user_id = s.player1_id then w1 else w2 end,
    total_points = total_points + case when ps.user_id = s.player1_id then pt1 else pt2 end,
    updated_at = now()
  where ps.user_id in (s.player1_id, s.player2_id);

  update public.game_rooms set status = 'open', updated_at = now() where id = s.room_id;
  update public.room_players set is_ready = false where room_id = s.room_id;
  perform private.audit(s.room_id, p_session, null, null, 'game_finished',
    jsonb_build_object('winner', v_winner, 'reason', p_reason, 'rounds', jsonb_build_array(w1, w2)));
end $$;

create function private.finish_round(p_round uuid, p_outcome text, p_forced_winner uuid default null) returns void
language plpgsql as $$
declare rd public.game_rounds; s public.game_sessions; v_winner uuid; v_ps int := 0; v_pg int := 0;
        w1 int; w2 int; v_need int;
begin
  select * into rd from public.game_rounds where id = p_round for update;
  if rd.status = 'finished' then return; end if;
  select * into s from public.game_sessions where id = rd.session_id;

  if p_outcome = 'solved' then
    v_winner := rd.guesser_id;
    v_pg := 100 + 20 * (rd.max_attempts - rd.attempts_used);
    v_ps := 10 * greatest(rd.attempts_used - 1, 0);
  elsif p_outcome in ('failed','timeout') then
    v_winner := rd.setter_id; v_ps := 100;
  elsif p_outcome = 'setter_timeout' then
    v_winner := rd.guesser_id; v_pg := 100;
  else
    v_winner := p_forced_winner;
  end if;

  update public.game_rounds set status = 'finished', ended_at = now(), outcome = p_outcome,
         winner_id = v_winner, points_setter = v_ps, points_guesser = v_pg
   where id = p_round;
  update public.secret_commitments set revealed = true, revealed_at = now()
   where round_id = p_round and not revealed;
  perform private.audit(s.room_id, s.id, p_round, null, 'round_completed',
    jsonb_build_object('outcome', p_outcome, 'winner', v_winner, 'attempts_used', rd.attempts_used));

  if p_outcome = 'forfeit' then return; end if;   -- caller finishes the session

  select count(*) filter (where winner_id = s.player1_id), count(*) filter (where winner_id = s.player2_id)
    into w1, w2 from public.game_rounds where session_id = s.id and status = 'finished';
  v_need := s.best_of / 2 + 1;
  if w1 >= v_need or w2 >= v_need or rd.round_number >= s.best_of then
    perform private.finish_session(s.id, 'completed');
  else
    perform private.new_round(s.id, rd.round_number + 1);
  end if;
end $$;

-- Lazily resolves expired timers. Called before every read and action.
create function private.tick_room(p_room uuid) returns boolean
language plpgsql as $$
declare rd public.game_rounds;
begin
  select gr.* into rd from public.game_rounds gr
    join public.game_sessions gs on gs.id = gr.session_id
   where gs.room_id = p_room and gs.status = 'active' and gr.status <> 'finished'
   order by gr.round_number desc limit 1 for update of gr;
  if rd.id is null then return false; end if;
  if rd.status = 'setting' and now() > rd.setting_deadline then
    perform private.finish_round(rd.id, 'setter_timeout'); return true;
  elsif rd.status = 'guessing' and now() > rd.guess_deadline then
    perform private.finish_round(rd.id, 'timeout'); return true;
  end if;
  return false;
end $$;

-- ---------------------------------------------------------------------
-- The immutable lock
-- ---------------------------------------------------------------------
create function private.lock_secret(p_user uuid, p_round uuid, p_answer text, p_salt text) returns jsonb
language plpgsql as $$
declare rd public.game_rounds; s public.game_sessions; v_answer text; v_hash text; v_now timestamptz := now();
begin
  select * into rd from public.game_rounds where id = p_round for update;
  if rd.id is null then perform private.err('ROUND_NOT_FOUND', 'Round not found'); end if;
  select * into s from public.game_sessions where id = rd.session_id;
  if p_user not in (rd.setter_id, rd.guesser_id) then
    perform private.err('NOT_A_PLAYER', 'You are not playing this round');
  end if;
  -- Checked before anything else: once locked, nothing can replace it.
  if exists (select 1 from public.secret_commitments where round_id = p_round and player_id = p_user) then
    perform private.err('ALREADY_LOCKED', 'Your answer is locked and can never be changed');
  end if;
  if p_user <> rd.setter_id then perform private.err('NOT_YOUR_TURN', 'Your opponent picks the secret this round'); end if;
  if rd.status <> 'setting' then perform private.err('INVALID_STATE', 'Round is not accepting answers'); end if;
  if v_now > rd.setting_deadline then perform private.err('LOCK_EXPIRED', 'Time to lock ran out'); end if;
  if p_salt !~ '^[0-9a-f]{64}$' then perform private.err('INVALID_SALT', 'Bad salt'); end if;

  v_answer := private.validate_answer(s.game_type, s.settings, p_answer, 'INVALID_ANSWER');
  v_hash := private.commit_hash(p_round, p_user, s.game_type, v_answer, p_salt);

  insert into private.secret_answers(round_id, player_id, answer, salt) values (p_round, p_user, v_answer, p_salt);
  insert into public.secret_commitments(round_id, player_id, commitment, locked_at)
  values (p_round, p_user, v_hash, v_now);
  -- Guessing opens in the SAME transaction the commitment is written,
  -- so the commitment always exists before the opponent can guess.
  update public.game_rounds set status = 'guessing', locked_at = v_now,
         guess_deadline = v_now + make_interval(secs => rd.time_limit_sec)
   where id = p_round;
  perform private.audit(s.room_id, s.id, p_round, p_user, 'answer_locked',
    jsonb_build_object('commitment', v_hash, 'scheme', 'duoplay-commit-v1'));
  return jsonb_build_object('ok', true, 'commitment', v_hash, 'locked_at', v_now);
end $$;

-- ---------------------------------------------------------------------
-- Guess evaluation happens INSIDE the database: the secret never leaves
-- Postgres until the round is over.
-- ---------------------------------------------------------------------
create function private.evaluate(p_game text, p_settings jsonb, p_secret text, p_guess text) returns jsonb
language plpgsql as $$
declare g int; sv int; sr int; sg int; sb int; gr int; gg int; gb int; d numeric; sim numeric;
        v_hints jsonb := null;
begin
  if p_game = 'number' then
    g := p_guess::int; sv := p_secret::int;
    return jsonb_build_object('hint', case when g < sv then 'too_low' when g > sv then 'too_high' else 'correct' end,
                              'solved', g = sv);
  end if;
  sr := ('x' || substr(p_secret, 2, 2))::bit(8)::int; sg := ('x' || substr(p_secret, 4, 2))::bit(8)::int;
  sb := ('x' || substr(p_secret, 6, 2))::bit(8)::int;
  gr := ('x' || substr(p_guess, 2, 2))::bit(8)::int;  gg := ('x' || substr(p_guess, 4, 2))::bit(8)::int;
  gb := ('x' || substr(p_guess, 6, 2))::bit(8)::int;
  d := sqrt(((sr-gr)^2 + (sg-gg)^2 + (sb-gb)^2)::numeric);
  sim := round((1 - d / 441.6729559300637) * 100, 1);
  if (p_settings->>'hints')::boolean then
    v_hints := jsonb_build_object(
      'r', case when sr - gr > 16 then 'up' when gr - sr > 16 then 'down' else 'ok' end,
      'g', case when sg - gg > 16 then 'up' when gg - sg > 16 then 'down' else 'ok' end,
      'b', case when sb - gb > 16 then 'up' when gb - sb > 16 then 'down' else 'ok' end);
  end if;
  return jsonb_build_object('similarity', sim, 'distance', round(d, 1),
    'solved', sim >= (p_settings->>'threshold')::numeric or d = 0, 'channels', v_hints);
end $$;

create function private.submit_guess(p_user uuid, p_round uuid, p_move uuid, p_guess text) returns jsonb
language plpgsql as $$
declare rd public.game_rounds; s public.game_sessions; v_guess text; v_secret text; v_result jsonb; v_n int;
begin
  select * into rd from public.game_rounds where id = p_round for update;
  if rd.id is null then perform private.err('ROUND_NOT_FOUND', 'Round not found'); end if;
  select * into s from public.game_sessions where id = rd.session_id;
  if p_user not in (rd.setter_id, rd.guesser_id) then
    perform private.err('NOT_A_PLAYER', 'You are not playing this round');
  end if;
  if p_user <> rd.guesser_id then perform private.err('NOT_YOUR_TURN', 'You set the secret — your opponent guesses'); end if;
  if exists (select 1 from public.game_moves where round_id = p_round and client_move_id = p_move) then
    perform private.err('DUPLICATE_MOVE', 'This guess was already submitted');
  end if;
  if rd.status = 'setting' then perform private.err('NOT_LOCKED', 'Wait for the secret to be locked'); end if;
  if rd.status <> 'guessing' then perform private.err('INVALID_STATE', 'Round is over'); end if;
  if now() > rd.guess_deadline then perform private.err('GUESS_EXPIRED', 'Time is up'); end if;
  if rd.attempts_used >= rd.max_attempts then perform private.err('NO_ATTEMPTS_LEFT', 'No attempts left'); end if;
  perform private.rate_check(p_user, 'guess', 40, interval '1 minute', interval '250 milliseconds');

  v_guess := private.validate_answer(s.game_type, s.settings, p_guess, 'INVALID_GUESS');
  select answer into v_secret from private.secret_answers where round_id = p_round and player_id = rd.setter_id;
  v_result := private.evaluate(s.game_type, s.settings, v_secret, v_guess);
  v_n := rd.attempts_used + 1;

  insert into public.game_moves(round_id, player_id, client_move_id, move_number, guess, result)
  values (p_round, p_user, p_move, v_n, v_guess, v_result);
  update public.game_rounds set attempts_used = v_n where id = p_round;
  perform private.audit(s.room_id, s.id, p_round, p_user, 'guess_submitted', jsonb_build_object('move', v_n));

  if (v_result->>'solved')::boolean then
    perform private.finish_round(p_round, 'solved');
  elsif v_n >= rd.max_attempts then
    perform private.finish_round(p_round, 'failed');
  end if;
  return jsonb_build_object('ok', true, 'move_number', v_n, 'result', v_result,
                            'attempts_left', rd.max_attempts - v_n);
end $$;

-- ---------------------------------------------------------------------
-- Disconnects & leaving
-- ---------------------------------------------------------------------
create function private.forfeit_active(p_room uuid, p_winner uuid) returns void
language plpgsql as $$
declare s public.game_sessions; rd public.game_rounds;
begin
  select * into s from public.game_sessions where room_id = p_room and status = 'active' for update;
  if s.id is null then return; end if;
  select * into rd from public.game_rounds where session_id = s.id and status <> 'finished';
  if rd.id is not null then perform private.finish_round(rd.id, 'forfeit', p_winner); end if;
  perform private.finish_session(s.id, 'forfeit', p_winner);
end $$;

create function private.claim_forfeit(p_user uuid, p_room uuid) returns jsonb
language plpgsql as $$
declare s public.game_sessions; v_other public.room_players;
begin
  perform 1 from public.game_rooms where id = p_room for update;
  perform private.require_member(p_user, p_room);
  select * into s from public.game_sessions where room_id = p_room and status = 'active';
  if s.id is null then perform private.err('INVALID_STATE', 'No game in progress'); end if;
  select * into v_other from public.room_players where room_id = p_room and user_id <> p_user;
  if v_other.user_id is not null
     and v_other.last_seen_at > now() - make_interval(secs => (s.settings->>'reconnect_sec')::int) then
    perform private.err('OPPONENT_CONNECTED', 'Your opponent is still within the reconnection window');
  end if;
  perform private.audit(p_room, s.id, null, p_user, 'forfeit_claimed');
  perform private.forfeit_active(p_room, p_user);
  return jsonb_build_object('ok', true);
end $$;

create function private.leave_room(p_user uuid, p_room uuid) returns jsonb
language plpgsql as $$
declare r public.game_rooms; v_other uuid;
begin
  select * into r from public.game_rooms where id = p_room for update;
  perform private.require_member(p_user, p_room);
  select user_id into v_other from public.room_players where room_id = p_room and user_id <> p_user;
  if r.status = 'playing' and v_other is not null then
    perform private.forfeit_active(p_room, v_other);
  end if;
  delete from public.room_players where room_id = p_room and user_id = p_user;
  if v_other is null then
    update public.game_rooms set status = 'closed', updated_at = now() where id = p_room;
  else
    update public.game_rooms set host_id = v_other, status = 'open', updated_at = now() where id = p_room;
    update public.room_players set is_ready = false where room_id = p_room;
  end if;
  perform private.audit(p_room, null, null, p_user, 'player_left');
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- Lock down execution: only the owner (server connection) may run these.
-- ---------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_room_member(uuid), private.is_session_member(uuid),
  private.is_round_member(uuid), private.round_finished(uuid) to authenticated;
