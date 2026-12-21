-- Emoji reactions during a game. Stored in chat_messages (the Phase 4 chat
-- table) with a fixed allow-list, so no free text exists yet.
create function private.react(p_user uuid, p_room uuid, p_emoji text) returns jsonb
language plpgsql as $$
begin
  perform private.require_member(p_user, p_room);
  if p_emoji not in ('👏','😂','😮','🔥','❤️','😭','🤔','😈') then
    perform private.err('INVALID_REACTION', 'Unsupported reaction');
  end if;
  perform private.rate_check(p_user, 'react', 20, interval '1 minute', interval '700 milliseconds');
  insert into public.chat_messages(room_id, user_id, body) values (p_room, p_user, p_emoji);
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function private.react(uuid, uuid, text) from public, anon, authenticated;
