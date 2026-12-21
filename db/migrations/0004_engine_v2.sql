-- =====================================================================
-- DuoPlay — 0004 engine v2
--
-- Three game families share one session/round model:
--   secret : one player locks a secret, the other guesses   (number, color, word)
--   duel   : TRUST MODE — both players commit privately, then a
--            simultaneous reveal          (rps, quiz, wyr, couple, sync_number, sync_color)
--   board  : server-validated turns on a shared board       (tictactoe, memory)
--
-- Hidden server-side randomness (quiz answer keys, memory layouts) is also
-- committed with SHA-256 the moment it is created and revealed at the end,
-- so players can verify the server didn't change it mid-game.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Schema changes
-- ---------------------------------------------------------------------
alter table public.game_rooms    drop constraint game_rooms_game_type_check;
alter table public.game_sessions drop constraint game_sessions_game_type_check;
alter table public.game_rooms    add constraint game_rooms_game_type_check check (game_type in
  ('number','color','word','rps','tictactoe','quiz','wyr','memory','sync_number','sync_color','couple'));
alter table public.game_sessions add constraint game_sessions_game_type_check check (game_type in
  ('number','color','word','rps','tictactoe','quiz','wyr','memory','sync_number','sync_color','couple'));

alter table public.game_rounds drop constraint game_rounds_round_number_check;
alter table public.game_rounds add constraint game_rounds_round_number_check check (round_number between 1 and 40);
alter table public.game_rounds drop constraint game_rounds_status_check;
alter table public.game_rounds add constraint game_rounds_status_check
  check (status in ('setting','guessing','answering','playing','finished'));
alter table public.game_rounds drop constraint game_rounds_outcome_check;
alter table public.game_rounds add constraint game_rounds_outcome_check check (outcome in
  ('solved','failed','timeout','setter_timeout','forfeit','win','tie','draw','resolved','void','turn_timeout'));
alter table public.game_rounds alter column setter_id drop not null;
alter table public.game_rounds alter column guesser_id drop not null;
alter table public.game_rounds
  add column prompt              jsonb,          -- public question/options for duel rounds
  add column board               jsonb,          -- public board for board rounds
  add column result              jsonb,          -- outcome details (only set once finished)
  add column turn_user_id        uuid references public.users(id),
  add column server_commitment   text check (server_commitment ~ '^[0-9a-f]{64}$'),
  add column server_committed_at timestamptz;

alter table public.game_results add column compatibility numeric(5,1);

alter table public.chat_messages add column kind text not null default 'chat' check (kind in ('chat','reaction'));
update public.chat_messages set kind = 'reaction';   -- everything before this migration was a reaction

-- Hidden server-side secrets (quiz keys, memory layouts). Never exposed.
create table private.server_secrets (
  round_id   uuid primary key references public.game_rounds(id),
  secret     text not null check (secret !~ '[\n\r]' and char_length(secret) <= 400),
  salt       text not null check (salt ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create trigger server_secrets_immutable before update or delete on private.server_secrets
  for each row execute function private.forbid_change();

-- Question banks. Prompts are public; quiz answer keys are private.
create table public.prompt_bank (
  id       int generated always as identity primary key,
  kind     text not null check (kind in ('wyr','this_or_that','more_likely','know_me','fav','trivia')),
  text     text not null,
  options  jsonb not null
);
create index prompt_bank_kind_idx on public.prompt_bank(kind);

create table private.quiz_bank (
  id        int generated always as identity primary key,
  category  text not null,
  question  text not null,
  options   jsonb not null,
  answer    int  not null
);

-- Private custom questions — visible only to the members of the room.
create table public.custom_questions (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.game_rooms(id),
  author_id   uuid not null references public.users(id),
  kind        text not null check (kind in ('this_or_that','more_likely','know_me')),
  text        text not null check (char_length(text) between 3 and 200),
  options     jsonb not null,
  created_at  timestamptz not null default now()
);
create index custom_questions_room_idx on public.custom_questions(room_id, created_at);

-- Per-game statistics
create table public.player_game_stats (
  user_id      uuid not null references public.users(id),
  game_type    text not null,
  games_played int not null default 0,
  wins         int not null default 0,
  losses       int not null default 0,
  draws        int not null default 0,
  total_points int not null default 0,
  best_compat  numeric(5,1),
  updated_at   timestamptz not null default now(),
  primary key (user_id, game_type)
);

-- Performance indexes
create index game_sessions_p1_idx on public.game_sessions(player1_id, created_at desc);
create index game_sessions_p2_idx on public.game_sessions(player2_id, created_at desc);
create index player_statistics_rank_idx on public.player_statistics(wins desc, total_points desc);
create index friendships_friend_idx on public.friendships(friend_id, status);
create index rate_events_created_idx on private.rate_events(created_at);

-- RLS for new tables
alter table public.prompt_bank       enable row level security;
alter table public.custom_questions  enable row level security;
alter table public.player_game_stats enable row level security;
revoke insert, update, delete, truncate on public.prompt_bank, public.custom_questions, public.player_game_stats from anon, authenticated;
revoke all on public.prompt_bank, public.custom_questions, public.player_game_stats from anon;
grant select on public.prompt_bank, public.custom_questions, public.player_game_stats to authenticated;
create policy prompt_bank_read on public.prompt_bank for select to authenticated using (true);
create policy custom_questions_member on public.custom_questions for select to authenticated
  using (private.is_room_member(room_id));
create policy game_stats_read on public.player_game_stats for select to authenticated using (true);

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create function private.family(p_game text) returns text language sql immutable as $$
  select case when p_game in ('number','color','word') then 'secret'
              when p_game in ('tictactoe','memory') then 'board' else 'duel' end
$$;

create function private.is_coop(p_game text) returns boolean language sql immutable as $$
  select p_game in ('wyr','sync_number','sync_color','couple')
$$;

create function private.random_salt() returns text language sql volatile as $$
  select encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex')
$$;

-- The "player id" used when the server itself commits to a secret.
create function private.server_id() returns uuid language sql immutable as $$
  select '00000000-0000-0000-0000-000000000000'::uuid
$$;

create function private.word_feedback(p_secret text, p_guess text) returns jsonb
language plpgsql immutable as $$
declare s text[] := regexp_split_to_array(p_secret, ''); g text[] := regexp_split_to_array(p_guess, '');
        n int := array_length(s, 1); res text[]; pos int;
begin
  res := array_fill('absent'::text, array[n]);
  for i in 1..n loop
    if g[i] = s[i] then res[i] := 'correct'; s[i] := null; end if;
  end loop;
  for i in 1..n loop
    if res[i] <> 'correct' then
      pos := array_position(s, g[i]);
      if pos is not null then res[i] := 'present'; s[pos] := null; end if;
    end if;
  end loop;
  return jsonb_build_object('letters', to_jsonb(res), 'solved', p_secret = p_guess);
end $$;

-- ---------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------
create or replace function private.normalize_settings(p_game text, p_s jsonb) returns jsonb
language plpgsql as $$
declare
  s jsonb := coalesce(p_s, '{}'::jsonb); out jsonb;
  v_time int; v_set int; v_recon int; v_attempts int; v_q int; v_diff text; v_pack text; v_cat text; v_len int; v_pairs int;
  v_min int; v_max int;
begin
  begin
    v_set   := coalesce((s->>'setting_time_sec')::int, 120);
    v_recon := coalesce((s->>'reconnect_sec')::int, 60);
    v_time  := coalesce((s->>'time_limit_sec')::int, case p_game
                 when 'color' then 120 when 'number' then 90 when 'word' then 180 when 'rps' then 20
                 when 'tictactoe' then 30 when 'memory' then 30 when 'quiz' then 20 when 'wyr' then 30
                 when 'sync_number' then 20 when 'sync_color' then 30 when 'couple' then 45 end);
    v_q     := coalesce((s->>'questions')::int, case p_game when 'quiz' then 5 when 'wyr' then 7 when 'couple' then 8 else 5 end);
    if p_game = 'number' then
      v_min := coalesce((s->>'min')::int, 1); v_max := coalesce((s->>'max')::int, 100);
      v_attempts := coalesce((s->>'attempts')::int, 7);
      out := jsonb_build_object('min', v_min, 'max', v_max, 'attempts', v_attempts);
    elsif p_game = 'color' then
      v_diff := coalesce(s->>'difficulty', 'medium');
      if v_diff not in ('easy','medium','hard') then raise exception 'bad'; end if;
      v_attempts := coalesce((s->>'attempts')::int, case v_diff when 'easy' then 8 when 'medium' then 7 else 6 end);
      out := jsonb_build_object('difficulty', v_diff, 'threshold', case v_diff when 'easy' then 85 when 'medium' then 92 else 96 end,
                                'hints', v_diff <> 'hard', 'attempts', v_attempts);
    elsif p_game = 'word' then
      v_len := coalesce((s->>'length')::int, 5); v_attempts := coalesce((s->>'attempts')::int, 6);
      if v_len not between 4 and 7 then raise exception 'bad'; end if;
      out := jsonb_build_object('length', v_len, 'attempts', v_attempts);
    elsif p_game = 'memory' then
      v_pairs := coalesce((s->>'pairs')::int, 8);
      if v_pairs not in (6, 8, 10) then raise exception 'bad'; end if;
      out := jsonb_build_object('pairs', v_pairs, 'attempts', 1);
    elsif p_game = 'quiz' then
      v_cat := coalesce(s->>'category', 'mixed');
      if v_cat not in ('mixed','general','science','geography','tech','india') then raise exception 'bad'; end if;
      out := jsonb_build_object('category', v_cat, 'questions', v_q, 'attempts', 1);
    elsif p_game = 'couple' then
      v_pack := coalesce(s->>'pack', 'mix');
      if v_pack not in ('mix','know_me','more_likely','this_or_that','trivia','daily','custom') then raise exception 'bad'; end if;
      out := jsonb_build_object('pack', v_pack, 'questions', v_q, 'attempts', 1);
    elsif p_game in ('wyr','sync_number','sync_color') then
      out := jsonb_build_object('questions', v_q, 'attempts', 1);
    elsif p_game in ('rps','tictactoe') then
      out := jsonb_build_object('attempts', 1);
    else
      raise exception 'bad game';
    end if;
  exception when others then
    perform private.err('INVALID_SETTINGS', 'Settings are malformed');
  end;

  if v_time not between 15 and 600 or v_set not between 15 and 600 or v_recon not between 15 and 600
     or (out->>'attempts')::int not between 1 and 20 or v_q not between 3 and 15 then
    perform private.err('INVALID_SETTINGS', 'Settings out of range');
  end if;
  if p_game = 'number' and (v_min < -1000000 or v_max > 1000000 or v_max - v_min < 9) then
    perform private.err('INVALID_SETTINGS', 'Range must span at least 10 numbers within ±1,000,000');
  end if;
  return out || jsonb_build_object('time_limit_sec', v_time, 'setting_time_sec', v_set, 'reconnect_sec', v_recon);
end $$;

create or replace function private.validate_answer(p_game text, p_settings jsonb, p_value text, p_code text) returns text
language plpgsql as $$
begin
  if p_game = 'number' then
    if p_value !~ '^-?[0-9]{1,7}$'
       or p_value::int not between (p_settings->>'min')::int and (p_settings->>'max')::int then
      perform private.err(p_code, format('Pick a whole number from %s to %s', p_settings->>'min', p_settings->>'max'));
    end if;
    return (p_value::int)::text;
  elsif p_game = 'color' then
    if lower(p_value) !~ '^#[0-9a-f]{6}$' then perform private.err(p_code, 'Colour must be a hex value like #8b5cf6'); end if;
    return lower(p_value);
  elsif p_game = 'word' then
    if lower(p_value) !~ ('^[a-z]{' || (p_settings->>'length') || '}$') then
      perform private.err(p_code, format('Use exactly %s letters (a–z)', p_settings->>'length'));
    end if;
    return lower(p_value);
  end if;
  perform private.err(p_code, 'Unknown game');
  return null;
end $$;

create or replace function private.evaluate(p_game text, p_settings jsonb, p_secret text, p_guess text) returns jsonb
language plpgsql as $$
declare g int; sv int; sr int; sg int; sb int; gr int; gg int; gb int; d numeric; sim numeric; v_hints jsonb := null;
begin
  if p_game = 'number' then
    g := p_guess::int; sv := p_secret::int;
    return jsonb_build_object('hint', case when g < sv then 'too_low' when g > sv then 'too_high' else 'correct' end, 'solved', g = sv);
  elsif p_game = 'word' then
    return private.word_feedback(p_secret, p_guess);
  end if;
  sr := ('x' || substr(p_secret, 2, 2))::bit(8)::int; sg := ('x' || substr(p_secret, 4, 2))::bit(8)::int;
  sb := ('x' || substr(p_secret, 6, 2))::bit(8)::int;
  gr := ('x' || substr(p_guess, 2, 2))::bit(8)::int;  gg := ('x' || substr(p_guess, 4, 2))::bit(8)::int;
  gb := ('x' || substr(p_guess, 6, 2))::bit(8)::int;
  d := sqrt(((sr-gr)^2 + (sg-gg)^2 + (sb-gb)^2)::numeric);
  sim := round((1 - d / 441.6729559300637) * 100, 1);
  if coalesce((p_settings->>'hints')::boolean, false) then
    v_hints := jsonb_build_object(
      'r', case when sr - gr > 16 then 'up' when gr - sr > 16 then 'down' else 'ok' end,
      'g', case when sg - gg > 16 then 'up' when gg - sg > 16 then 'down' else 'ok' end,
      'b', case when sb - gb > 16 then 'up' when gb - sb > 16 then 'down' else 'ok' end);
  end if;
  return jsonb_build_object('similarity', sim, 'distance', round(d, 1),
    'solved', sim >= coalesce((p_settings->>'threshold')::numeric, 100) or d = 0, 'channels', v_hints);
end $$;

-- ---------------------------------------------------------------------
-- Rounds
-- ---------------------------------------------------------------------
create or replace function private.new_round(p_session uuid, p_n int) returns uuid
language plpgsql as $$
declare
  s public.game_sessions; fam text; v_round uuid; v_setter uuid; v_guesser uuid; v_time int;
  v_prompt jsonb; v_board jsonb; v_turn uuid; v_secret text; v_salt text; v_status text;
  v_kinds text[]; v_subject uuid; v_pairs int; q record; v_pack text; v_room uuid;
begin
  select * into s from public.game_sessions where id = p_session;
  fam := private.family(s.game_type);
  v_time := (s.settings->>'time_limit_sec')::int;

  if fam = 'secret' then
    if p_n % 2 = 1 then v_setter := s.player1_id; v_guesser := s.player2_id;
    else v_setter := s.player2_id; v_guesser := s.player1_id; end if;
    insert into public.game_rounds(session_id, round_number, setter_id, guesser_id, max_attempts, time_limit_sec, setting_deadline)
    values (p_session, p_n, v_setter, v_guesser, (s.settings->>'attempts')::int, v_time,
            now() + make_interval(secs => (s.settings->>'setting_time_sec')::int))
    returning id into v_round;
  else
    v_status := case fam when 'duel' then 'answering' else 'playing' end;

    if s.game_type = 'quiz' then
      select * into q from private.quiz_bank b
       where (s.settings->>'category' = 'mixed' or b.category = s.settings->>'category')
         and b.id not in (select (prompt->>'qid')::int from public.game_rounds where session_id = p_session and prompt ? 'qid')
       order by gen_random_uuid() limit 1;
      if q.id is null then
        select * into q from private.quiz_bank b
         where b.id not in (select (prompt->>'qid')::int from public.game_rounds where session_id = p_session and prompt ? 'qid')
         order by gen_random_uuid() limit 1;
      end if;
      v_prompt := jsonb_build_object('kind', 'quiz', 'mode', 'quiz', 'qid', q.id, 'text', q.question,
                                     'options', q.options, 'category', q.category);
      v_secret := q.answer::text;

    elsif s.game_type in ('wyr', 'couple') then
      v_pack := coalesce(s.settings->>'pack', 'wyr');
      v_kinds := case
        when s.game_type = 'wyr' then array['wyr']
        when v_pack = 'mix' then array['this_or_that','more_likely','know_me','fav','trivia']
        when v_pack = 'know_me' then array['know_me','fav']
        when v_pack = 'daily' then array['this_or_that','more_likely','know_me','fav','trivia','wyr']
        else array[v_pack] end;
      if v_pack = 'custom' then
        select c.id, c.kind, c.text, c.options into q from public.custom_questions c
         where c.room_id = s.room_id
           and c.id::text not in (select prompt->>'cid' from public.game_rounds where session_id = p_session and prompt ? 'cid')
         order by c.created_at limit 1;
        if q.id is not null then
          v_prompt := jsonb_build_object('kind', q.kind, 'cid', q.id, 'text', q.text, 'options', q.options, 'custom', true);
        else
          v_kinds := array['this_or_that','more_likely','know_me','fav','trivia'];
        end if;
      end if;
      if v_prompt is null then
        select b.id, b.kind, b.text, b.options into q from public.prompt_bank b
         where b.kind = any(v_kinds)
           and b.id not in (select (prompt->>'pid')::int from public.game_rounds where session_id = p_session and prompt ? 'pid')
         order by case when v_pack = 'daily' then md5(b.id::text || current_date::text) else gen_random_uuid()::text end
         limit 1;
        v_prompt := jsonb_build_object('kind', q.kind, 'pid', q.id, 'text', q.text, 'options', q.options);
      end if;
      v_prompt := v_prompt || jsonb_build_object('mode', case
        when v_prompt->>'kind' in ('more_likely','trivia') then 'people'
        when v_prompt->>'kind' in ('know_me','fav') then 'predict' else 'plain' end);
      if v_prompt->>'mode' = 'predict' then
        v_subject := case when p_n % 2 = 1 then s.player1_id else s.player2_id end;
        v_prompt := v_prompt || jsonb_build_object('subject_id', v_subject);
      end if;

    elsif s.game_type = 'rps' then
      v_prompt := jsonb_build_object('kind', 'rps', 'mode', 'rps', 'options', '["rock","paper","scissors"]'::jsonb);
    elsif s.game_type = 'sync_number' then
      v_prompt := jsonb_build_object('kind', 'sync_number', 'mode', 'sync', 'min', 1, 'max', 100);
    elsif s.game_type = 'sync_color' then
      v_prompt := jsonb_build_object('kind', 'sync_color', 'mode', 'sync');

    elsif s.game_type = 'tictactoe' then
      v_turn := case when p_n % 2 = 1 then s.player1_id else s.player2_id end;   -- starter alternates, starter is X
      v_board := jsonb_build_object('cells', '[null,null,null,null,null,null,null,null,null]'::jsonb, 'x', v_turn,
                                    'o', case when v_turn = s.player1_id then s.player2_id else s.player1_id end);
    elsif s.game_type = 'memory' then
      v_pairs := (s.settings->>'pairs')::int;
      select string_agg(v::text, ',' order by gen_random_uuid()) into v_secret
        from (select generate_series(0, v_pairs - 1) v union all select generate_series(0, v_pairs - 1)) t;
      v_turn := s.player1_id;
      v_board := jsonb_build_object('size', v_pairs * 2, 'faces', '{}'::jsonb, 'matched', '[]'::jsonb,
                                    'up', '[]'::jsonb, 'miss', '[]'::jsonb,
                                    'scores', jsonb_build_object(s.player1_id::text, 0, s.player2_id::text, 0));
    end if;

    insert into public.game_rounds(session_id, round_number, status, max_attempts, time_limit_sec,
                                   setting_deadline, guess_deadline, prompt, board, turn_user_id)
    values (p_session, p_n, v_status, 1, v_time, now(), now() + make_interval(secs => v_time),
            v_prompt, v_board, v_turn)
    returning id into v_round;

    if v_secret is not null then
      v_salt := private.random_salt();
      insert into private.server_secrets(round_id, secret, salt) values (v_round, v_secret, v_salt);
      update public.game_rounds
         set server_commitment = private.commit_hash(v_round, private.server_id(), s.game_type, v_secret, v_salt),
             server_committed_at = now()
       where id = v_round;
    end if;
  end if;

  update public.game_sessions set current_round = p_n where id = p_session;
  perform private.audit(s.room_id, p_session, v_round, null, 'round_started', jsonb_build_object('round', p_n));
  return v_round;
end $$;

-- Ends a round (any family), reveals all commitments, advances the match.
create function private.complete_round(p_round uuid, p_outcome text, p_winner uuid, p_result jsonb,
                                       p_advance boolean default true) returns void
language plpgsql as $$
declare rd public.game_rounds; s public.game_sessions;
begin
  select * into rd from public.game_rounds where id = p_round for update;
  if rd.status = 'finished' then return; end if;
  select * into s from public.game_sessions where id = rd.session_id;
  update public.game_rounds set status = 'finished', ended_at = now(), outcome = p_outcome, winner_id = p_winner,
         result = coalesce(p_result, '{}'::jsonb),
         points_setter = coalesce(case when setter_id is not null then (p_result->'points'->>setter_id::text)::int end, 0),
         points_guesser = coalesce(case when guesser_id is not null then (p_result->'points'->>guesser_id::text)::int end, 0)
   where id = p_round;
  update public.secret_commitments set revealed = true, revealed_at = now() where round_id = p_round and not revealed;
  perform private.audit(s.room_id, s.id, p_round, null, 'round_completed',
    jsonb_build_object('outcome', p_outcome, 'winner', p_winner));
  if p_advance then perform private.advance_session(s.id, rd.round_number); end if;
end $$;

create function private.advance_session(p_session uuid, p_n int) returns void
language plpgsql as $$
declare s public.game_sessions; w1 int; w2 int; v_need int; v_done boolean;
begin
  select * into s from public.game_sessions where id = p_session;
  if s.status <> 'active' then return; end if;
  select count(*) filter (where winner_id = s.player1_id), count(*) filter (where winner_id = s.player2_id)
    into w1, w2 from public.game_rounds where session_id = s.id and status = 'finished';
  v_need := s.best_of / 2 + 1;
  v_done := case
    when s.game_type in ('number','color','word') then w1 >= v_need or w2 >= v_need or p_n >= s.best_of
    when s.game_type = 'rps' then w1 >= v_need or w2 >= v_need or p_n >= s.best_of * 3
    when s.game_type = 'tictactoe' then w1 >= v_need or w2 >= v_need or p_n >= s.best_of * 2
    when s.game_type = 'memory' then true
    else p_n >= (s.settings->>'questions')::int end;
  if v_done then perform private.finish_session(s.id, 'completed');
  else perform private.new_round(s.id, p_n + 1); end if;
end $$;

create or replace function private.finish_session(p_session uuid, p_reason text, p_forced_winner uuid default null) returns void
language plpgsql as $$
declare s public.game_sessions; w1 int; w2 int; pt1 int; pt2 int; v_winner uuid; v_compat numeric; v_coop boolean;
begin
  select * into s from public.game_sessions where id = p_session for update;
  if s.status <> 'active' then return; end if;
  v_coop := private.is_coop(s.game_type);

  select count(*) filter (where winner_id = s.player1_id), count(*) filter (where winner_id = s.player2_id),
         coalesce(sum((result->'points'->>s.player1_id::text)::int), 0),
         coalesce(sum((result->'points'->>s.player2_id::text)::int), 0),
         round(avg((result->>'compat')::numeric), 1)
    into w1, w2, pt1, pt2, v_compat
    from public.game_rounds where session_id = p_session and status = 'finished';

  if p_forced_winner is not null then v_winner := p_forced_winner;
  elsif v_coop then v_winner := null;
  elsif s.game_type in ('quiz','memory') then
    v_winner := case when pt1 > pt2 then s.player1_id when pt2 > pt1 then s.player2_id end;
  else
    v_winner := case when w1 > w2 then s.player1_id when w2 > w1 then s.player2_id
                     when pt1 > pt2 then s.player1_id when pt2 > pt1 then s.player2_id end;
  end if;

  update public.game_sessions set status = case when p_reason = 'forfeit' then 'abandoned' else 'finished' end,
         winner_id = v_winner, finished_at = now() where id = p_session;

  insert into public.game_results(session_id, winner_id, player1_id, player2_id, player1_rounds, player2_rounds,
       player1_points, player2_points, finish_reason, compatibility)
  values (p_session, v_winner, s.player1_id, s.player2_id, w1, w2, pt1, pt2, p_reason, v_compat);

  update public.player_statistics ps set
    games_played = games_played + 1,
    wins   = wins   + coalesce(v_winner = ps.user_id, false)::int,
    losses = losses + (v_winner is not null and v_winner <> ps.user_id)::int,
    draws  = draws  + (v_winner is null and not v_coop)::int,
    rounds_won   = rounds_won + case when ps.user_id = s.player1_id then w1 else w2 end,
    total_points = total_points + case when ps.user_id = s.player1_id then pt1 else pt2 end,
    updated_at = now()
  where ps.user_id in (s.player1_id, s.player2_id);

  insert into public.player_game_stats as g (user_id, game_type, games_played, wins, losses, draws, total_points, best_compat)
  select u, s.game_type, 1,
         coalesce(v_winner = u, false)::int, (v_winner is not null and v_winner <> u)::int,
         (v_winner is null and not v_coop)::int, case when u = s.player1_id then pt1 else pt2 end, v_compat
    from unnest(array[s.player1_id, s.player2_id]) u
  on conflict (user_id, game_type) do update set
    games_played = g.games_played + 1, wins = g.wins + excluded.wins, losses = g.losses + excluded.losses,
    draws = g.draws + excluded.draws, total_points = g.total_points + excluded.total_points,
    best_compat = greatest(g.best_compat, excluded.best_compat), updated_at = now();

  update public.game_rooms set status = 'open', updated_at = now() where id = s.room_id;
  update public.room_players set is_ready = false where room_id = s.room_id;
  perform private.audit(s.room_id, p_session, null, null, 'game_finished',
    jsonb_build_object('winner', v_winner, 'reason', p_reason, 'rounds', jsonb_build_array(w1, w2), 'compatibility', v_compat));
end $$;

-- Secret-family round end (kept as the entry point used by 0002 functions).
create or replace function private.finish_round(p_round uuid, p_outcome text, p_forced_winner uuid default null) returns void
language plpgsql as $$
declare rd public.game_rounds; v_winner uuid; v_ps int := 0; v_pg int := 0; s public.game_sessions; v_pts jsonb;
begin
  select * into rd from public.game_rounds where id = p_round for update;
  if rd.status = 'finished' then return; end if;
  select * into s from public.game_sessions where id = rd.session_id;

  if p_outcome = 'forfeit' then
    perform private.complete_round(p_round, 'forfeit', p_forced_winner,
      jsonb_build_object('points', jsonb_build_object(s.player1_id::text, 0, s.player2_id::text, 0)), false);
    return;
  end if;
  if p_outcome = 'solved' then
    v_winner := rd.guesser_id;
    v_pg := 100 + 20 * (rd.max_attempts - rd.attempts_used);
    v_ps := 10 * greatest(rd.attempts_used - 1, 0);
  elsif p_outcome in ('failed','timeout') then
    v_winner := rd.setter_id; v_ps := 100;
  elsif p_outcome = 'setter_timeout' then
    v_winner := rd.guesser_id; v_pg := 100;
  end if;
  v_pts := jsonb_build_object(rd.setter_id::text, v_ps, rd.guesser_id::text, v_pg);
  perform private.complete_round(p_round, p_outcome, v_winner,
    jsonb_build_object('points', v_pts, 'attempts_used', rd.attempts_used));
end $$;

-- ---------------------------------------------------------------------
-- TRUST MODE (duel family): both players commit, simultaneous reveal
-- ---------------------------------------------------------------------
create function private.validate_duel(p_game text, p_prompt jsonb, p_value text) returns text
language plpgsql as $$
begin
  if p_game = 'rps' then
    if lower(p_value) not in ('rock','paper','scissors') then perform private.err('INVALID_ANSWER', 'Pick rock, paper or scissors'); end if;
    return lower(p_value);
  elsif p_game = 'sync_number' then
    if p_value !~ '^[0-9]{1,3}$' or p_value::int not between 1 and 100 then perform private.err('INVALID_ANSWER', 'Pick 1 to 100'); end if;
    return (p_value::int)::text;
  elsif p_game = 'sync_color' then
    if lower(p_value) !~ '^#[0-9a-f]{6}$' then perform private.err('INVALID_ANSWER', 'Pick a colour'); end if;
    return lower(p_value);
  end if;
  if p_value !~ '^[0-9]{1,2}$' or p_value::int >= jsonb_array_length(p_prompt->'options') then
    perform private.err('INVALID_ANSWER', 'Pick one of the options');
  end if;
  return (p_value::int)::text;
end $$;

create function private.resolve_duel(p_round uuid) returns void
language plpgsql as $$
declare
  rd public.game_rounds; s public.game_sessions; p1 uuid; p2 uuid; a1 text; a2 text; t1 timestamptz; t2 timestamptz;
  v_key text; v_out text := 'resolved'; v_win uuid; pts1 int := 0; pts2 int := 0; v_compat numeric;
  v_match boolean; v_mode text; n1 text; n2 text; v_pred uuid; v_extra jsonb := '{}'::jsonb; c1 boolean; c2 boolean;
begin
  select * into rd from public.game_rounds where id = p_round for update;
  if rd.status = 'finished' then return; end if;
  select * into s from public.game_sessions where id = rd.session_id;
  p1 := s.player1_id; p2 := s.player2_id;
  select answer, created_at into a1, t1 from private.secret_answers where round_id = p_round and player_id = p1;
  select answer, created_at into a2, t2 from private.secret_answers where round_id = p_round and player_id = p2;
  v_mode := rd.prompt->>'mode';

  if s.game_type = 'rps' then
    if a1 is null and a2 is null then v_out := 'void';
    elsif a2 is null then v_win := p1; v_out := 'timeout';
    elsif a1 is null then v_win := p2; v_out := 'timeout';
    elsif a1 = a2 then v_out := 'tie';
    elsif (a1 = 'rock' and a2 = 'scissors') or (a1 = 'scissors' and a2 = 'paper') or (a1 = 'paper' and a2 = 'rock') then
      v_win := p1; v_out := 'win';
    else v_win := p2; v_out := 'win'; end if;
    if v_win = p1 then pts1 := 100; elsif v_win = p2 then pts2 := 100; end if;

  elsif s.game_type = 'sync_number' then
    v_compat := case when a1 is not null and a2 is not null then round(100 * (1 - abs(a1::int - a2::int) / 99.0), 1) else 0 end;
    pts1 := round(v_compat); pts2 := pts1;

  elsif s.game_type = 'sync_color' then
    v_compat := case when a1 is not null and a2 is not null
                     then (private.evaluate('color', '{}'::jsonb, a1, a2)->>'similarity')::numeric else 0 end;
    pts1 := round(v_compat); pts2 := pts1;

  elsif s.game_type = 'quiz' then
    select secret into v_key from private.server_secrets where round_id = p_round;
    c1 := a1 is not null and a1 = v_key; c2 := a2 is not null and a2 = v_key;
    -- correct answers score 100 plus up to 50 for speed
    pts1 := case when c1 then 100 + round(50 * greatest(0, least(1, extract(epoch from rd.guess_deadline - t1) / rd.time_limit_sec))) else 0 end;
    pts2 := case when c2 then 100 + round(50 * greatest(0, least(1, extract(epoch from rd.guess_deadline - t2) / rd.time_limit_sec))) else 0 end;
    v_win := case when pts1 > pts2 then p1 when pts2 > pts1 then p2 end;
    v_extra := jsonb_build_object('key', v_key::int, 'correct', jsonb_build_object(p1::text, c1, p2::text, c2));

  else
    if v_mode = 'people' then
      -- "Me" / "My partner" are relative; normalise to the actual person.
      n1 := case a1 when '0' then p1::text when '1' then p2::text else 'opt' || a1 end;
      n2 := case a2 when '0' then p2::text when '1' then p1::text else 'opt' || a2 end;
      v_match := a1 is not null and a2 is not null and n1 = n2;
    else
      v_match := a1 is not null and a2 is not null and a1 = a2;
    end if;
    if v_mode = 'predict' then
      v_pred := case when (rd.prompt->>'subject_id')::uuid = p1 then p2 else p1 end;
      if v_match then
        v_win := v_pred;
        if v_pred = p1 then pts1 := 100; else pts2 := 100; end if;
      end if;
      v_extra := jsonb_build_object('subject', rd.prompt->>'subject_id', 'predictor', v_pred);
    end if;
    v_compat := case when v_match then 100 else 0 end;
    v_extra := v_extra || jsonb_build_object('match', v_match);
  end if;

  perform private.complete_round(p_round, v_out, v_win,
    jsonb_build_object('answers', jsonb_build_object(p1::text, a1, p2::text, a2),
                       'points', jsonb_build_object(p1::text, pts1, p2::text, pts2))
    || case when v_compat is not null then jsonb_build_object('compat', v_compat) else '{}'::jsonb end
    || v_extra);
end $$;

create function private.submit_answer(p_user uuid, p_round uuid, p_answer text, p_salt text) returns jsonb
language plpgsql as $$
declare rd public.game_rounds; s public.game_sessions; v_answer text; v_hash text; v_count int;
begin
  select * into rd from public.game_rounds where id = p_round for update;
  if rd.id is null then perform private.err('ROUND_NOT_FOUND', 'Round not found'); end if;
  select * into s from public.game_sessions where id = rd.session_id;
  if p_user not in (s.player1_id, s.player2_id) then perform private.err('NOT_A_PLAYER', 'You are not playing this round'); end if;
  if exists (select 1 from public.secret_commitments where round_id = p_round and player_id = p_user) then
    perform private.err('ALREADY_LOCKED', 'Your answer is locked and can never be changed');
  end if;
  if private.family(s.game_type) <> 'duel' or rd.status <> 'answering' then
    perform private.err('INVALID_STATE', 'This round is not accepting answers');
  end if;
  if now() > rd.guess_deadline then perform private.err('LOCK_EXPIRED', 'Time is up'); end if;
  if p_salt !~ '^[0-9a-f]{64}$' then perform private.err('INVALID_SALT', 'Bad salt'); end if;

  v_answer := private.validate_duel(s.game_type, rd.prompt, p_answer);
  v_hash := private.commit_hash(p_round, p_user, s.game_type, v_answer, p_salt);
  insert into private.secret_answers(round_id, player_id, answer, salt) values (p_round, p_user, v_answer, p_salt);
  insert into public.secret_commitments(round_id, player_id, commitment) values (p_round, p_user, v_hash);
  perform private.audit(s.room_id, s.id, p_round, p_user, 'answer_locked',
    jsonb_build_object('commitment', v_hash, 'scheme', 'duoplay-commit-v1'));

  select count(*) into v_count from public.secret_commitments where round_id = p_round;
  if v_count >= 2 then perform private.resolve_duel(p_round); end if;
  return jsonb_build_object('ok', true, 'commitment', v_hash, 'both_locked', v_count >= 2);
end $$;

-- ---------------------------------------------------------------------
-- BOARD family: Tic Tac Toe and Memory Match
-- ---------------------------------------------------------------------
create function private.board_move(p_user uuid, p_round uuid, p_move uuid, p_cell int) returns jsonb
language plpgsql as $$
declare
  rd public.game_rounds; s public.game_sessions; v_other uuid; v_n int; b jsonb; v_cells jsonb; v_mark text;
  v_lines int[][] := array[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  v_line int[]; v_win int[]; v_layout text[]; v_up jsonb; v_res jsonb; i1 int; i2 int; v_sc1 int; v_sc2 int; v_matched jsonb;
begin
  select * into rd from public.game_rounds where id = p_round for update;
  if rd.id is null then perform private.err('ROUND_NOT_FOUND', 'Round not found'); end if;
  select * into s from public.game_sessions where id = rd.session_id;
  if p_user not in (s.player1_id, s.player2_id) then perform private.err('NOT_A_PLAYER', 'You are not playing this round'); end if;
  if exists (select 1 from public.game_moves where round_id = p_round and client_move_id = p_move) then
    perform private.err('DUPLICATE_MOVE', 'This move was already submitted');
  end if;
  if private.family(s.game_type) <> 'board' or rd.status <> 'playing' then perform private.err('INVALID_STATE', 'Round is over'); end if;
  if now() > rd.guess_deadline then perform private.err('TURN_EXPIRED', 'Your turn timed out'); end if;
  if rd.turn_user_id <> p_user then perform private.err('NOT_YOUR_TURN', 'Wait for your turn'); end if;
  perform private.rate_check(p_user, 'move', 120, interval '1 minute', interval '150 milliseconds');

  v_other := case when p_user = s.player1_id then s.player2_id else s.player1_id end;
  select count(*) + 1 into v_n from public.game_moves where round_id = p_round;
  b := rd.board;

  if s.game_type = 'tictactoe' then
    if p_cell is null or p_cell not between 0 and 8 or b->'cells'->p_cell <> 'null'::jsonb then
      perform private.err('INVALID_MOVE', 'That square is taken');
    end if;
    v_mark := case when (b->>'x')::uuid = p_user then 'X' else 'O' end;
    v_cells := jsonb_set(b->'cells', array[p_cell::text], to_jsonb(v_mark));
    b := jsonb_set(b, '{cells}', v_cells);
    foreach v_line slice 1 in array v_lines loop
      if v_cells->>v_line[1] = v_mark and v_cells->>v_line[2] = v_mark and v_cells->>v_line[3] = v_mark then
        v_win := v_line;
      end if;
    end loop;
    insert into public.game_moves(round_id, player_id, client_move_id, move_number, guess, result)
    values (p_round, p_user, p_move, v_n, p_cell::text, jsonb_build_object('mark', v_mark));
    update public.game_rounds set board = b, attempts_used = 0 where id = p_round;
    perform private.audit(s.room_id, s.id, p_round, p_user, 'move_made', jsonb_build_object('move', v_n, 'cell', p_cell));
    if v_win is not null then
      perform private.complete_round(p_round, 'win', p_user, jsonb_build_object('line', to_jsonb(v_win),
        'points', jsonb_build_object(p_user::text, 100, v_other::text, 0)));
    elsif not exists (select 1 from jsonb_array_elements(v_cells) e where e = 'null'::jsonb) then
      perform private.complete_round(p_round, 'draw', null, jsonb_build_object(
        'points', jsonb_build_object(p_user::text, 0, v_other::text, 0)));
    else
      update public.game_rounds set turn_user_id = v_other,
             guess_deadline = now() + make_interval(secs => rd.time_limit_sec) where id = p_round;
    end if;
    return jsonb_build_object('ok', true, 'mark', v_mark);
  end if;

  -- Memory Match
  if p_cell is null or p_cell < 0 or p_cell >= (b->>'size')::int
     or b->'matched' @> to_jsonb(p_cell) or b->'up' @> to_jsonb(p_cell) then
    perform private.err('INVALID_MOVE', 'Pick a face-down card');
  end if;
  select string_to_array(secret, ',') into v_layout from private.server_secrets where round_id = p_round;
  -- a previous mismatch stays visible until the next flip; hide it now
  if jsonb_array_length(b->'miss') > 0 then
    b := jsonb_set(b, '{faces}', (b->'faces') - (b->'miss'->>0) - (b->'miss'->>1));
    b := jsonb_set(b, '{miss}', '[]'::jsonb);
  end if;
  b := jsonb_set(b, '{faces}', (b->'faces') || jsonb_build_object(p_cell::text, v_layout[p_cell + 1]::int));
  v_up := (b->'up') || to_jsonb(p_cell);
  v_res := jsonb_build_object('face', v_layout[p_cell + 1]::int);

  if jsonb_array_length(v_up) = 2 then
    i1 := (v_up->>0)::int; i2 := (v_up->>1)::int;
    if v_layout[i1 + 1] = v_layout[i2 + 1] then
      b := jsonb_set(b, '{matched}', (b->'matched') || jsonb_build_array(i1, i2));
      b := jsonb_set(b, array['scores', p_user::text], to_jsonb((b->'scores'->>p_user::text)::int + 1));
      v_res := v_res || '{"pair":true}'::jsonb;                     -- keep the turn
    else
      b := jsonb_set(b, '{miss}', v_up);
      v_res := v_res || '{"pair":false}'::jsonb;
      update public.game_rounds set turn_user_id = v_other where id = p_round;
    end if;
    v_up := '[]'::jsonb;
  end if;
  b := jsonb_set(b, '{up}', v_up);

  insert into public.game_moves(round_id, player_id, client_move_id, move_number, guess, result)
  values (p_round, p_user, p_move, v_n, p_cell::text, v_res);
  update public.game_rounds set board = b, guess_deadline = now() + make_interval(secs => rd.time_limit_sec) where id = p_round;
  perform private.audit(s.room_id, s.id, p_round, p_user, 'move_made', jsonb_build_object('move', v_n, 'cell', p_cell));

  if jsonb_array_length(b->'matched') = (b->>'size')::int then
    v_sc1 := (b->'scores'->>s.player1_id::text)::int; v_sc2 := (b->'scores'->>s.player2_id::text)::int;
    perform private.complete_round(p_round, case when v_sc1 = v_sc2 then 'draw' else 'win' end,
      case when v_sc1 > v_sc2 then s.player1_id when v_sc2 > v_sc1 then s.player2_id end,
      jsonb_build_object('scores', b->'scores',
        'points', jsonb_build_object(s.player1_id::text, v_sc1 * 100, s.player2_id::text, v_sc2 * 100)));
  end if;
  return jsonb_build_object('ok', true, 'result', v_res);
end $$;

-- ---------------------------------------------------------------------
-- Timers for all families
-- ---------------------------------------------------------------------
create or replace function private.tick_room(p_room uuid) returns boolean
language plpgsql as $$
declare rd public.game_rounds; s public.game_sessions; v_other uuid; b jsonb;
begin
  select gr.* into rd from public.game_rounds gr
    join public.game_sessions gs on gs.id = gr.session_id
   where gs.room_id = p_room and gs.status = 'active' and gr.status <> 'finished'
   order by gr.round_number desc limit 1 for update of gr;
  if rd.id is null then return false; end if;
  select * into s from public.game_sessions where id = rd.session_id;

  if rd.status = 'setting' and now() > rd.setting_deadline then
    perform private.finish_round(rd.id, 'setter_timeout'); return true;
  elsif rd.status = 'guessing' and now() > rd.guess_deadline then
    perform private.finish_round(rd.id, 'timeout'); return true;
  elsif rd.status = 'answering' and now() > rd.guess_deadline then
    perform private.resolve_duel(rd.id); return true;
  elsif rd.status = 'playing' and now() > rd.guess_deadline then
    v_other := case when rd.turn_user_id = s.player1_id then s.player2_id else s.player1_id end;
    if s.game_type = 'tictactoe' then
      perform private.complete_round(rd.id, 'turn_timeout', v_other,
        jsonb_build_object('points', jsonb_build_object(v_other::text, 100, rd.turn_user_id::text, 0)));
    else
      -- memory: the idle player loses their turn; any half-flipped card is turned back
      b := rd.board;
      b := jsonb_set(b, '{faces}', (b->'faces') - coalesce(b->'up'->>0, '') - coalesce(b->'miss'->>0, '') - coalesce(b->'miss'->>1, ''));
      b := jsonb_set(jsonb_set(b, '{up}', '[]'::jsonb), '{miss}', '[]'::jsonb);
      update public.game_rounds set board = b, turn_user_id = v_other,
             guess_deadline = now() + make_interval(secs => rd.time_limit_sec) where id = rd.id;
      perform private.audit(s.room_id, s.id, rd.id, rd.turn_user_id, 'turn_passed');
    end if;
    return true;
  end if;
  return false;
end $$;

-- ---------------------------------------------------------------------
-- Social: chat, reactions, friends, custom questions, daily challenges
-- ---------------------------------------------------------------------
create or replace function private.react(p_user uuid, p_room uuid, p_emoji text) returns jsonb
language plpgsql as $$
begin
  perform private.require_member(p_user, p_room);
  if p_emoji not in ('👏','😂','😮','🔥','❤️','😭','🤔','😈') then
    perform private.err('INVALID_REACTION', 'Unsupported reaction');
  end if;
  perform private.rate_check(p_user, 'react', 20, interval '1 minute', interval '700 milliseconds');
  insert into public.chat_messages(room_id, user_id, body, kind) values (p_room, p_user, p_emoji, 'reaction');
  return jsonb_build_object('ok', true);
end $$;

create function private.send_chat(p_user uuid, p_room uuid, p_body text) returns jsonb
language plpgsql as $$
declare v text := btrim(p_body);
begin
  perform private.require_member(p_user, p_room);
  if char_length(v) not between 1 and 300 then perform private.err('INVALID_MESSAGE', 'Messages are 1–300 characters'); end if;
  perform private.rate_check(p_user, 'chat', 12, interval '15 seconds', interval '400 milliseconds');
  insert into public.chat_messages(room_id, user_id, body, kind) values (p_room, p_user, v, 'chat');
  return jsonb_build_object('ok', true);
end $$;

-- You can only send a friend request to someone you've actually played with.
create function private.friend_request(p_user uuid, p_target uuid) returns jsonb
language plpgsql as $$
begin
  if p_user = p_target then perform private.err('INVALID_FRIEND', 'That is you'); end if;
  if not exists (select 1 from public.game_sessions
                  where (player1_id = p_user and player2_id = p_target) or (player1_id = p_target and player2_id = p_user)) then
    perform private.err('NOT_PLAYED_TOGETHER', 'You can add people after playing a game with them');
  end if;
  perform private.rate_check(p_user, 'friend', 30, interval '1 hour');
  if exists (select 1 from public.friendships where user_id = p_target and friend_id = p_user and status = 'pending') then
    update public.friendships set status = 'accepted' where user_id = p_target and friend_id = p_user;
    return jsonb_build_object('ok', true, 'status', 'accepted');
  end if;
  if exists (select 1 from public.friendships where user_id = p_target and friend_id = p_user) then
    return jsonb_build_object('ok', true, 'status', 'accepted');
  end if;
  if exists (select 1 from public.friendships where user_id = p_user and friend_id = p_target) then
    return jsonb_build_object('ok', true, 'status',
      (select status from public.friendships where user_id = p_user and friend_id = p_target));
  end if;
  insert into public.friendships(user_id, friend_id, status) values (p_user, p_target, 'pending');
  return jsonb_build_object('ok', true, 'status', 'pending');
end $$;

create function private.friend_respond(p_user uuid, p_requester uuid, p_accept boolean) returns jsonb
language plpgsql as $$
begin
  if not exists (select 1 from public.friendships where user_id = p_requester and friend_id = p_user and status = 'pending') then
    perform private.err('NOT_FOUND', 'No pending request');
  end if;
  if p_accept then
    update public.friendships set status = 'accepted' where user_id = p_requester and friend_id = p_user;
  else
    delete from public.friendships where user_id = p_requester and friend_id = p_user;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create function private.friend_remove(p_user uuid, p_other uuid) returns jsonb
language plpgsql as $$
begin
  delete from public.friendships where (user_id = p_user and friend_id = p_other) or (user_id = p_other and friend_id = p_user);
  return jsonb_build_object('ok', true);
end $$;

create function private.add_custom_question(p_user uuid, p_room uuid, p_kind text, p_text text, p_options jsonb) returns jsonb
language plpgsql as $$
declare v_opts jsonb := p_options; v_id uuid; v_n int;
begin
  perform private.require_member(p_user, p_room);
  if p_kind not in ('this_or_that','more_likely','know_me') then perform private.err('INVALID_QUESTION', 'Unknown question type'); end if;
  if char_length(btrim(p_text)) not between 3 and 200 then perform private.err('INVALID_QUESTION', 'Questions are 3–200 characters'); end if;
  if p_kind = 'more_likely' then
    v_opts := '["Me","My partner"]'::jsonb;
  else
    v_n := jsonb_array_length(v_opts);
    if jsonb_typeof(v_opts) <> 'array' or v_n < 2 or v_n > (case when p_kind = 'this_or_that' then 2 else 4 end)
       or exists (select 1 from jsonb_array_elements(v_opts) o
                  where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 60) then
      perform private.err('INVALID_QUESTION', 'Give 2 options (this-or-that) or 2–4 options (know me), each 1–60 characters');
    end if;
  end if;
  if (select count(*) from public.custom_questions where room_id = p_room) >= 50 then
    perform private.err('INVALID_QUESTION', 'A room can hold 50 custom questions');
  end if;
  perform private.rate_check(p_user, 'custom_q', 30, interval '10 minutes');
  insert into public.custom_questions(room_id, author_id, kind, text, options)
  values (p_room, p_user, p_kind, btrim(p_text), v_opts) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create function private.delete_custom_question(p_user uuid, p_id uuid) returns jsonb
language plpgsql as $$
begin
  delete from public.custom_questions where id = p_id and author_id = p_user;
  if not found then perform private.err('NOT_FOUND', 'Question not found'); end if;
  return jsonb_build_object('ok', true);
end $$;

create function private.daily_challenge(p_date date) returns jsonb
language plpgsql as $$
declare
  v_list jsonb := '[
    {"game":"quiz","title":"Five-question quiz sprint","settings":{"questions":5}},
    {"game":"couple","title":"Today''s couple questions","settings":{"pack":"daily","questions":6}},
    {"game":"word","title":"Five-letter word duel","settings":{"length":5}},
    {"game":"rps","title":"Rock Paper Scissors showdown","settings":{}},
    {"game":"sync_color","title":"Colour Mind Meld","settings":{"questions":5}},
    {"game":"memory","title":"Memory Match: 8 pairs","settings":{"pairs":8}},
    {"game":"wyr","title":"Would You Rather marathon","settings":{"questions":7}},
    {"game":"number","title":"Big-range number hunt","settings":{"min":1,"max":1000,"attempts":10}},
    {"game":"tictactoe","title":"Tic Tac Toe best of 3","settings":{}},
    {"game":"sync_number","title":"Number Mind Meld","settings":{"questions":5}}
  ]'::jsonb;
  v_pick jsonb; r public.daily_challenges;
begin
  v_pick := v_list -> ((p_date - date '2026-01-01') % jsonb_array_length(v_list));
  insert into public.daily_challenges(challenge_date, game_type, title, settings)
  values (p_date, v_pick->>'game', v_pick->>'title', v_pick->'settings') on conflict (challenge_date) do nothing;
  select * into r from public.daily_challenges where challenge_date = p_date;
  return jsonb_build_object('date', r.challenge_date, 'game', r.game_type, 'title', r.title, 'settings', r.settings);
end $$;

-- Housekeeping, called by the scheduled cron route.
create function private.cleanup() returns jsonb
language plpgsql as $$
declare n_rate int; n_rooms int;
begin
  delete from private.rate_events where created_at < now() - interval '1 day';
  get diagnostics n_rate = row_count;
  update public.game_rooms set status = 'closed', updated_at = now()
   where status = 'open' and expires_at < now();
  get diagnostics n_rooms = row_count;
  return jsonb_build_object('rate_events_deleted', n_rate, 'rooms_closed', n_rooms);
end $$;

-- Duel/board rounds have no setter/guesser: membership is by session.
create or replace function private.is_round_member(p_round uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.game_rounds r join public.game_sessions s on s.id = r.session_id
                 where r.id = p_round and auth.uid() in (s.player1_id, s.player2_id));
$$;

-- Lock down execution again (new functions default to PUBLIC execute).
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_room_member(uuid), private.is_session_member(uuid),
  private.is_round_member(uuid), private.round_finished(uuid) to authenticated;
