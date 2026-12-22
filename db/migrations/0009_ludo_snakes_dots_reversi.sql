-- =====================================================================
-- DuoPlay — 0009: Ludo, Snakes & Ladders, Dots and Boxes, Reversi
--
-- All four are "board" games: shared, public state; the database enforces
-- whose turn it is and which moves are legal.
--
-- Dice (Ludo, Snakes & Ladders) are fair and checkable:
--   * at round start the server picks a secret 256-bit seed and publishes
--     a SHA-256 commitment to it (same scheme as every other seal);
--   * roll n is derived from the seed alone:
--       for i = 0,1,2…: b = first byte of SHA-256("<seed>:<n>:<i>");
--       the first b < 252 gives the roll b mod 6 + 1   (no modulo bias);
--   * nobody — players or server — can change a roll once the seed is
--     sealed, and the seed is revealed when the round ends so both browsers
--     recompute every roll.
--
-- Existing engine functions are wrapped again (*_pre9) so every earlier
-- game keeps its exact, tested behaviour.
-- =====================================================================

alter table public.game_rooms    drop constraint game_rooms_game_type_check;
alter table public.game_sessions drop constraint game_sessions_game_type_check;
alter table public.game_rooms    add constraint game_rooms_game_type_check check (game_type in
  ('number','color','word','rps','tictactoe','quiz','wyr','memory','sync_number','sync_color','couple',
   'codebreaker','hangman','connect4','ludo','snakes','dots','reversi'));
alter table public.game_sessions add constraint game_sessions_game_type_check check (game_type in
  ('number','color','word','rps','tictactoe','quiz','wyr','memory','sync_number','sync_color','couple',
   'codebreaker','hangman','connect4','ludo','snakes','dots','reversi'));

create or replace function private.family(p_game text) returns text language sql immutable as $$
  select case when p_game in ('number','color','word','codebreaker','hangman') then 'secret'
              when p_game in ('tictactoe','memory','connect4','ludo','snakes','dots','reversi') then 'board'
              else 'duel' end
$$;

alter function private.normalize_settings(text, jsonb) rename to normalize_settings_pre9;
alter function private.new_round(uuid, int) rename to new_round_pre9;
alter function private.advance_session(uuid, int) rename to advance_session_pre9;
alter function private.board_move(uuid, uuid, uuid, int) rename to board_move_pre9;
alter function private.tick_room(uuid) rename to tick_room_pre9;

-- ---------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------
create function private.normalize_settings(p_game text, p_s jsonb) returns jsonb
language plpgsql as $$
declare s jsonb := coalesce(p_s, '{}'::jsonb); out jsonb; v_time int; v_set int; v_recon int; v_n int;
begin
  if p_game not in ('ludo','snakes','dots','reversi') then
    return private.normalize_settings_pre9(p_game, p_s);
  end if;
  begin
    v_set   := coalesce((s->>'setting_time_sec')::int, 120);
    v_recon := coalesce((s->>'reconnect_sec')::int, 60);
    v_time  := coalesce((s->>'time_limit_sec')::int, case p_game when 'snakes' then 20 else 30 end);
    if p_game = 'ludo' then
      v_n := coalesce((s->>'tokens')::int, 4);
      if v_n not in (2, 4) then raise exception 'bad'; end if;
      out := jsonb_build_object('tokens', v_n, 'attempts', 1);
    elsif p_game = 'dots' then
      v_n := coalesce((s->>'size')::int, 4);
      if v_n not between 3 and 5 then raise exception 'bad'; end if;
      out := jsonb_build_object('size', v_n, 'attempts', 1);
    else
      out := jsonb_build_object('attempts', 1);
    end if;
  exception when others then
    perform private.err('INVALID_SETTINGS', 'Settings are malformed');
  end;
  if v_time not between 10 and 120 or v_set not between 15 and 600 or v_recon not between 15 and 600 then
    perform private.err('INVALID_SETTINGS', 'Settings out of range');
  end if;
  return out || jsonb_build_object('time_limit_sec', v_time, 'setting_time_sec', v_set, 'reconnect_sec', v_recon);
end $$;

-- ---------------------------------------------------------------------
-- Dice: derived from the sealed seed (see header)
-- ---------------------------------------------------------------------
create function private.dice_roll(p_seed text, p_n int) returns int
language plpgsql immutable as $$
declare b int;
begin
  for i in 0..255 loop
    b := get_byte(sha256(convert_to(p_seed || ':' || p_n || ':' || i, 'UTF8')), 0);
    if b < 252 then return b % 6 + 1; end if;
  end loop;
  return 1;   -- unreachable in practice: (4/256)^256
end $$;

create function private.next_die(p_round uuid, p_n int) returns int
language sql stable as $$
  select private.dice_roll(secret, p_n) from private.server_secrets where round_id = p_round
$$;

-- ---------------------------------------------------------------------
-- Ludo geometry. 52-square loop; red starts at 0, yellow at 26.
-- Progress per token: -1 base, 0..50 loop, 51..55 home column, 56 home.
-- Safe squares: the four starts and the four stars 8 ahead of them.
-- ---------------------------------------------------------------------
create function private.ludo_start(p_color text) returns int language sql immutable as $$
  select case p_color when 'R' then 0 else 26 end
$$;
create function private.ludo_safe(p_abs int) returns boolean language sql immutable as $$
  select p_abs = any (array[0, 8, 13, 21, 26, 34, 39, 47])
$$;
create function private.ludo_legal(p_tokens jsonb, p_die int) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(i - 1 order by i), '[]'::jsonb)
    from jsonb_array_elements_text(p_tokens) with ordinality t(v, i)
   where (v::int = -1 and p_die = 6) or (v::int between 0 and 55 and v::int + p_die <= 56)
$$;

-- ---------------------------------------------------------------------
-- Snakes & Ladders: the classic board.
-- ---------------------------------------------------------------------
create function private.snakes_jumps() returns jsonb language sql immutable as $$
  select '{"1":38,"4":14,"9":31,"21":42,"28":84,"36":44,"51":67,"71":91,"80":100,
           "16":6,"47":26,"49":11,"56":53,"62":19,"64":60,"87":24,"93":73,"95":75,"98":78}'::jsonb
$$;

-- ---------------------------------------------------------------------
-- Reversi helpers. Cells: 64, row-major; 'R' moves first.
-- ---------------------------------------------------------------------
create function private.reversi_flips(p_cells jsonb, p_idx int, p_color text) returns int[]
language plpgsql immutable as $$
declare out int[] := '{}'; line int[]; r int; c int; dr int; dc int; v text;
        dirs int[][] := array[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]; d int[];
begin
  if p_idx not between 0 and 63 or p_cells->>p_idx is not null then return out; end if;
  foreach d slice 1 in array dirs loop
    dr := d[1]; dc := d[2]; line := '{}';
    r := p_idx / 8 + dr; c := p_idx % 8 + dc;
    while r between 0 and 7 and c between 0 and 7 loop
      v := p_cells->>(r * 8 + c);
      if v is null then line := '{}'; exit; end if;
      if v = p_color then out := out || line; line := '{}'; exit; end if;
      line := line || (r * 8 + c);
      r := r + dr; c := c + dc;
    end loop;
  end loop;
  return out;
end $$;

create function private.reversi_has_move(p_cells jsonb, p_color text) returns boolean
language plpgsql immutable as $$
begin
  for i in 0..63 loop
    if p_cells->>i is null and cardinality(private.reversi_flips(p_cells, i, p_color)) > 0 then return true; end if;
  end loop;
  return false;
end $$;

-- ---------------------------------------------------------------------
-- Rounds
-- ---------------------------------------------------------------------
create function private.new_round(p_session uuid, p_n int) returns uuid
language plpgsql as $$
declare s public.game_sessions; v_round uuid; v_turn uuid; v_other uuid; v_time int; v_board jsonb;
        v_seed text; v_salt text; v_tok jsonb; v_size int; v_cells jsonb;
begin
  select * into s from public.game_sessions where id = p_session;
  if s.game_type not in ('ludo','snakes','dots','reversi') then return private.new_round_pre9(p_session, p_n); end if;
  v_time := (s.settings->>'time_limit_sec')::int;
  -- colours stay with the seats (red = player 1, gold = player 2, as on the scoreboard); who starts alternates
  v_turn := case when p_n % 2 = 1 then s.player1_id else s.player2_id end;
  v_other := case when v_turn = s.player1_id then s.player2_id else s.player1_id end;

  if s.game_type = 'ludo' then
    select jsonb_agg(-1) into v_tok from generate_series(1, (s.settings->>'tokens')::int);
    v_board := jsonb_build_object('R', s.player1_id, 'Y', s.player2_id, 'tokens', jsonb_build_object('R', v_tok, 'Y', v_tok),
      'phase', 'roll', 'dice', null, 'sixes', 0, 'rolls', 0, 'legal', '[]'::jsonb, 'last', null);
  elsif s.game_type = 'snakes' then
    v_board := jsonb_build_object('R', s.player1_id, 'Y', s.player2_id, 'pos', jsonb_build_object('R', 0, 'Y', 0),
      'rolls', 0, 'dice', null, 'last', null, 'jumps', private.snakes_jumps());
  elsif s.game_type = 'dots' then
    v_size := (s.settings->>'size')::int;
    v_board := jsonb_build_object('R', s.player1_id, 'Y', s.player2_id, 'size', v_size,
      'lines', (select jsonb_agg(null::text) from generate_series(1, 2 * v_size * (v_size + 1))),
      'boxes', (select jsonb_agg(null::text) from generate_series(1, v_size * v_size)),
      'scores', jsonb_build_object('R', 0, 'Y', 0), 'last', null);
  else
    select jsonb_agg(case when i in (27, 36) then 'Y' when i in (28, 35) then 'R' end order by i) into v_cells
      from generate_series(0, 63) i;
    v_board := jsonb_build_object('R', s.player1_id, 'Y', s.player2_id, 'cells', v_cells,
      'counts', jsonb_build_object('R', 2, 'Y', 2), 'last', null);
  end if;

  insert into public.game_rounds(session_id, round_number, status, max_attempts, time_limit_sec,
                                 setting_deadline, guess_deadline, board, turn_user_id)
  values (p_session, p_n, 'playing', 1, v_time, now(), now() + make_interval(secs => v_time), v_board, v_turn)
  returning id into v_round;

  if s.game_type in ('ludo','snakes') then                 -- seal the dice
    v_seed := private.random_salt(); v_salt := private.random_salt();
    insert into private.server_secrets(round_id, secret, salt) values (v_round, v_seed, v_salt);
    update public.game_rounds
       set server_commitment = private.commit_hash(v_round, private.server_id(), s.game_type, v_seed, v_salt),
           server_committed_at = now()
     where id = v_round;
  end if;

  update public.game_sessions set current_round = p_n where id = p_session;
  perform private.audit(s.room_id, p_session, v_round, null, 'round_started', jsonb_build_object('round', p_n));
  return v_round;
end $$;

create function private.advance_session(p_session uuid, p_n int) returns void
language plpgsql as $$
declare s public.game_sessions; w1 int; w2 int; v_need int; v_cap int;
begin
  select * into s from public.game_sessions where id = p_session;
  if s.game_type not in ('ludo','snakes','dots','reversi') then
    perform private.advance_session_pre9(p_session, p_n); return;
  end if;
  if s.status <> 'active' then return; end if;
  select count(*) filter (where winner_id = s.player1_id), count(*) filter (where winner_id = s.player2_id)
    into w1, w2 from public.game_rounds where session_id = s.id and status = 'finished';
  v_need := s.best_of / 2 + 1;
  v_cap := case s.game_type when 'ludo' then 1 when 'snakes' then s.best_of else s.best_of * 2 end;   -- draws extend dots/reversi
  if w1 >= v_need or w2 >= v_need or p_n >= v_cap then
    perform private.finish_session(s.id, 'completed');
  else
    perform private.new_round(s.id, p_n + 1);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Shared bookkeeping
-- ---------------------------------------------------------------------
create function private.record_move(p_round uuid, p_user uuid, p_move uuid, p_guess text, p_result jsonb) returns int
language plpgsql as $$
declare v_n int;
begin
  select count(*) + 1 into v_n from public.game_moves where round_id = p_round;
  insert into public.game_moves(round_id, player_id, client_move_id, move_number, guess, result)
  values (p_round, p_user, coalesce(p_move, gen_random_uuid()), v_n, p_guess, p_result);
  return v_n;
end $$;

create function private.pass_turn(p_round uuid, p_to uuid) returns void
language sql as $$
  update public.game_rounds set turn_user_id = p_to, guess_deadline = now() + make_interval(secs => time_limit_sec)
   where id = p_round
$$;
create function private.keep_turn(p_round uuid) returns void
language sql as $$
  update public.game_rounds set guess_deadline = now() + make_interval(secs => time_limit_sec) where id = p_round
$$;

-- ---------------------------------------------------------------------
-- Ludo actions (called after turn checks; p_auto = played on timeout)
-- ---------------------------------------------------------------------
create function private.ludo_roll(p_round uuid, p_user uuid, p_move uuid, p_auto boolean) returns jsonb
language plpgsql as $$
declare rd public.game_rounds; s public.game_sessions; b jsonb; v_col text; v_other uuid; d int; n int; v_six int; v_legal jsonb;
begin
  select * into rd from public.game_rounds where id = p_round;
  select * into s from public.game_sessions where id = rd.session_id;
  b := rd.board;
  if b->>'phase' <> 'roll' then perform private.err('INVALID_MOVE', 'Move a token first'); end if;
  v_col := case when (b->>'R')::uuid = p_user then 'R' else 'Y' end;
  v_other := case when p_user = s.player1_id then s.player2_id else s.player1_id end;
  n := (b->>'rolls')::int + 1;
  d := private.next_die(p_round, n);
  v_six := case when d = 6 then (b->>'sixes')::int + 1 else 0 end;
  perform private.record_move(p_round, p_user, p_move, 'roll', jsonb_build_object('roll', n, 'dice', d, 'color', v_col, 'auto', p_auto));
  b := b || jsonb_build_object('rolls', n, 'dice', d, 'sixes', v_six);

  if v_six = 3 then                                     -- three sixes in a row: turn lost
    b := b || jsonb_build_object('phase', 'roll', 'sixes', 0, 'legal', '[]'::jsonb,
                                 'last', jsonb_build_object('color', v_col, 'kind', 'three_sixes', 'dice', d));
    update public.game_rounds set board = b where id = p_round;
    perform private.pass_turn(p_round, v_other);
    return jsonb_build_object('dice', d, 'turn', 'lost');
  end if;

  v_legal := private.ludo_legal(b->'tokens'->v_col, d);
  if jsonb_array_length(v_legal) = 0 then
    b := b || jsonb_build_object('phase', 'roll', 'legal', '[]'::jsonb,
                                 'last', jsonb_build_object('color', v_col, 'kind', 'no_move', 'dice', d));
    update public.game_rounds set board = b where id = p_round;
    if d = 6 then perform private.keep_turn(p_round); else
      b := jsonb_set(b, '{sixes}', '0'); update public.game_rounds set board = b where id = p_round;
      perform private.pass_turn(p_round, v_other);
    end if;
    return jsonb_build_object('dice', d, 'legal', v_legal);
  end if;

  b := b || jsonb_build_object('phase', 'move', 'legal', v_legal);
  update public.game_rounds set board = b where id = p_round;
  perform private.keep_turn(p_round);
  return jsonb_build_object('dice', d, 'legal', v_legal);
end $$;

create function private.ludo_move(p_round uuid, p_user uuid, p_move uuid, p_token int, p_auto boolean) returns jsonb
language plpgsql as $$
declare rd public.game_rounds; s public.game_sessions; b jsonb; v_col text; v_opp text; v_other uuid; d int;
        v_from int; v_to int; v_abs int; v_cap int := 0; q int; v_extra boolean; v_done boolean;
begin
  select * into rd from public.game_rounds where id = p_round;
  select * into s from public.game_sessions where id = rd.session_id;
  b := rd.board;
  if b->>'phase' <> 'move' then perform private.err('INVALID_MOVE', 'Roll the die first'); end if;
  if p_token is null or not (b->'legal' @> to_jsonb(p_token)) then perform private.err('INVALID_MOVE', 'That token can''t move'); end if;
  v_col := case when (b->>'R')::uuid = p_user then 'R' else 'Y' end;
  v_opp := case v_col when 'R' then 'Y' else 'R' end;
  v_other := case when p_user = s.player1_id then s.player2_id else s.player1_id end;
  d := (b->>'dice')::int;
  v_from := (b->'tokens'->v_col->>p_token)::int;
  v_to := case when v_from = -1 then 0 else v_from + d end;
  b := jsonb_set(b, array['tokens', v_col, p_token::text], to_jsonb(v_to));

  if v_to <= 50 then                                   -- captures happen on the shared loop only
    v_abs := (private.ludo_start(v_col) + v_to) % 52;
    if not private.ludo_safe(v_abs) then
      for j in 0 .. jsonb_array_length(b->'tokens'->v_opp) - 1 loop
        q := (b->'tokens'->v_opp->>j)::int;
        if q between 0 and 50 and (private.ludo_start(v_opp) + q) % 52 = v_abs then
          b := jsonb_set(b, array['tokens', v_opp, j::text], '-1'); v_cap := v_cap + 1;
        end if;
      end loop;
    end if;
  end if;

  perform private.record_move(p_round, p_user, p_move, p_token::text,
    jsonb_build_object('token', p_token, 'from', v_from, 'to', v_to, 'dice', d, 'captured', v_cap, 'color', v_col, 'auto', p_auto));
  v_done := not exists (select 1 from jsonb_array_elements_text(b->'tokens'->v_col) t(v) where v::int <> 56);
  v_extra := d = 6 or v_cap > 0 or v_to = 56;
  b := b || jsonb_build_object('phase', 'roll', 'legal', '[]'::jsonb,
    'last', jsonb_build_object('color', v_col, 'kind', 'move', 'token', p_token, 'from', v_from, 'to', v_to, 'captured', v_cap, 'dice', d));
  if not v_extra or d <> 6 then b := jsonb_set(b, '{sixes}', '0'); end if;
  update public.game_rounds set board = b where id = p_round;
  perform private.audit(s.room_id, s.id, p_round, p_user, 'move_made',
    jsonb_build_object('token', p_token, 'to', v_to, 'captured', v_cap, 'auto', p_auto));

  if v_done then
    perform private.complete_round(p_round, 'win', p_user, jsonb_build_object(
      'points', jsonb_build_object(p_user::text, 100, v_other::text, 0)));
  elsif v_extra then perform private.keep_turn(p_round);
  else perform private.pass_turn(p_round, v_other);
  end if;
  return jsonb_build_object('from', v_from, 'to', v_to, 'captured', v_cap, 'extra', v_extra and not v_done);
end $$;

create function private.snakes_roll(p_round uuid, p_user uuid, p_move uuid, p_auto boolean) returns jsonb
language plpgsql as $$
declare rd public.game_rounds; s public.game_sessions; b jsonb; v_col text; v_other uuid; d int; n int;
        v_from int; v_to int; v_land int;
begin
  select * into rd from public.game_rounds where id = p_round;
  select * into s from public.game_sessions where id = rd.session_id;
  b := rd.board;
  v_col := case when (b->>'R')::uuid = p_user then 'R' else 'Y' end;
  v_other := case when p_user = s.player1_id then s.player2_id else s.player1_id end;
  n := (b->>'rolls')::int + 1;
  d := private.next_die(p_round, n);
  v_from := (b->'pos'->>v_col)::int;
  v_land := v_from + d;
  if v_land > 100 then v_land := v_from; v_to := v_from;   -- overshoot: stay put (no snake or ladder), need the exact roll
  else v_to := coalesce((private.snakes_jumps()->>v_land::text)::int, v_land); end if;
  b := jsonb_set(b, array['pos', v_col], to_jsonb(v_to)) || jsonb_build_object('rolls', n, 'dice', d,
       'last', jsonb_build_object('color', v_col, 'from', v_from, 'land', v_land, 'to', v_to, 'dice', d));
  perform private.record_move(p_round, p_user, p_move, 'roll',
    jsonb_build_object('roll', n, 'dice', d, 'color', v_col, 'from', v_from, 'to', v_to, 'auto', p_auto));
  update public.game_rounds set board = b where id = p_round;
  perform private.audit(s.room_id, s.id, p_round, p_user, 'move_made', jsonb_build_object('dice', d, 'to', v_to, 'auto', p_auto));
  if v_to = 100 then
    perform private.complete_round(p_round, 'win', p_user, jsonb_build_object(
      'points', jsonb_build_object(p_user::text, 100, v_other::text, 0)));
  else
    perform private.pass_turn(p_round, v_other);
  end if;
  return jsonb_build_object('dice', d, 'from', v_from, 'to', v_to);
end $$;

-- ---------------------------------------------------------------------
-- The move entry point
-- ---------------------------------------------------------------------
create function private.board_move(p_user uuid, p_round uuid, p_move uuid, p_cell int) returns jsonb
language plpgsql as $$
declare g text; rd public.game_rounds; s public.game_sessions; b jsonb; v_other uuid; v_col text; v_opp text;
        n int; h int; r int; c int; v_done int; v_res jsonb; v_flips int[]; v_boxes int[]; bx int; v_next uuid; v_win uuid;
begin
  select s2.game_type into g from public.game_rounds r2 join public.game_sessions s2 on s2.id = r2.session_id where r2.id = p_round;
  if g is null or g not in ('ludo','snakes','dots','reversi') then return private.board_move_pre9(p_user, p_round, p_move, p_cell); end if;

  select * into rd from public.game_rounds where id = p_round for update;
  select * into s from public.game_sessions where id = rd.session_id;
  if p_user not in (s.player1_id, s.player2_id) then perform private.err('NOT_A_PLAYER', 'You are not playing this round'); end if;
  if exists (select 1 from public.game_moves where round_id = p_round and client_move_id = p_move) then
    perform private.err('DUPLICATE_MOVE', 'This move was already submitted');
  end if;
  if rd.status <> 'playing' then perform private.err('INVALID_STATE', 'Round is over'); end if;
  if now() > rd.guess_deadline then perform private.err('TURN_EXPIRED', 'Your turn timed out'); end if;
  if rd.turn_user_id <> p_user then perform private.err('NOT_YOUR_TURN', 'Wait for your turn'); end if;
  perform private.rate_check(p_user, 'move', 180, interval '1 minute', interval '150 milliseconds');
  b := rd.board;
  v_col := case when (b->>'R')::uuid = p_user then 'R' else 'Y' end;
  v_opp := case v_col when 'R' then 'Y' else 'R' end;
  v_other := case when p_user = s.player1_id then s.player2_id else s.player1_id end;

  if g = 'ludo' then                                    -- cell -1 = roll; 0..3 = move that token
    if p_cell = -1 then v_res := private.ludo_roll(p_round, p_user, p_move, false);
    else v_res := private.ludo_move(p_round, p_user, p_move, p_cell, false); end if;
    return jsonb_build_object('ok', true, 'result', v_res);
  elsif g = 'snakes' then
    if p_cell is distinct from -1 then perform private.err('INVALID_MOVE', 'Roll the die'); end if;
    return jsonb_build_object('ok', true, 'result', private.snakes_roll(p_round, p_user, p_move, false));

  elsif g = 'dots' then                                 -- cell = line index
    n := (b->>'size')::int; h := (n + 1) * n;
    if p_cell is null or p_cell not between 0 and 2 * n * (n + 1) - 1 then perform private.err('INVALID_MOVE', 'Pick a line'); end if;
    if b->'lines'->>p_cell is not null then perform private.err('INVALID_MOVE', 'That line is taken'); end if;
    b := jsonb_set(b, array['lines', p_cell::text], to_jsonb(v_col));
    -- the (up to) two boxes this line borders
    if p_cell < h then
      r := p_cell / n; c := p_cell % n;
      if r > 0 then v_boxes := v_boxes || ((r - 1) * n + c); end if;
      if r < n then v_boxes := v_boxes || (r * n + c); end if;
    else
      r := (p_cell - h) / (n + 1); c := (p_cell - h) % (n + 1);
      if c > 0 then v_boxes := v_boxes || (r * n + c - 1); end if;
      if c < n then v_boxes := v_boxes || (r * n + c); end if;
    end if;
    v_done := 0;
    foreach bx in array coalesce(v_boxes, '{}') loop
      r := bx / n; c := bx % n;
      if b->'lines'->>(r * n + c) is not null and b->'lines'->>((r + 1) * n + c) is not null
         and b->'lines'->>(h + r * (n + 1) + c) is not null and b->'lines'->>(h + r * (n + 1) + c + 1) is not null
         and b->'boxes'->>bx is null then
        b := jsonb_set(b, array['boxes', bx::text], to_jsonb(v_col)); v_done := v_done + 1;
      end if;
    end loop;
    b := jsonb_set(b, array['scores', v_col], to_jsonb((b->'scores'->>v_col)::int + v_done))
         || jsonb_build_object('last', jsonb_build_object('color', v_col, 'line', p_cell, 'boxes', v_done));
    perform private.record_move(p_round, p_user, p_move, p_cell::text, jsonb_build_object('line', p_cell, 'boxes', v_done, 'color', v_col));
    update public.game_rounds set board = b where id = p_round;
    perform private.audit(s.room_id, s.id, p_round, p_user, 'move_made', jsonb_build_object('line', p_cell, 'boxes', v_done));
    if not exists (select 1 from jsonb_array_elements(b->'boxes') e where e = 'null'::jsonb) then
      v_win := case when (b->'scores'->>'R')::int > (b->'scores'->>'Y')::int then (b->>'R')::uuid
                    when (b->'scores'->>'Y')::int > (b->'scores'->>'R')::int then (b->>'Y')::uuid end;
      perform private.complete_round(p_round, case when v_win is null then 'draw' else 'win' end, v_win, jsonb_build_object(
        'boxes', b->'scores',
        'points', jsonb_build_object(s.player1_id::text, case when v_win = s.player1_id then 100 else 0 end,
                                     s.player2_id::text, case when v_win = s.player2_id then 100 else 0 end)));
    elsif v_done > 0 then perform private.keep_turn(p_round);   -- closed a box: go again
    else perform private.pass_turn(p_round, v_other);
    end if;
    return jsonb_build_object('ok', true, 'result', jsonb_build_object('boxes', v_done));

  else                                                  -- reversi: cell = square index
    v_flips := private.reversi_flips(b->'cells', coalesce(p_cell, -1), v_col);
    if cardinality(v_flips) = 0 then perform private.err('INVALID_MOVE', 'That square doesn''t flip anything'); end if;
    b := jsonb_set(b, array['cells', p_cell::text], to_jsonb(v_col));
    foreach bx in array v_flips loop b := jsonb_set(b, array['cells', bx::text], to_jsonb(v_col)); end loop;
    b := b || jsonb_build_object('counts', jsonb_build_object(
           'R', (select count(*) from jsonb_array_elements_text(b->'cells') e where e = 'R'),
           'Y', (select count(*) from jsonb_array_elements_text(b->'cells') e where e = 'Y')));
    if private.reversi_has_move(b->'cells', v_opp) then v_next := v_other;
    elsif private.reversi_has_move(b->'cells', v_col) then v_next := p_user;     -- opponent must pass
    end if;
    b := b || jsonb_build_object('last', jsonb_build_object('color', v_col, 'cell', p_cell, 'flips', to_jsonb(v_flips),
                                                            'pass', v_next = p_user));
    perform private.record_move(p_round, p_user, p_move, p_cell::text, jsonb_build_object('cell', p_cell, 'flips', cardinality(v_flips), 'color', v_col));
    update public.game_rounds set board = b where id = p_round;
    perform private.audit(s.room_id, s.id, p_round, p_user, 'move_made', jsonb_build_object('cell', p_cell, 'flips', cardinality(v_flips)));
    if v_next is null then                              -- nobody can move: count the discs
      v_win := case when (b->'counts'->>'R')::int > (b->'counts'->>'Y')::int then (b->>'R')::uuid
                    when (b->'counts'->>'Y')::int > (b->'counts'->>'R')::int then (b->>'Y')::uuid end;
      perform private.complete_round(p_round, case when v_win is null then 'draw' else 'win' end, v_win, jsonb_build_object(
        'discs', b->'counts',
        'points', jsonb_build_object(s.player1_id::text, case when v_win = s.player1_id then 100 else 0 end,
                                     s.player2_id::text, case when v_win = s.player2_id then 100 else 0 end)));
    elsif v_next = p_user then perform private.keep_turn(p_round);
    else perform private.pass_turn(p_round, v_other);
    end if;
    return jsonb_build_object('ok', true, 'result', jsonb_build_object('flips', cardinality(v_flips), 'pass', v_next = p_user));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Timeouts. Dice games keep going (the idle player's action is played for
-- them); Dots and Boxes and Reversi forfeit the round, like Connect Four.
-- ---------------------------------------------------------------------
create function private.tick_room(p_room uuid) returns boolean
language plpgsql as $$
declare rd public.game_rounds; s public.game_sessions; v_other uuid;
begin
  select gr.* into rd from public.game_rounds gr
    join public.game_sessions gs on gs.id = gr.session_id
   where gs.room_id = p_room and gs.status = 'active' and gr.status <> 'finished'
   order by gr.round_number desc limit 1 for update of gr;
  if rd.id is null then return private.tick_room_pre9(p_room); end if;
  select * into s from public.game_sessions where id = rd.session_id;
  if s.game_type not in ('ludo','snakes','dots','reversi') or rd.status <> 'playing' or now() <= rd.guess_deadline then
    return private.tick_room_pre9(p_room);
  end if;
  v_other := case when rd.turn_user_id = s.player1_id then s.player2_id else s.player1_id end;
  if s.game_type = 'ludo' then
    if rd.board->>'phase' = 'move' then
      perform private.ludo_move(rd.id, rd.turn_user_id, null, (rd.board->'legal'->>0)::int, true);
    else
      perform private.ludo_roll(rd.id, rd.turn_user_id, null, true);
    end if;
  elsif s.game_type = 'snakes' then
    perform private.snakes_roll(rd.id, rd.turn_user_id, null, true);
  else
    perform private.complete_round(rd.id, 'turn_timeout', v_other,
      jsonb_build_object('points', jsonb_build_object(v_other::text, 100, rd.turn_user_id::text, 0)));
  end if;
  return true;
end $$;

-- ---------------------------------------------------------------------
-- Lock down + pin search_path for everything in private
-- ---------------------------------------------------------------------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'private' and p.prokind = 'f'
              and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%')
  loop
    execute format('alter function %s set search_path = pg_catalog, public', f.sig);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'duoplay_app') then
    execute 'grant execute on all functions in schema private to duoplay_app';
  end if;
end $$;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_room_member(uuid), private.is_session_member(uuid),
  private.is_round_member(uuid), private.round_finished(uuid) to authenticated;
