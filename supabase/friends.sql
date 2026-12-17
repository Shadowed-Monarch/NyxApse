-- =====================================================================
-- NyxApse Friend Challenges: friends, online presence, rooms and matches.
-- Run this in Supabase AFTER schema.sql:
--   SQL Editor -> New query -> paste this whole file -> Run.
-- It is safe to run again (create if not exists / create or replace).
--
-- Everything goes through functions (Row Level Security is on with no
-- policies), exactly like schema.sql, so nobody can read or write the
-- tables directly. Every rule is checked on the server.
-- =====================================================================

-- ---------- extra profile columns ----------
alter table public.players add column if not exists friend_code text;   -- short code friends can type
alter table public.players add column if not exists last_seen   timestamptz;
create unique index if not exists players_friend_code on public.players (friend_code) where friend_code is not null;

-- ---------- tables ----------
create table if not exists public.friend_req (        -- a pending friend request
  from_id uuid not null references public.players (id) on delete cascade on update cascade,
  to_id   uuid not null references public.players (id) on delete cascade on update cascade,
  ts      timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create table if not exists public.friends (           -- a confirmed friendship (a < b, so one row per pair)
  a     uuid not null references public.players (id) on delete cascade on update cascade,
  b     uuid not null references public.players (id) on delete cascade on update cascade,
  since timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index if not exists friends_b on public.friends (b);
create index if not exists friend_req_to on public.friend_req (to_id);

create table if not exists public.rooms (
  id         uuid primary key default gen_random_uuid(),
  host       uuid not null references public.players (id) on delete cascade on update cascade,
  game       text not null,
  level      int  not null check (level between 1 and 10000),
  mode       text not null check (mode in ('ffa', 'team')),
  team_size  int  check (team_size between 1 and 3),
  capacity   int  not null check (capacity between 2 and 10),
  is_public  boolean not null default true,
  status     text not null default 'lobby' check (status in ('lobby', 'live', 'done', 'cancelled')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ends_at    timestamptz,
  finished_at timestamptz
);
alter table public.rooms drop constraint if exists rooms_shape;
alter table public.rooms add constraint rooms_shape check (
  (mode = 'ffa'  and team_size is null     and capacity between 2 and 10) or
  (mode = 'team' and team_size between 1 and 3 and capacity = team_size * 2)
);
create index if not exists rooms_open on public.rooms (status, created_at desc);

create table if not exists public.room_players (
  room        uuid not null references public.rooms (id) on delete cascade on update cascade,
  player      uuid not null references public.players (id) on delete cascade on update cascade,
  team        int  not null default 0,
  ready       boolean not null default false,
  secs        real,                       -- the player's fastest clean clear
  finished_at timestamptz,
  joined_at   timestamptz not null default now(),
  primary key (room, player)
);
create index if not exists room_players_player on public.room_players (player, joined_at desc);

create table if not exists public.room_invites (
  room   uuid not null references public.rooms (id) on delete cascade on update cascade,
  player uuid not null references public.players (id) on delete cascade on update cascade,
  by_id  uuid not null references public.players (id) on delete cascade on update cascade,
  ts     timestamptz not null default now(),
  primary key (room, player)
);
create index if not exists room_invites_player on public.room_invites (player);

create table if not exists public.room_chat (         -- preset messages and emoji only (no free text)
  id     bigint generated always as identity primary key,
  room   uuid not null references public.rooms (id) on delete cascade on update cascade,
  player uuid not null references public.players (id) on delete cascade on update cascade,
  kind   text not null check (kind in ('preset', 'emoji', 'system')),
  body   text not null,
  ts     timestamptz not null default now()
);
create index if not exists room_chat_room on public.room_chat (room, id);

-- ---------- Row Level Security: on, with no policies (functions only) ----------
alter table public.friend_req   enable row level security;
alter table public.friends      enable row level security;
alter table public.rooms        enable row level security;
alter table public.room_players enable row level security;
alter table public.room_invites enable row level security;
alter table public.room_chat    enable row level security;

-- =====================================================================
-- helpers (not callable from the app)
-- =====================================================================

-- A short code using letters/digits that are hard to confuse (no O/0, I/1).
create or replace function public.new_friend_code()
returns text language plpgsql security definer set search_path = public as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text; i int; j int;
begin
  for i in 1..40 loop
    c := '';
    for j in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    if not exists (select 1 from public.players where friend_code = c) then return c; end if;
  end loop;
  return 'F' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
end $$;

create or replace function public.ensure_code(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  select friend_code into c from public.players where id = p_id;
  if c is null then
    update public.players set friend_code = public.new_friend_code() where id = p_id and friend_code is null;
    select friend_code into c from public.players where id = p_id;
  end if;
  return c;
end $$;

-- The division rule: in a room, the highest and lowest division may be at
-- most one ladder step apart. (Bronze 2 + Bronze 3 OK, Bronze 1 + Bronze 3 not.)
create or replace function public.dv_ok(p_room uuid, p_dv int)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_min int; v_max int;
begin
  select min(p.dv), max(p.dv) into v_min, v_max
  from public.room_players rp join public.players p on p.id = rp.player
  where rp.room = p_room;
  if v_min is null then return true; end if;
  return abs(coalesce(p_dv, 0) - v_min) <= 1 and abs(coalesce(p_dv, 0) - v_max) <= 1;
end $$;

-- Close stale lobbies, settle expired matches, and tidy old rooms.
create or replace function public.sweep_rooms()
returns void language plpgsql security definer set search_path = public as $$
declare rec record;
begin
  update public.rooms set status = 'cancelled', finished_at = now()
   where status = 'lobby' and created_at < now() - interval '2 hours';

  for rec in select id from public.rooms where status = 'live' and ends_at is not null and ends_at <= now() loop
    perform public.room_finalize(rec.id);
  end loop;

  delete from public.room_invites ri using public.rooms r
   where ri.room = r.id and (r.status in ('done', 'cancelled') or r.created_at < now() - interval '2 hours');
  delete from public.rooms where status in ('done', 'cancelled') and coalesce(finished_at, created_at) < now() - interval '1 day';
end $$;

-- Settle a live room once everyone has a result or the clock runs out, and pay coins once.
create or replace function public.room_finalize(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r public.rooms%rowtype;
  v_missing int;
  v_win int;
begin
  select * into r from public.rooms where id = p_room for update;
  if not found or r.status <> 'live' then return; end if;

  select count(*)::int into v_missing from public.room_players rp
   where rp.room = p_room and rp.finished_at is null;
  if v_missing > 0 and (r.ends_at is null or r.ends_at > now()) then return; end if;

  update public.rooms set status = 'done', finished_at = now() where id = p_room;

  if r.mode = 'ffa' then
    with ranked as (
      select rp.player, rp.secs,
             row_number() over (order by coalesce(rp.secs, 1e9) asc, rp.finished_at asc nulls last) as place
      from public.room_players rp where rp.room = p_room
    )
    insert into public.rewards (player_id, ref, label, coins)
    select player, 'c:' || p_room::text,
           'Challenge: ' || r.game || ' #' || place,
           case when secs is null then 15 when place = 1 then 120 when place = 2 then 80 when place = 3 then 60 else 40 end
    from ranked
    on conflict (player_id, ref) do nothing;
  else
    select rp.team into v_win from public.room_players rp where rp.room = p_room
     group by rp.team
     order by sum(coalesce(rp.secs, 1200)) asc, min(rp.finished_at) asc
     limit 1;
    insert into public.rewards (player_id, ref, label, coins)
    select rp.player, 'c:' || p_room::text,
           'Challenge: ' || r.game || (case when rp.team = v_win then ' · win' else '' end),
           case when rp.team = v_win then 100 else 50 end
    from public.room_players rp where rp.room = p_room
    on conflict (player_id, ref) do nothing;
  end if;
end $$;

-- =====================================================================
-- app functions: friends, presence, rooms
-- =====================================================================

-- Everything the Friends screen needs in one call (also marks me online).
create or replace function public.social_state()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid     uuid := auth.uid();
  me      public.players%rowtype;
  v_code  text;
  v_friends jsonb := '[]'::jsonb;
  v_in      jsonb := '[]'::jsonb;
  v_out     jsonb := '[]'::jsonb;
  v_invites jsonb := '[]'::jsonb;
  v_room    uuid;
  v_room_json jsonb := null;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  perform public.sweep_rooms();
  select * into me from public.players p where p.id = uid and not p.banned;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_joined'); end if;
  v_code := public.ensure_code(uid);
  update public.players set last_seen = now() where id = uid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'nick', p.nickname, 'avatar', p.avatar, 'dv', p.dv,
           'online', coalesce(p.last_seen > now() - interval '90 seconds', false)
         ) order by coalesce(p.last_seen > now() - interval '90 seconds', false) desc, lower(p.nickname)), '[]'::jsonb)
    into v_friends
    from public.friends f
    join public.players p on p.id = case when f.a = uid then f.b else f.a end
   where (f.a = uid or f.b = uid) and not p.banned;

  select coalesce(jsonb_agg(jsonb_build_object('nick', p.nickname, 'avatar', p.avatar, 'dv', p.dv) order by fr.ts desc), '[]'::jsonb)
    into v_in
    from public.friend_req fr join public.players p on p.id = fr.from_id
   where fr.to_id = uid and not p.banned;

  select coalesce(jsonb_agg(jsonb_build_object('nick', p.nickname, 'avatar', p.avatar, 'dv', p.dv) order by fr.ts desc), '[]'::jsonb)
    into v_out
    from public.friend_req fr join public.players p on p.id = fr.to_id
   where fr.from_id = uid and not p.banned;

  select coalesce(jsonb_agg(jsonb_build_object(
           'room', r.id, 'game', r.game, 'level', r.level, 'mode', r.mode, 'team_size', r.team_size,
           'capacity', r.capacity,
           'by', p.nickname, 'avatar', p.avatar,
           'players', (select count(*)::int from public.room_players rp where rp.room = r.id)
         ) order by ri.ts desc), '[]'::jsonb)
    into v_invites
    from public.room_invites ri
    join public.rooms r on r.id = ri.room and r.status = 'lobby' and r.created_at > now() - interval '2 hours'
    join public.players p on p.id = ri.by_id
   where ri.player = uid;

  select rp.room into v_room
    from public.room_players rp join public.rooms r on r.id = rp.room
   where rp.player = uid and r.status in ('lobby', 'live')
   order by rp.joined_at desc limit 1;
  if v_room is not null then v_room_json := public.room_state(v_room, 0); end if;

  return jsonb_build_object(
    'ok', true,
    'me', jsonb_build_object('nick', me.nickname, 'avatar', me.avatar, 'dv', me.dv, 'code', v_code),
    'friends', v_friends, 'incoming', v_in, 'outgoing', v_out, 'invites', v_invites,
    'room', v_room_json, 'server_now', now()
  );
end $$;

-- Add a friend by their code or nickname. A crossed request becomes a friendship.
create or replace function public.friend_add(p_ident text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  me  public.players%rowtype;
  t   public.players%rowtype;
  v   text := btrim(coalesce(p_ident, ''));
  v_code text;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into me from public.players p where p.id = uid and not p.banned;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_joined'); end if;
  if v = '' then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  v_code := upper(v);
  select * into t from public.players p
   where not p.banned and (p.friend_code = v_code or lower(p.nickname) = lower(v))
   order by (p.friend_code = v_code) desc limit 1;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if t.id = uid then return jsonb_build_object('ok', false, 'error', 'self'); end if;
  if exists (select 1 from public.friends where a = least(uid, t.id) and b = greatest(uid, t.id)) then
    return jsonb_build_object('ok', true, 'already', true, 'nick', t.nickname);
  end if;
  if (select count(*) from public.friend_req where from_id = uid) >= 50 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  if exists (select 1 from public.friend_req where from_id = t.id and to_id = uid) then
    insert into public.friends (a, b) values (least(uid, t.id), greatest(uid, t.id)) on conflict do nothing;
    delete from public.friend_req where (from_id = uid and to_id = t.id) or (from_id = t.id and to_id = uid);
    return jsonb_build_object('ok', true, 'friends', true, 'nick', t.nickname);
  end if;
  insert into public.friend_req (from_id, to_id) values (uid, t.id) on conflict do nothing;
  return jsonb_build_object('ok', true, 'request', true, 'nick', t.nickname);
end $$;

create or replace function public.friend_respond(p_nick text, p_accept boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  t   uuid;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select id into t from public.players
   where lower(nickname) = lower(btrim(coalesce(p_nick, ''))) and not banned;
  if t is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not exists (select 1 from public.friend_req where from_id = t and to_id = uid) then
    return jsonb_build_object('ok', false, 'error', 'no_request');
  end if;
  delete from public.friend_req where from_id = t and to_id = uid;
  if coalesce(p_accept, false) then
    insert into public.friends (a, b) values (least(uid, t), greatest(uid, t)) on conflict do nothing;
    delete from public.friend_req where from_id = uid and to_id = t;
  end if;
  return jsonb_build_object('ok', true, 'friends', coalesce(p_accept, false));
end $$;

create or replace function public.friend_remove(p_nick text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  t   uuid;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select id into t from public.players
   where lower(nickname) = lower(btrim(coalesce(p_nick, ''))) and not banned;
  if t is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  delete from public.friends where a = least(uid, t) and b = greatest(uid, t);
  delete from public.friend_req where (from_id = uid and to_id = t) or (from_id = t and to_id = uid);
  return jsonb_build_object('ok', true);
end $$;

-- Open rooms I can join: same division window as my own, public, with space.
create or replace function public.list_rooms()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid  uuid := auth.uid();
  v_dv int;
  v_rows jsonb;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  perform public.sweep_rooms();
  select dv into v_dv from public.players where id = uid and not banned;
  if v_dv is null then return jsonb_build_object('ok', false, 'error', 'not_joined'); end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'room', r.id, 'game', r.game, 'level', r.level, 'mode', r.mode, 'team_size', r.team_size,
           'capacity', r.capacity, 'players', cnt.n,
           'host', hp.nickname, 'host_avatar', hp.avatar, 'host_dv', hp.dv,
           'mins_ago', floor(extract(epoch from (now() - r.created_at)) / 60)::int
         ) order by r.created_at desc), '[]'::jsonb)
    into v_rows
    from public.rooms r
    join lateral (select count(*)::int as n from public.room_players rp where rp.room = r.id) cnt on true
    join public.players hp on hp.id = r.host
   where r.status = 'lobby' and r.is_public
     and cnt.n < r.capacity
     and not exists (select 1 from public.room_players rp where rp.room = r.id and rp.player = uid)
     and public.dv_ok(r.id, v_dv)
   limit 30;
  return jsonb_build_object('ok', true, 'rooms', v_rows);
end $$;

create or replace function public.create_room(
  p_game text, p_level int, p_mode text, p_team_size int default null,
  p_public boolean default true, p_capacity int default 5)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  me  public.players%rowtype;
  v_cap int;
  v_id  uuid;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into me from public.players p where p.id = uid and not p.banned;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_joined'); end if;
  if not jsonb_exists('{"grammar":1,"math":1,"dots":1,"memory":1,"focus":1,"aim":1,"reflex":1,"odd":1,"nback":1,"seq":1,"react":1,"simon":1,"anagram":1,"typing":1,"sort":1,"color":1,"chain":1,"image":1,"recall":1}'::jsonb, coalesce(p_game, '')) then
    return jsonb_build_object('ok', false, 'error', 'bad_game');
  end if;
  if p_level is null or p_level < 1 or p_level > 10000 then
    return jsonb_build_object('ok', false, 'error', 'bad_level');
  end if;
  perform public.sweep_rooms();
  if exists (select 1 from public.room_players rp join public.rooms r on r.id = rp.room
              where rp.player = uid and r.status in ('lobby', 'live')) then
    return jsonb_build_object('ok', false, 'error', 'already_in_room');
  end if;
  if p_mode = 'team' then
    if p_team_size is null or p_team_size not in (1, 2, 3) then
      return jsonb_build_object('ok', false, 'error', 'bad_mode');
    end if;
    v_cap := p_team_size * 2;
  elsif p_mode = 'ffa' then
    v_cap := least(10, greatest(2, coalesce(p_capacity, 5)));
  else
    return jsonb_build_object('ok', false, 'error', 'bad_mode');
  end if;
  insert into public.rooms (host, game, level, mode, team_size, capacity, is_public)
  values (uid, p_game, p_level, p_mode, case when p_mode = 'team' then p_team_size else null end, v_cap, coalesce(p_public, true))
  returning id into v_id;
  insert into public.room_players (room, player, team) values (v_id, uid, 0);
  return jsonb_build_object('ok', true, 'room', v_id);
end $$;

create or replace function public.join_room(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  me  public.players%rowtype;
  r   public.rooms%rowtype;
  v_n int; v_t0 int; v_t1 int; v_team int := 0;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into me from public.players p where p.id = uid and not p.banned;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_joined'); end if;
  perform public.sweep_rooms();
  select * into r from public.rooms where id = p_room for update;   -- serialise joins: capacity and division stay exact
  if not found then return jsonb_build_object('ok', false, 'error', 'no_room'); end if;
  if r.status <> 'lobby' then
    return jsonb_build_object('ok', false, 'error', case when r.status = 'live' then 'already_started' else 'closed' end);
  end if;
  if exists (select 1 from public.room_players where room = p_room and player = uid) then
    return jsonb_build_object('ok', true, 'room', p_room, 'already', true);
  end if;
  if exists (select 1 from public.room_players rp join public.rooms r2 on r2.id = rp.room
              where rp.player = uid and r2.status = 'live') then
    return jsonb_build_object('ok', false, 'error', 'in_live_room');
  end if;
  select count(*)::int into v_n from public.room_players where room = p_room;
  if v_n >= r.capacity then return jsonb_build_object('ok', false, 'error', 'full'); end if;
  if not public.dv_ok(p_room, me.dv) then return jsonb_build_object('ok', false, 'error', 'division'); end if;

  -- joining a room closes any other lobby I was waiting in
  delete from public.rooms where host = uid and status = 'lobby';
  delete from public.room_players rp using public.rooms r2
   where rp.room = r2.id and rp.player = uid and r2.status = 'lobby';

  if r.mode = 'team' then
    select (count(*) filter (where team = 0))::int, (count(*) filter (where team = 1))::int
      into v_t0, v_t1 from public.room_players where room = p_room;
    v_team := case when v_t0 <= v_t1 then 0 else 1 end;
  end if;
  insert into public.room_players (room, player, team) values (p_room, uid, v_team);
  delete from public.room_invites where room = p_room and player = uid;
  insert into public.room_chat (room, player, kind, body) values (p_room, uid, 'system', 'joined');
  return jsonb_build_object('ok', true, 'room', p_room);
end $$;

create or replace function public.leave_room(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r   public.rooms%rowtype;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into r from public.rooms where id = p_room;
  if not found then return jsonb_build_object('ok', true); end if;
  if not exists (select 1 from public.room_players where room = p_room and player = uid) then
    return jsonb_build_object('ok', true);
  end if;
  if r.status = 'lobby' then
    if r.host = uid then
      delete from public.rooms where id = p_room;            -- the whole lobby goes with the host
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

create or replace function public.set_ready(p_room uuid, p_ready boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r   public.rooms%rowtype;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into r from public.rooms where id = p_room;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_room'); end if;
  if r.status <> 'lobby' then return jsonb_build_object('ok', false, 'error', 'not_lobby'); end if;
  update public.room_players set ready = coalesce(p_ready, false) where room = p_room and player = uid;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.start_room(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r   public.rooms%rowtype;
  v_n int; v_ready int;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into r from public.rooms where id = p_room for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_room'); end if;
  if r.host <> uid then return jsonb_build_object('ok', false, 'error', 'not_host'); end if;
  if r.status <> 'lobby' then return jsonb_build_object('ok', false, 'error', 'already'); end if;
  select count(*)::int, (count(*) filter (where ready))::int into v_n, v_ready
    from public.room_players where room = p_room;
  if r.mode = 'team' then
    if v_n < r.capacity then
      return jsonb_build_object('ok', false, 'error', 'need_players', 'need', r.capacity, 'have', v_n);
    end if;
  elsif v_n < 2 then
    return jsonb_build_object('ok', false, 'error', 'need_players', 'need', 2, 'have', v_n);   -- a free-for-all needs at least 2
  end if;
  if v_ready < v_n then
    return jsonb_build_object('ok', false, 'error', 'not_ready', 'ready', v_ready, 'have', v_n);
  end if;
  update public.rooms set status = 'live', started_at = now(), ends_at = now() + interval '5 minutes'
   where id = p_room;
  insert into public.room_chat (room, player, kind, body) values (p_room, uid, 'system', 'start');
  return jsonb_build_object('ok', true);
end $$;

-- Poll a room: players, chat after a given id, and the winning team.
create or replace function public.room_state(p_room uuid, p_after bigint default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r   public.rooms%rowtype;
  v_players jsonb;
  v_chat    jsonb;
  v_winner  int;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into r from public.rooms where id = p_room;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_room'); end if;
  if not exists (select 1 from public.room_players where room = p_room and player = uid) then
    return jsonb_build_object('ok', false, 'error', 'not_in_room');
  end if;
  if r.status = 'live' then
    perform public.room_finalize(p_room);
    select * into r from public.rooms where id = p_room;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'nick', p.nickname, 'avatar', p.avatar, 'dv', p.dv,
           'team', rp.team, 'ready', rp.ready, 'secs', rp.secs,
           'host', rp.player = r.host, 'me', rp.player = uid,
           'online', coalesce(p.last_seen > now() - interval '90 seconds', false)
         ) order by rp.team asc, coalesce(rp.secs, 1e9) asc, rp.joined_at asc), '[]'::jsonb)
    into v_players
    from public.room_players rp join public.players p on p.id = rp.player
   where rp.room = p_room;

  if r.mode = 'team' and r.status = 'done' then
    select rp.team into v_winner from public.room_players rp where rp.room = p_room
     group by rp.team order by sum(coalesce(rp.secs, 1200)) asc, min(rp.finished_at) asc limit 1;
  end if;

  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_chat from (
    select jsonb_build_object('id', c.id, 'kind', c.kind, 'body', c.body, 'nick', p.nickname, 'avatar', p.avatar) as x
      from public.room_chat c join public.players p on p.id = c.player
     where c.room = p_room and c.id > coalesce(p_after, 0)
     order by c.id limit 50
  ) q;

  return jsonb_build_object(
    'ok', true,
    'room', jsonb_build_object(
      'id', r.id, 'game', r.game, 'level', r.level, 'mode', r.mode, 'team_size', r.team_size,
      'capacity', r.capacity, 'status', r.status, 'host', r.host, 'me_host', r.host = uid,
      'is_public', r.is_public,
      'created_at', r.created_at, 'started_at', r.started_at, 'ends_at', r.ends_at,
      'starts_in', greatest(0, coalesce(extract(epoch from (r.started_at - now()))::int, 0)),
      'ends_in',   greatest(0, coalesce(extract(epoch from (r.ends_at - now()))::int, 0))
    ),
    'players', v_players, 'chat', v_chat, 'winner', v_winner, 'server_now', now()
  );
end $$;

-- A finished clean run. The fastest time is kept; a slower retry is ignored.
create or replace function public.room_finish(p_room uuid, p_secs real)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r   public.rooms%rowtype;
  v_min real;
  v_cur real;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into r from public.rooms where id = p_room;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_room'); end if;
  if r.status <> 'live' then return jsonb_build_object('ok', false, 'error', 'not_live'); end if;
  if r.ends_at is not null and now() > r.ends_at then return jsonb_build_object('ok', false, 'error', 'too_late'); end if;
  if not exists (select 1 from public.room_players where room = p_room and player = uid) then
    return jsonb_build_object('ok', false, 'error', 'not_in_room');
  end if;
  v_min := case r.game
    when 'grammar' then 8 when 'math' then 5 when 'dots' then 1.5 when 'memory' then 2.5
    when 'focus' then 4 when 'aim' then 3 when 'odd' then 3 when 'nback' then 25
    when 'seq' then 3 when 'react' then 3 when 'simon' then 2 when 'anagram' then 4
    when 'reflex' then 17 when 'typing' then 10 when 'sort' then 2 when 'color' then 4
    when 'chain' then 5 when 'image' then 4 when 'recall' then 3 else 3 end;   -- same fastest-believable times as schema.sql
  if p_secs is null or p_secs < v_min or p_secs > 1800 then
    return jsonb_build_object('ok', false, 'error', 'bad_time');
  end if;
  select secs into v_cur from public.room_players where room = p_room and player = uid;
  if v_cur is not null then
    if p_secs >= v_cur then return jsonb_build_object('ok', true, 'best', v_cur, 'kept', true); end if;
  end if;
  update public.room_players set secs = p_secs, finished_at = now() where room = p_room and player = uid;
  perform public.room_finalize(p_room);
  return jsonb_build_object('ok', true, 'best', p_secs);
end $$;

-- Preset messages and emoji only; no free text ever reaches the database.
create or replace function public.send_chat(p_room uuid, p_kind text, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  presets text[] := array['hi', 'gl', 'gg', 'wp', 'ready', 'wait', 'nice', 'almost', 'lol', 'oops', 'brb', 'ty'];
  emojis  text[] := array['👍', '🔥', '😂', '😮', '😭', '💪', '👏', '🎉', '🤝', '😎'];
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if not exists (select 1 from public.room_players rp join public.rooms r on r.id = rp.room
                  where rp.room = p_room and rp.player = uid and r.status in ('lobby', 'live')) then
    return jsonb_build_object('ok', false, 'error', 'not_in_room');
  end if;
  if p_kind = 'preset' then
    if not (coalesce(p_body, '') = any(presets)) then return jsonb_build_object('ok', false, 'error', 'bad_message'); end if;
  elsif p_kind = 'emoji' then
    if not (coalesce(p_body, '') = any(emojis)) then return jsonb_build_object('ok', false, 'error', 'bad_message'); end if;
  else
    return jsonb_build_object('ok', false, 'error', 'bad_message');
  end if;
  if exists (select 1 from public.room_chat where room = p_room and player = uid and ts > now() - interval '1.5 seconds') then
    return jsonb_build_object('ok', false, 'error', 'too_fast');
  end if;
  if (select count(*) from public.room_chat where room = p_room and player = uid and ts > now() - interval '1 hour') >= 120 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  insert into public.room_chat (room, player, kind, body) values (p_room, uid, p_kind, p_body);
  return jsonb_build_object('ok', true);
end $$;

-- Invite a friend to a lobby. The division rule still applies, so a room
-- never mixes divisions more than one step apart (friends or public).
create or replace function public.invite_friend(p_room uuid, p_nick text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  t   public.players%rowtype;
  r   public.rooms%rowtype;
  v_n int;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select * into r from public.rooms where id = p_room;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_room'); end if;
  if r.status <> 'lobby' then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if not exists (select 1 from public.room_players where room = p_room and player = uid) then
    return jsonb_build_object('ok', false, 'error', 'not_in_room');
  end if;
  select * into t from public.players where lower(nickname) = lower(btrim(coalesce(p_nick, ''))) and not banned;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if t.id = uid then return jsonb_build_object('ok', false, 'error', 'self'); end if;
  if not exists (select 1 from public.friends where a = least(uid, t.id) and b = greatest(uid, t.id)) then
    return jsonb_build_object('ok', false, 'error', 'not_friend');
  end if;
  if exists (select 1 from public.room_players where room = p_room and player = t.id) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  select count(*)::int into v_n from public.room_players where room = p_room;
  if v_n >= r.capacity then return jsonb_build_object('ok', false, 'error', 'full'); end if;
  if not public.dv_ok(p_room, t.dv) then return jsonb_build_object('ok', false, 'error', 'division'); end if;
  insert into public.room_invites (room, player, by_id) values (p_room, t.id, uid)
  on conflict (room, player) do update set ts = now(), by_id = uid;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- who may call what ----------
revoke all on function public.new_friend_code() from public, anon, authenticated;
revoke all on function public.ensure_code(uuid) from public, anon, authenticated;
revoke all on function public.dv_ok(uuid, int) from public, anon, authenticated;
revoke all on function public.sweep_rooms() from public, anon, authenticated;
revoke all on function public.room_finalize(uuid) from public, anon, authenticated;

revoke all on function public.social_state() from public, anon;
revoke all on function public.friend_add(text) from public, anon;
revoke all on function public.friend_respond(text, boolean) from public, anon;
revoke all on function public.friend_remove(text) from public, anon;
revoke all on function public.list_rooms() from public, anon;
revoke all on function public.create_room(text, int, text, int, boolean, int) from public, anon;
revoke all on function public.join_room(uuid) from public, anon;
revoke all on function public.leave_room(uuid) from public, anon;
revoke all on function public.set_ready(uuid, boolean) from public, anon;
revoke all on function public.start_room(uuid) from public, anon;
revoke all on function public.room_state(uuid, bigint) from public, anon;
revoke all on function public.room_finish(uuid, real) from public, anon;
revoke all on function public.send_chat(uuid, text, text) from public, anon;
revoke all on function public.invite_friend(uuid, text) from public, anon;

grant execute on function public.social_state() to authenticated;
grant execute on function public.friend_add(text) to authenticated;
grant execute on function public.friend_respond(text, boolean) to authenticated;
grant execute on function public.friend_remove(text) to authenticated;
grant execute on function public.list_rooms() to authenticated;
grant execute on function public.create_room(text, int, text, int, boolean, int) to authenticated;
grant execute on function public.join_room(uuid) to authenticated;
grant execute on function public.leave_room(uuid) to authenticated;
grant execute on function public.set_ready(uuid, boolean) to authenticated;
grant execute on function public.start_room(uuid) to authenticated;
grant execute on function public.room_state(uuid, bigint) to authenticated;
grant execute on function public.room_finish(uuid, real) to authenticated;
grant execute on function public.send_chat(uuid, text, text) to authenticated;
grant execute on function public.invite_friend(uuid, text) to authenticated;

-- Housekeeping: rooms and challenges are cleaned by sweep_rooms(), which every
-- social call runs. To see open rooms:
--   select id, game, level, mode, capacity, status, created_at from public.rooms order by created_at desc;
-- To close every room by hand (for example after testing):
--   update public.rooms set status = 'cancelled', finished_at = now() where status in ('lobby', 'live');
