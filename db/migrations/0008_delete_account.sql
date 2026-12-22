-- 0008: account deletion
--
-- Deleting an account removes the person, not the games they played:
--   * open rooms are left and any game in progress is forfeited to the opponent;
--   * profile, email, friendships, chat messages, custom questions and stats are removed;
--   * shared game records (moves, seals, results, audit log) are write-once and are part
--     of the opponent's verifiable history, so they stay — attributed to "Deleted player";
--   * on Supabase, the sign-in account (auth.users) is removed, so signing in again
--     starts a brand-new account. The old id can never sign back in.

alter table public.users add column if not exists deleted_at timestamptz;

-- Removes the Supabase sign-in record. A no-op where there is no auth schema (local/embedded).
-- SECURITY DEFINER: the app's database role has no rights on the auth schema itself.
create or replace function private.delete_auth_user(p_user uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if to_regclass('auth.users') is not null then
    execute 'delete from auth.users where id = $1' using p_user;
  end if;
end $$;
revoke execute on function private.delete_auth_user(uuid) from public;

create or replace function private.delete_account(p_user uuid) returns jsonb
language plpgsql as $$
declare v_room uuid; v_forfeited int := 0;
begin
  perform 1 from public.users where id = p_user and deleted_at is null for update;
  if not found then perform private.err('UNAUTHENTICATED', 'This account no longer exists'); end if;

  -- 1. leave every room; a game in progress is forfeited to the opponent
  for v_room in select room_id from public.room_players where user_id = p_user loop
    if exists (select 1 from public.game_sessions where room_id = v_room and status = 'active') then
      v_forfeited := v_forfeited + 1;
    end if;
    perform private.leave_room(p_user, v_room);
  end loop;

  -- 2. personal data
  delete from public.friendships where p_user in (user_id, friend_id);
  delete from public.chat_messages where user_id = p_user;
  delete from public.custom_questions where author_id = p_user;
  delete from public.player_game_stats where user_id = p_user;
  delete from public.player_statistics where user_id = p_user;
  delete from private.rate_events where user_id = p_user;

  -- 3. anonymise what must stay for the opponent's history and proofs
  update public.player_profiles set nickname = 'Deleted player', avatar = 'nova', updated_at = now() where user_id = p_user;
  update public.users set email = null, is_guest = true, deleted_at = now() where id = p_user;

  -- 4. the sign-in account
  perform private.delete_auth_user(p_user);

  return jsonb_build_object('ok', true, 'forfeited', v_forfeited);
end $$;

-- A deleted id is never recreated or reused.
alter function private.ensure_user(uuid, boolean, text, text, text) rename to ensure_user_base;
create function private.ensure_user(p_user uuid, p_is_guest boolean, p_email text,
                                    p_nickname text, p_avatar text) returns jsonb
language plpgsql as $$
begin
  if exists (select 1 from public.users where id = p_user and deleted_at is not null) then
    perform private.err('UNAUTHENTICATED', 'This account was deleted');
  end if;
  return private.ensure_user_base(p_user, p_is_guest, p_email, p_nickname, p_avatar);
end $$;

-- Nobody can befriend a deleted player.
alter function private.friend_request(uuid, uuid) rename to friend_request_base;
create function private.friend_request(p_user uuid, p_friend uuid) returns jsonb
language plpgsql as $$
begin
  if exists (select 1 from public.users where id = p_friend and deleted_at is not null) then
    perform private.err('NOT_FOUND', 'That player deleted their account');
  end if;
  return private.friend_request_base(p_user, p_friend);
end $$;

-- pin search paths and lock execution down, as for every other private function
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'private' and p.proname in ('delete_account', 'ensure_user', 'ensure_user_base', 'friend_request', 'friend_request_base')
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
