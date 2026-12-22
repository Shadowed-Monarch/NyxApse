-- =====================================================================
-- NyxAim: earlier progress on join + fair Quick match.
-- Run AFTER schema.sql and friends.sql:  SQL Editor -> New query -> paste all -> Run.
-- It is safe to run again, and it keeps every player and room.
--
--  1. import_history   : when someone joins the leaderboard, what they had already
--                        played (wins, Brain Power, best levels) is added to their profile once.
--  2. quick_match      : automatic matchmaking. Everyone in the match gets the SAME level:
--                        the highest level the weakest player has cleared. It never changes
--                        during the match. The match starts by itself.
--  3. coins            : winners of a quick match are paid coins (see room_finalize below).
-- =====================================================================

alter table public.rooms   add column if not exists auto boolean not null default false;
create index if not exists rooms_auto_open on public.rooms (game, created_at) where auto and status = 'lobby';

alter table public.players add column if not exists hist_done   boolean not null default false;
alter table public.players add column if not exists hist_maxlvl jsonb   not null default '{}'::jsonb;

-- ---------- helpers ----------
-- per game, the higher of two level maps  ({"math":12} + {"math":20,"aim":3} -> {"math":20,"aim":3})
create or replace function public.merge_lvl(a jsonb, b jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(s.k, greatest(coalesce((coalesce(a, '{}'::jsonb) ->> s.k)::int, 0),
                                                 coalesce((coalesce(b, '{}'::jsonb) ->> s.k)::int, 0))), '{}'::jsonb)
  from (select jsonb_object_keys(coalesce(a, '{}'::jsonb)) as k
        union
        select jsonb_object_keys(coalesce(b, '{}'::jsonb))) s;
$$;

-- ---------- 1. earlier progress, added once when a player joins ----------
-- It only fills the profile (total Brain Power, total wins, best levels). It does NOT touch the weekly
-- board, divisions or rewards, and the best levels are shown but never used to allow a score.
create or replace function public.import_history(p_bp bigint, p_wins int, p_maxlvl jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid  uuid := auth.uid();
  me   public.players%rowtype;
  v_lv jsonb := '{}'::jsonb;
  k    text;
  n    int;
  v_w  int;
  v_bp bigint;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into me from public.players p where p.id = uid and not p.banned for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_joined'); end if;
  if me.hist_done then return jsonb_build_object('ok', true, 'already', true); end if;

  if jsonb_typeof(coalesce(p_maxlvl, 'null'::jsonb)) = 'object' then
    for k in select jsonb_object_keys(p_maxlvl) loop
      if jsonb_exists('{"grammar":1,"math":1,"dots":1,"memory":1,"focus":1,"aim":1,"reflex":1,"odd":1,"nback":1,"seq":1,"react":1,"simon":1,"anagram":1,"typing":1,"sort":1,"color":1,"chain":1,"image":1,"recall":1}'::jsonb, k) then
        begin n := (p_maxlvl ->> k)::int; exception when others then n := null; end;
        if n is not null and n >= 1 then v_lv := v_lv || jsonb_build_object(k, least(n, 10000)); end if;
      end if;
    end loop;
  end if;
  v_w  := least(greatest(coalesce(p_wins, 0), 0), 20000);
  v_bp := least(greatest(coalesce(p_bp, 0), 0), v_w::bigint * 650);     -- 650 = the biggest reward one win can give

  update public.players
     set total_bp = total_bp + v_bp, total_wins = total_wins + v_w,
         hist_maxlvl = v_lv, hist_done = true
   where id = uid;
  return jsonb_build_object('ok', true, 'bp', v_bp, 'wins', v_w);
end $$;

-- my own summary and other players' profiles now include the earlier best levels
create or replace function public.get_me()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r   public.players;
  v_c int;
begin
  perform public.settle();
  select * into r from public.players p where p.id = uid and not p.banned;
  if not found then return jsonb_build_object('joined', false); end if;
  select count(*)::int into v_c from public.season_hist sh
   where sh.player_id = uid and least(sh.dv / 3, 6) = least(r.peak_dv / 3, 6);
  return jsonb_build_object('joined', true, 'dv', r.dv, 'peak', r.peak_dv,
    'best_tier', least(r.peak_dv / 3, 6), 'best_cnt', v_c,
    'total_bp', r.total_bp, 'total_wins', r.total_wins, 'maxlvl', public.merge_lvl(r.maxlvl, r.hist_maxlvl));
end $$;

create or replace function public.get_profile(p_nick text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r   public.players;
  v_c int;
begin
  if auth.uid() is null then return jsonb_build_object('found', false); end if;
  select * into r from public.players p
   where lower(p.nickname) = lower(coalesce(p_nick, '')) and not p.banned and not p.flagged;
  if not found then return jsonb_build_object('found', false); end if;
  select count(*)::int into v_c from public.season_hist sh
   where sh.player_id = r.id and least(sh.dv / 3, 6) = least(r.peak_dv / 3, 6);
  return jsonb_build_object('found', true, 'nick', r.nickname, 'avatar', r.avatar,
    'dv', r.dv, 'peak', r.peak_dv, 'best_tier', least(r.peak_dv / 3, 6), 'best_cnt', v_c,
    'total_bp', r.total_bp, 'total_wins', r.total_wins, 'maxlvl', public.merge_lvl(r.maxlvl, r.hist_maxlvl));
end $$;

-- ---------- 2. matchmaking ----------
-- Closes stale lobbies, starts quick-match rooms by themselves, settles expired matches, tidies old rooms.
-- (replaces the version in friends.sql: the first part is unchanged, the quick-match part is new)
create or replace function public.sweep_rooms()
returns void language plpgsql security definer set search_path = public as $$
declare
  rec  record;
  v_n  int;
  v_2nd timestamptz;
begin
  update public.rooms set status = 'cancelled', finished_at = now()
   where status = 'lobby' and created_at < now() - interval '2 hours';
  update public.rooms set status = 'cancelled', finished_at = now()     -- nobody joined a quick match in 10 minutes
   where status = 'lobby' and auto and created_at < now() - interval '10 minutes';

  -- a quick-match room starts when it is full, or (free-for-all) 12 seconds after a second player has joined
  for rec in select r.id, r.mode, r.capacity, r.host from public.rooms r where r.status = 'lobby' and r.auto loop
    select count(*)::int into v_n from public.room_players rp where rp.room = rec.id;
    select rp.joined_at into v_2nd from public.room_players rp where rp.room = rec.id order by rp.joined_at asc offset 1 limit 1;
    if v_n >= rec.capacity or (rec.mode = 'ffa' and v_n >= 2 and v_2nd <= now() - interval '12 seconds') then
      update public.rooms set status = 'live', started_at = now(), ends_at = now() + interval '5 minutes'
       where id = rec.id and status = 'lobby';
      if found then
        insert into public.room_chat (room, player, kind, body) values (rec.id, rec.host, 'system', 'start');
      end if;
    end if;
  end loop;

  for rec in select id from public.rooms where status = 'live' and ends_at is not null and ends_at <= now() loop
    perform public.room_finalize(rec.id);
  end loop;

  delete from public.room_invites ri using public.rooms r
   where ri.room = r.id and (r.status in ('done', 'cancelled') or r.created_at < now() - interval '2 hours');
  delete from public.rooms where status in ('done', 'cancelled') and coalesce(finished_at, created_at) < now() - interval '1 day';
end $$;

-- Quick match: join a fair open match for this game, or open one and wait.
-- Fair = same level for everyone (the highest level the weakest player has cleared). Players must start within
-- about a quarter of each other's level; every minute a room waits, that gap widens by another quarter. Divisions must still be within one ladder step.
create or replace function public.quick_match(
  p_game text, p_mode text default 'ffa', p_team_size int default null, p_capacity int default 4)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid  uuid := auth.uid();
  me   public.players%rowtype;
  r    public.rooms%rowtype;
  v_my int;
  v_cap int;
  v_id uuid;
  v_t0 int; v_t1 int; v_team int := 0;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into me from public.players p where p.id = uid and not p.banned;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_joined'); end if;
  if not jsonb_exists('{"grammar":1,"math":1,"dots":1,"memory":1,"focus":1,"aim":1,"reflex":1,"odd":1,"nback":1,"seq":1,"react":1,"simon":1,"anagram":1,"typing":1,"sort":1,"color":1,"chain":1,"image":1,"recall":1}'::jsonb, coalesce(p_game, '')) then
    return jsonb_build_object('ok', false, 'error', 'bad_game');
  end if;
  if p_mode = 'team' then
    if p_team_size is null or p_team_size not in (1, 2, 3) then return jsonb_build_object('ok', false, 'error', 'bad_mode'); end if;
    v_cap := p_team_size * 2;
  elsif p_mode = 'ffa' then
    v_cap := least(10, greatest(2, coalesce(p_capacity, 4)));
  else
    return jsonb_build_object('ok', false, 'error', 'bad_mode');
  end if;

  perform pg_advisory_xact_lock(hashtext('quick_match:' || p_game));   -- two people searching at once meet instead of making two rooms
  perform public.sweep_rooms();

  select rr.* into r from public.rooms rr join public.room_players rp on rp.room = rr.id
   where rp.player = uid and rr.status in ('lobby', 'live') limit 1;
  if found then   -- already in a match or lobby: just show it
    return jsonb_build_object('ok', true, 'room', r.id, 'level', r.level, 'already', true, 'joined', true);
  end if;

  v_my := greatest(1, coalesce((public.merge_lvl(me.maxlvl, me.hist_maxlvl) ->> p_game)::int, 1));   -- my highest cleared level

  select rr.* into r from public.rooms rr
   where rr.status = 'lobby' and rr.auto and rr.is_public and rr.game = p_game and rr.mode = p_mode
     and (p_mode = 'ffa' or rr.team_size = p_team_size)
     and (select count(*) from public.room_players rp where rp.room = rr.id) < rr.capacity
     and public.dv_ok(rr.id, me.dv)
     and abs(rr.level - v_my) <= greatest(2, ceil(least(rr.level, v_my) * (0.25 + 0.25 * extract(epoch from (now() - rr.created_at)) / 60.0))::int)   -- the gap allowed grows the longer the room waits
   order by (select count(*) from public.room_players rp where rp.room = rr.id) desc, rr.created_at asc
   limit 1 for update of rr skip locked;

  if found then
    if r.mode = 'team' then
      select (count(*) filter (where team = 0))::int, (count(*) filter (where team = 1))::int
        into v_t0, v_t1 from public.room_players where room = r.id;
      v_team := case when v_t0 <= v_t1 then 0 else 1 end;
    end if;
    insert into public.room_players (room, player, team, ready) values (r.id, uid, v_team, true);
    update public.rooms set level = least(level, v_my) where id = r.id returning level into r.level;   -- one level for everybody
    insert into public.room_chat (room, player, kind, body) values (r.id, uid, 'system', 'joined');
    perform public.sweep_rooms();     -- a full room starts right away
    return jsonb_build_object('ok', true, 'room', r.id, 'level', r.level, 'joined', true);
  end if;

  insert into public.rooms (host, game, level, mode, team_size, capacity, is_public, auto)
  values (uid, p_game, v_my, p_mode, case when p_mode = 'team' then p_team_size else null end, v_cap, true, true)
  returning id into v_id;
  insert into public.room_players (room, player, team, ready) values (v_id, uid, 0, true);
  return jsonb_build_object('ok', true, 'room', v_id, 'level', v_my, 'joined', false);
end $$;

-- If the host of a quick match leaves the lobby, the match goes on with the next player as host.
-- (replaces leave_room from friends.sql: only the lobby part changed)
create or replace function public.leave_room(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r   public.rooms%rowtype;
  v_next uuid;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into r from public.rooms where id = p_room;
  if not found then return jsonb_build_object('ok', true); end if;
  if not exists (select 1 from public.room_players where room = p_room and player = uid) then
    return jsonb_build_object('ok', true);
  end if;
  if r.status = 'lobby' then
    if r.host = uid then
      select rp.player into v_next from public.room_players rp
       where rp.room = p_room and rp.player <> uid order by rp.joined_at asc limit 1;
      if r.auto and v_next is not null then
        update public.rooms set host = v_next where id = p_room;
        delete from public.room_players where room = p_room and player = uid;
        insert into public.room_chat (room, player, kind, body) values (p_room, v_next, 'system', 'left');
      else
        delete from public.rooms where id = p_room;            -- the whole lobby goes with the host
      end if;
    else
      delete from public.room_players where room = p_room and player = uid;
      insert into public.room_chat (room, player, kind, body) values (p_room, uid, 'system', 'left');
    end if;
  elsif r.status = 'live' then
    update public.room_players set finished_at = coalesce(finished_at, now())
     where room = p_room and player = uid;                   -- leaving a live match = forfeit
    perform public.room_finalize(p_room);
  else
    delete from public.room_players where room = p_room and player = uid;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 3. coins for winners ----------
-- Friend rooms pay exactly as before. Quick matches pay the WINNER well (120 + 2 per level, up to +100),
-- everyone else a small thank-you (25), and a player who did not finish 10. A win only pays the big amount
-- when at least 2 players finished, and one player can collect at most 20 big prizes a day.
create or replace function public.room_finalize(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r public.rooms%rowtype;
  v_missing int;
  v_fin int;
  v_win int;
  v_bonus int;
begin
  select * into r from public.rooms where id = p_room for update;
  if not found or r.status <> 'live' then return; end if;

  select count(*)::int into v_missing from public.room_players rp
   where rp.room = p_room and rp.finished_at is null;
  if v_missing > 0 and (r.ends_at is null or r.ends_at > now()) then return; end if;

  update public.rooms set status = 'done', finished_at = now() where id = p_room;

  select count(*)::int into v_fin from public.room_players rp where rp.room = p_room and rp.secs is not null;
  v_bonus := least(r.level, 50) * 2;

  if r.mode = 'ffa' then
    with ranked as (
      select rp.player, rp.secs,
             row_number() over (order by coalesce(rp.secs, 1e9) asc, rp.finished_at asc nulls last) as place
      from public.room_players rp where rp.room = p_room
    )
    insert into public.rewards (player_id, ref, label, coins)
    select q.player, 'c:' || p_room::text,
           (case when r.auto then 'Match: ' else 'Challenge: ' end) || r.game || ' #' || q.place,
           case
             when r.auto then
               case when q.secs is null then 10
                    when q.place = 1 and v_fin >= 2
                         and (select count(*) from public.rewards x where x.player_id = q.player and x.ref like 'c:%'
                                 and x.coins >= 120 and x.created_at > now() - interval '1 day') < 20 then 120 + v_bonus
                    else 25 end
             else case when q.secs is null then 15 when q.place = 1 then 120 when q.place = 2 then 80 when q.place = 3 then 60 else 40 end
           end
    from ranked q
    on conflict (player_id, ref) do nothing;
  else
    select rp.team into v_win from public.room_players rp where rp.room = p_room
     group by rp.team
     order by sum(coalesce(rp.secs, 1200)) asc, min(rp.finished_at) asc
     limit 1;
    insert into public.rewards (player_id, ref, label, coins)
    select rp.player, 'c:' || p_room::text,
           (case when r.auto then 'Match: ' else 'Challenge: ' end) || r.game || (case when rp.team = v_win then ' · win' else '' end),
           case
             when r.auto then
               case when rp.team = v_win and v_fin >= 2 and rp.secs is not null
                         and (select count(*) from public.rewards x where x.player_id = rp.player and x.ref like 'c:%'
                                 and x.coins >= 120 and x.created_at > now() - interval '1 day') < 20 then 120 + v_bonus
                    when rp.secs is null then 10
                    else 25 end
             else case when rp.team = v_win then 100 else 50 end
           end
    from public.room_players rp where rp.room = p_room
    on conflict (player_id, ref) do nothing;
  end if;
end $$;

-- ---------- who may call what ----------
revoke all on function public.merge_lvl(jsonb, jsonb)                     from public, anon, authenticated;
revoke all on function public.import_history(bigint, int, jsonb)          from public, anon;
revoke all on function public.quick_match(text, text, int, int)           from public, anon;
grant execute on function public.import_history(bigint, int, jsonb)       to authenticated;
grant execute on function public.quick_match(text, text, int, int)        to authenticated;
revoke all on function public.sweep_rooms()                               from public, anon, authenticated;
revoke all on function public.room_finalize(uuid)                         from public, anon, authenticated;
