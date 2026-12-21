-- =====================================================================
-- DuoPlay — 0007: Code Breaker, Hangman, Connect Four
--
--   codebreaker (secret family): one player seals a code of digits or
--     colours; the other guesses. Each guess gets "exact" (right symbol,
--     right position) and "partial" (right symbol, wrong position) pegs.
--   hangman (secret family): one player seals a word or phrase; the other
--     guesses letters or solves. Only revealed letters ever leave the DB.
--   connect4 (board family): 7×6 gravity board, server-validated drops.
--
-- Existing engine functions are wrapped (renamed to *_base) so every
-- earlier game keeps its exact, already-tested behaviour.
-- =====================================================================

alter table public.game_rooms    drop constraint game_rooms_game_type_check;
alter table public.game_sessions drop constraint game_sessions_game_type_check;
alter table public.game_rooms    add constraint game_rooms_game_type_check check (game_type in
  ('number','color','word','rps','tictactoe','quiz','wyr','memory','sync_number','sync_color','couple',
   'codebreaker','hangman','connect4'));
alter table public.game_sessions add constraint game_sessions_game_type_check check (game_type in
  ('number','color','word','rps','tictactoe','quiz','wyr','memory','sync_number','sync_color','couple',
   'codebreaker','hangman','connect4'));

create or replace function private.family(p_game text) returns text language sql immutable as $$
  select case when p_game in ('number','color','word','codebreaker','hangman') then 'secret'
              when p_game in ('tictactoe','memory','connect4') then 'board' else 'duel' end
$$;

alter function private.normalize_settings(text, jsonb) rename to normalize_settings_base;
alter function private.validate_answer(text, jsonb, text, text) rename to validate_answer_base;
alter function private.evaluate(text, jsonb, text, text) rename to evaluate_base;
alter function private.new_round(uuid, int) rename to new_round_base;
alter function private.lock_secret(uuid, uuid, text, text) rename to lock_secret_base;
alter function private.submit_guess(uuid, uuid, uuid, text) rename to submit_guess_base;
alter function private.board_move(uuid, uuid, uuid, int) rename to board_move_base;
alter function private.tick_room(uuid) rename to tick_room_base;
alter function private.advance_session(uuid, int) rename to advance_session_base;

-- ---------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------
create function private.normalize_settings(p_game text, p_s jsonb) returns jsonb
language plpgsql as $$
declare s jsonb := coalesce(p_s, '{}'::jsonb); out jsonb; v_time int; v_set int; v_recon int;
        v_len int; v_att int; v_mode text; v_rep boolean; v_colors int; v_lives int;
begin
  if p_game not in ('codebreaker','hangman','connect4') then
    return private.normalize_settings_base(p_game, p_s);
  end if;
  begin
    v_set   := coalesce((s->>'setting_time_sec')::int, 120);
    v_recon := coalesce((s->>'reconnect_sec')::int, 60);
    if p_game = 'codebreaker' then
      v_mode := coalesce(s->>'mode', 'digits');
      if v_mode not in ('digits','colors') then raise exception 'bad'; end if;
      v_len := coalesce((s->>'length')::int, 4);
      v_colors := case when v_mode = 'colors' then coalesce((s->>'colors')::int, 6) else 10 end;
      v_rep := coalesce((s->>'repeats')::boolean, false);
      v_att := coalesce((s->>'attempts')::int, 10);
      v_time := coalesce((s->>'time_limit_sec')::int, 300);
      if v_len not between 3 and 6 or v_colors not in (6, 8, 10) or (not v_rep and v_len > v_colors) then raise exception 'bad'; end if;
      out := jsonb_build_object('mode', v_mode, 'length', v_len, 'colors', v_colors, 'repeats', v_rep, 'attempts', v_att);
    elsif p_game = 'hangman' then
      v_lives := coalesce((s->>'lives')::int, 7);
      v_time := coalesce((s->>'time_limit_sec')::int, 240);
      if v_lives not between 4 and 12 then raise exception 'bad'; end if;
      out := jsonb_build_object('lives', v_lives, 'attempts', v_lives);
    else
      v_time := coalesce((s->>'time_limit_sec')::int, 30);
      out := jsonb_build_object('attempts', 1);
    end if;
  exception when others then
    perform private.err('INVALID_SETTINGS', 'Settings are malformed');
  end;
  if v_time not between 15 and 600 or v_set not between 15 and 600 or v_recon not between 15 and 600
     or (out->>'attempts')::int not between 1 and 20 then
    perform private.err('INVALID_SETTINGS', 'Settings out of range');
  end if;
  return out || jsonb_build_object('time_limit_sec', v_time, 'setting_time_sec', v_set, 'reconnect_sec', v_recon);
end $$;

-- ---------------------------------------------------------------------
-- Validation. p_code = 'INVALID_ANSWER' when locking the secret,
-- 'INVALID_GUESS' when guessing.
-- ---------------------------------------------------------------------
create function private.validate_answer(p_game text, p_settings jsonb, p_value text, p_code text) returns text
language plpgsql as $$
declare v text; n int; k int;
begin
  if p_game = 'codebreaker' then
    n := (p_settings->>'length')::int; k := (p_settings->>'colors')::int;
    if p_value !~ ('^[0-9]{' || n || '}$') then
      perform private.err(p_code, format('The code has exactly %s symbols', n));
    end if;
    if exists (select 1 from regexp_split_to_table(p_value, '') ch where ch::int >= k) then
      perform private.err(p_code, 'Use only the symbols on the palette');
    end if;
    if p_code = 'INVALID_ANSWER' and not (p_settings->>'repeats')::boolean
       and (select count(distinct ch) from regexp_split_to_table(p_value, '') ch) < n then
      perform private.err(p_code, 'Repeats are off: every symbol must be different');
    end if;
    return p_value;
  elsif p_game = 'hangman' then
    v := lower(regexp_replace(btrim(p_value), '\s+', ' ', 'g'));
    if p_code = 'INVALID_ANSWER' then
      if v !~ '^[a-z][a-z ]{1,22}[a-z]$' then
        perform private.err(p_code, 'Use 3–24 letters (spaces allowed between words)');
      end if;
    elsif v !~ '^[a-z]$' and v !~ '^[a-z][a-z ]{1,22}[a-z]$' then
      perform private.err(p_code, 'Guess one letter, or type the whole answer to solve');
    end if;
    return v;
  end if;
  return private.validate_answer_base(p_game, p_settings, p_value, p_code);
end $$;

-- Mastermind-style feedback, computed inside the database.
create function private.evaluate(p_game text, p_settings jsonb, p_secret text, p_guess text) returns jsonb
language plpgsql as $$
declare s text[]; g text[]; ex int := 0; tot int := 0;
begin
  if p_game = 'codebreaker' then
    s := regexp_split_to_array(p_secret, ''); g := regexp_split_to_array(p_guess, '');
    for i in 1..array_length(s, 1) loop
      if s[i] = g[i] then ex := ex + 1; end if;
    end loop;
    select coalesce(sum(least(a.c, b.c)), 0) into tot
      from (select x, count(*) c from unnest(s) x group by x) a
      join (select x, count(*) c from unnest(g) x group by x) b using (x);
    return jsonb_build_object('exact', ex, 'partial', tot - ex, 'solved', ex = array_length(s, 1));
  end if;
  return private.evaluate_base(p_game, p_settings, p_secret, p_guess);
end $$;

-- ---------------------------------------------------------------------
-- Rounds
-- ---------------------------------------------------------------------
create function private.new_round(p_session uuid, p_n int) returns uuid
language plpgsql as $$
declare s public.game_sessions; v_round uuid; v_turn uuid; v_other uuid; v_time int;
begin
  select * into s from public.game_sessions where id = p_session;
  if s.game_type <> 'connect4' then return private.new_round_base(p_session, p_n); end if;
  v_time := (s.settings->>'time_limit_sec')::int;
  v_turn := case when p_n % 2 = 1 then s.player1_id else s.player2_id end;   -- starter alternates
  v_other := case when v_turn = s.player1_id then s.player2_id else s.player1_id end;
  insert into public.game_rounds(session_id, round_number, status, max_attempts, time_limit_sec,
                                 setting_deadline, guess_deadline, board, turn_user_id)
  values (p_session, p_n, 'playing', 1, v_time, now(), now() + make_interval(secs => v_time),
          jsonb_build_object('cols', 7, 'rows', 6, 'red', v_turn, 'yellow', v_other,
            'cells', (select jsonb_agg(null::text) from generate_series(1, 42))),
          v_turn)
  returning id into v_round;
  update public.game_sessions set current_round = p_n where id = p_session;
  perform private.audit(s.room_id, p_session, v_round, null, 'round_started', jsonb_build_object('round', p_n));
  return v_round;
end $$;

create function private.advance_session(p_session uuid, p_n int) returns void
language plpgsql as $$
declare s public.game_sessions; w1 int; w2 int; v_need int; v_cap int;
begin
  select * into s from public.game_sessions where id = p_session;
  if s.game_type not in ('codebreaker','hangman','connect4') then
    perform private.advance_session_base(p_session, p_n); return;
  end if;
  if s.status <> 'active' then return; end if;
  select count(*) filter (where winner_id = s.player1_id), count(*) filter (where winner_id = s.player2_id)
    into w1, w2 from public.game_rounds where session_id = s.id and status = 'finished';
  v_need := s.best_of / 2 + 1;
  v_cap := case when s.game_type = 'connect4' then s.best_of * 2 else s.best_of end;   -- draws extend Connect Four
  if w1 >= v_need or w2 >= v_need or p_n >= v_cap then
    perform private.finish_session(s.id, 'completed');
  else
    perform private.new_round(s.id, p_n + 1);
  end if;
end $$;

-- Hangman publishes a mask (underscores for letters, spaces kept) at lock time.
create function private.lock_secret(p_user uuid, p_round uuid, p_answer text, p_salt text) returns jsonb
language plpgsql as $$
declare r jsonb; g text; v text;
begin
  r := private.lock_secret_base(p_user, p_round, p_answer, p_salt);
  select s.game_type into g from public.game_rounds rd join public.game_sessions s on s.id = rd.session_id where rd.id = p_round;
  if g = 'hangman' then
    select answer into v from private.secret_answers where round_id = p_round and player_id = p_user;
    update public.game_rounds
       set board = jsonb_build_object('mask', regexp_replace(v, '[a-z]', '_', 'g'), 'guessed', '[]'::jsonb, 'wrong', '[]'::jsonb)
     where id = p_round;
  end if;
  return r;
end $$;

-- Hangman guesses: correct letters are free, wrong ones cost a life.
create function private.submit_guess(p_user uuid, p_round uuid, p_move uuid, p_guess text) returns jsonb
language plpgsql as $$
declare g text; rd public.game_rounds; s public.game_sessions; v_guess text; v_secret text; b jsonb;
        v_mask text; v_hit boolean; v_n int; v_wrong int; v_res jsonb; v_solved boolean;
begin
  select s2.game_type into g from public.game_rounds r2 join public.game_sessions s2 on s2.id = r2.session_id where r2.id = p_round;
  if g is distinct from 'hangman' then return private.submit_guess_base(p_user, p_round, p_move, p_guess); end if;

  select * into rd from public.game_rounds where id = p_round for update;
  select * into s from public.game_sessions where id = rd.session_id;
  if p_user not in (rd.setter_id, rd.guesser_id) then perform private.err('NOT_A_PLAYER', 'You are not playing this round'); end if;
  if p_user <> rd.guesser_id then perform private.err('NOT_YOUR_TURN', 'You set the word — your opponent guesses'); end if;
  if exists (select 1 from public.game_moves where round_id = p_round and client_move_id = p_move) then
    perform private.err('DUPLICATE_MOVE', 'This guess was already submitted');
  end if;
  if rd.status = 'setting' then perform private.err('NOT_LOCKED', 'Wait for the word to be locked'); end if;
  if rd.status <> 'guessing' then perform private.err('INVALID_STATE', 'Round is over'); end if;
  if now() > rd.guess_deadline then perform private.err('GUESS_EXPIRED', 'Time is up'); end if;
  perform private.rate_check(p_user, 'guess', 60, interval '1 minute', interval '200 milliseconds');

  v_guess := private.validate_answer('hangman', s.settings, p_guess, 'INVALID_GUESS');
  b := rd.board;
  if char_length(v_guess) = 1 and (b->'guessed') ? v_guess then
    perform private.err('ALREADY_GUESSED', 'You already tried that letter');
  end if;
  select answer into v_secret from private.secret_answers where round_id = p_round and player_id = rd.setter_id;

  if char_length(v_guess) = 1 then
    v_hit := position(v_guess in v_secret) > 0;
    b := jsonb_set(b, '{guessed}', (b->'guessed') || to_jsonb(v_guess));
  else
    v_hit := v_guess = v_secret;
  end if;
  if not v_hit then b := jsonb_set(b, '{wrong}', (b->'wrong') || to_jsonb(v_guess)); end if;

  if v_hit and v_guess = v_secret then
    v_mask := v_secret;
  else
    select string_agg(case when t.ch = ' ' then ' ' when (b->'guessed') ? t.ch then t.ch else '_' end, '' order by t.ord)
      into v_mask from regexp_split_to_table(v_secret, '') with ordinality as t(ch, ord);
  end if;
  b := jsonb_set(b, '{mask}', to_jsonb(v_mask));
  v_solved := position('_' in v_mask) = 0;
  v_wrong := rd.attempts_used + case when v_hit then 0 else 1 end;
  select count(*) + 1 into v_n from public.game_moves where round_id = p_round;
  v_res := jsonb_build_object('hit', v_hit, 'mask', v_mask, 'solved', v_solved, 'lives_left', rd.max_attempts - v_wrong);

  insert into public.game_moves(round_id, player_id, client_move_id, move_number, guess, result)
  values (p_round, p_user, p_move, v_n, v_guess, v_res);
  update public.game_rounds set board = b, attempts_used = v_wrong where id = p_round;
  perform private.audit(s.room_id, s.id, p_round, p_user, 'guess_submitted', jsonb_build_object('move', v_n));

  if v_solved then perform private.finish_round(p_round, 'solved');
  elsif v_wrong >= rd.max_attempts then perform private.finish_round(p_round, 'failed');
  end if;
  return jsonb_build_object('ok', true, 'move_number', v_n, 'result', v_res, 'attempts_left', rd.max_attempts - v_wrong);
end $$;

-- ---------------------------------------------------------------------
-- Connect Four
-- ---------------------------------------------------------------------
create function private.board_move(p_user uuid, p_round uuid, p_move uuid, p_cell int) returns jsonb
language plpgsql as $$
declare g text; rd public.game_rounds; s public.game_sessions; v_other uuid; b jsonb; v_row int; v_idx int;
        v_color text; v_n int; v_win jsonb; v_line jsonb; v_dirs int[][] := array[[0,1],[1,0],[1,1],[1,-1]];
        d int[]; r int; c int;
begin
  select s2.game_type into g from public.game_rounds r2 join public.game_sessions s2 on s2.id = r2.session_id where r2.id = p_round;
  if g is distinct from 'connect4' then return private.board_move_base(p_user, p_round, p_move, p_cell); end if;

  select * into rd from public.game_rounds where id = p_round for update;
  select * into s from public.game_sessions where id = rd.session_id;
  if p_user not in (s.player1_id, s.player2_id) then perform private.err('NOT_A_PLAYER', 'You are not playing this round'); end if;
  if exists (select 1 from public.game_moves where round_id = p_round and client_move_id = p_move) then
    perform private.err('DUPLICATE_MOVE', 'This move was already submitted');
  end if;
  if rd.status <> 'playing' then perform private.err('INVALID_STATE', 'Round is over'); end if;
  if now() > rd.guess_deadline then perform private.err('TURN_EXPIRED', 'Your turn timed out'); end if;
  if rd.turn_user_id <> p_user then perform private.err('NOT_YOUR_TURN', 'Wait for your turn'); end if;
  perform private.rate_check(p_user, 'move', 120, interval '1 minute', interval '150 milliseconds');
  if p_cell is null or p_cell not between 0 and 6 then perform private.err('INVALID_MOVE', 'Pick a column'); end if;

  b := rd.board;
  for rr in reverse 5..0 loop                       -- gravity: lowest empty slot
    if b->'cells'->(rr * 7 + p_cell) = 'null'::jsonb then v_row := rr; exit; end if;
  end loop;
  if v_row is null then perform private.err('INVALID_MOVE', 'That column is full'); end if;

  v_other := case when p_user = s.player1_id then s.player2_id else s.player1_id end;
  v_idx := v_row * 7 + p_cell;
  v_color := case when (b->>'red')::uuid = p_user then 'R' else 'Y' end;
  b := jsonb_set(b, array['cells', v_idx::text], to_jsonb(v_color));

  foreach d slice 1 in array v_dirs loop
    v_line := jsonb_build_array(v_idx);
    for k in 1..3 loop
      r := v_row + d[1] * k; c := p_cell + d[2] * k;
      exit when r < 0 or r > 5 or c < 0 or c > 6;
      exit when b->'cells'->>(r * 7 + c) is distinct from v_color;
      v_line := v_line || to_jsonb(r * 7 + c);
    end loop;
    for k in 1..3 loop
      r := v_row - d[1] * k; c := p_cell - d[2] * k;
      exit when r < 0 or r > 5 or c < 0 or c > 6;
      exit when b->'cells'->>(r * 7 + c) is distinct from v_color;
      v_line := v_line || to_jsonb(r * 7 + c);
    end loop;
    if jsonb_array_length(v_line) >= 4 then v_win := v_line; end if;
  end loop;

  select count(*) + 1 into v_n from public.game_moves where round_id = p_round;
  insert into public.game_moves(round_id, player_id, client_move_id, move_number, guess, result)
  values (p_round, p_user, p_move, v_n, p_cell::text, jsonb_build_object('row', v_row, 'color', v_color));
  update public.game_rounds set board = b where id = p_round;
  perform private.audit(s.room_id, s.id, p_round, p_user, 'move_made', jsonb_build_object('move', v_n, 'column', p_cell));

  if v_win is not null then
    perform private.complete_round(p_round, 'win', p_user, jsonb_build_object('line', v_win,
      'points', jsonb_build_object(p_user::text, 100, v_other::text, 0)));
  elsif not exists (select 1 from jsonb_array_elements(b->'cells') e where e = 'null'::jsonb) then
    perform private.complete_round(p_round, 'draw', null, jsonb_build_object(
      'points', jsonb_build_object(p_user::text, 0, v_other::text, 0)));
  else
    update public.game_rounds set turn_user_id = v_other,
           guess_deadline = now() + make_interval(secs => rd.time_limit_sec) where id = p_round;
  end if;
  return jsonb_build_object('ok', true, 'result', jsonb_build_object('row', v_row, 'color', v_color));
end $$;

create function private.tick_room(p_room uuid) returns boolean
language plpgsql as $$
declare rd public.game_rounds; s public.game_sessions; v_other uuid;
begin
  select gr.* into rd from public.game_rounds gr
    join public.game_sessions gs on gs.id = gr.session_id
   where gs.room_id = p_room and gs.status = 'active' and gr.status <> 'finished'
   order by gr.round_number desc limit 1 for update of gr;
  if rd.id is null then return false; end if;
  select * into s from public.game_sessions where id = rd.session_id;
  if s.game_type = 'connect4' and rd.status = 'playing' and now() > rd.guess_deadline then
    v_other := case when rd.turn_user_id = s.player1_id then s.player2_id else s.player1_id end;
    perform private.complete_round(rd.id, 'turn_timeout', v_other,
      jsonb_build_object('points', jsonb_build_object(v_other::text, 100, rd.turn_user_id::text, 0)));
    return true;
  end if;
  return private.tick_room_base(p_room);
end $$;

-- ---------------------------------------------------------------------
-- Lock down + pin search_path for everything in private
-- ---------------------------------------------------------------------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'private' loop
    execute format('alter function %s set search_path = pg_catalog, public', f.sig);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'duoplay_app') then
    execute 'grant execute on all functions in schema private to duoplay_app';
  end if;
end $$;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_room_member(uuid), private.is_session_member(uuid),
  private.is_round_member(uuid), private.round_finished(uuid) to authenticated;
