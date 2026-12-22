# Setting up the NyxAim leaderboard (Supabase)

The game works without any of this. Do these steps only when you want online leaderboards.

1. **Create a project** at supabase.com (the free plan is enough).
2. **Allow anonymous players:** Authentication -> Sign In / Providers -> turn ON **Allow anonymous sign-ins**.
3. **Create the database:** SQL Editor -> New query -> paste all of `supabase/schema.sql` -> **Run**.
   If you see an error, copy it and ask for help; the script can be run again safely.
   Then paste all of `supabase/friends.sql` into a new query and **Run** it. It adds Friend Challenges (friends,
   presence, rooms, invites and preset chat) on top of the leaderboard and is also safe to run again.
   Run `schema.sql` first, then `friends.sql`, then `matchmaking.sql`, whenever you upgrade.
   Then paste all of `supabase/matchmaking.sql` into a new query and **Run** it. It adds Quick match (fair automatic
   matches with coin prizes) and adds a player's earlier progress when they join the leaderboard. Run it after `friends.sql`.
4. **Add your project to the game:** Project Settings -> API. Copy the **Project URL** and the **anon public key**
   into `js/config.js`. Both are public by design.
   **Never** put the `service_role` key or your database password in any file in this repo.
5. **Stop the free project from pausing:** free projects pause after a week without activity. In your GitHub repo go to
   Settings -> Secrets and variables -> Actions and add two secrets: `SUPABASE_URL` and `SUPABASE_ANON_KEY` (same values as above).
   The workflow in `.github/workflows/keepalive.yml` then pings the database twice a week.
6. **Test:** open the game, make a nickname, switch on Settings -> Leaderboard, win a level, then open the Leaderboard.

## Upgrading from an older version
This release adds the **Grammar** game and removes the old timer-based reward check (`bp_ok`). Run the new `schema.sql` once in the SQL Editor; it also drops the old function.
Paste the new `schema.sql` into the SQL Editor and Run it again. It keeps your players and adds the new columns and tables.
The first call after that puts everyone in Bronze 3, in groups of up to 30.

## How divisions work
- 19 steps: Bronze 3, 2, 1, Silver 3, 2, 1, Gold, Platinum, Diamond, Master (3 steps each) and Legend.
- Each division is split into groups of at most 30 (65 players become 3 groups of about 22). You only see your own group.
- Every Monday (UTC) the server settles the week by itself, the first time anyone calls it: top players move up (Ascent Zone), bottom players move down (Drop Zone). Zone sizes per 30 players: Bronze 20 up / 5 down, Silver 15/5, Gold 12/7, Platinum 9/8, Diamond 7/9, Master 5/10, Legend 0/10. Bronze 3 never drops. Groups under 10 players never demote. You need 1 win in the week to move up.
- A season is a calendar month. At its end the final division is saved, coins are paid, and everyone drops 2 steps (never below Bronze 3).
- Coins for weekly and season results are paid once, by the game, after the server confirms them.

## Nickname filter
`name_ok()` in `schema.sql` is generated from the word lists in `tools/gen_namefilter.py`, together with `js/namefilter.js`, so the app and the server agree. To add a word: edit the list, run `python3 tools/gen_namefilter.py`, paste the new `schema.sql` into the SQL Editor again, and push the new `js/namefilter.js`.

## Cloud save
Optional (off by default, 16+). Tables `cloud_saves` and `cloud_fails`, and functions `cloud_save`, `cloud_restore` and `cloud_delete`. A save is found with nickname + 10-digit code (only a hash is stored). Five wrong guesses lock that nickname for an hour. Restoring also moves the player's leaderboard identity to the new phone. Saves unused for 400 days are deleted by the keep-alive `ping`.
To see saves: `select nick_key, updated_at, length(blob) from public.cloud_saves order by updated_at desc;`

## Friend Challenges (`friends.sql`)
Online-only and optional. Requires the leaderboard to be on (anonymous sign-in) and is 16+ like the board.
Run `friends.sql` after `schema.sql`. It adds:
- `players.friend_code` (short code to share) and `players.last_seen` (presence).
- `friend_req` (pending requests), `friends` (accepted, stored once per pair), `rooms`, `room_players`, `room_invites`, `room_chat`.
- Functions: `social_state`, `friend_add`, `friend_respond`, `friend_remove`, `list_rooms`, `create_room`, `join_room`,
  `leave_room`, `set_ready`, `start_room`, `room_state`, `room_finish`, `send_chat`, `invite_friend`.
Like the rest of the database, RLS is on with no policies: everything goes through these functions.

Rules the server enforces:
- **Divisions:** a room keeps its highest and lowest player at most one ladder step apart (Bronze 2 + Bronze 1 OK,
  Bronze 2 + Bronze 3 OK, Bronze 1 + Bronze 3 NOT OK). This applies to friends and public rooms alike.
- **Modes:** free-for-all (2–10 players) or teams (1v1 / 2v2 / 3v3). A free-for-all needs at least 2 players to start;
  a team room needs every slot full.
- **Match:** single level, chosen by the host, any game. Fastest clean clear wins. The match window is 5 minutes.
  Leaving a live match counts as a forfeit. A player's best submitted time is kept.
- **Chat:** preset messages and emoji only (no free text).
- **Rewards:** paid through the existing `rewards` table (`ref = 'c:' || room_id`) and claimed by the app after the result
  screen. Challenge matches do **not** grant solo BP, level unlocks or solo coins.
- **Presence:** a player counts as online if seen in the last 90 seconds. Old lobbies are swept by the functions.

Cleaning up test rooms/players (run in the SQL Editor):
```sql
-- close every room and drop its members/invites/chat
update public.rooms set status = 'cancelled' where status in ('lobby','live');
delete from public.room_players;
delete from public.room_invites;
delete from public.room_chat;
-- undo test friendships/requests if needed
delete from public.friends;
delete from public.friend_req;
-- remove a specific test player (and their rows)
-- delete from public.players where lower(nickname) = lower('TestPilot');
```
To see rooms: `select id, game, level, mode, status, is_public, created_at from public.rooms order by created_at desc;`

## How it stays honest
- Nobody can read or write the tables directly. Every action goes through a function that checks the rules.
- Game timers are fixed, so every win has the same reward formula, and the reward has to match it exactly (there is no timer-based scaling any more).
- Each game has a fastest believable time, and a player can't log more than 240 wins an hour.
- Boards reset every Monday (UTC), so cheaters can't stay on top.
- A level can only be won if it is at most one above your best (the first time: up to 500), and nobody can log more than an hour of play in an hour.
- Players with many impossible records are hidden until you review them, and a player reported by 5 different players is hidden too. Rankings, divisions and history exist only on the server; coins and skins are saved on the device and are cosmetic.
- This cannot stop a determined cheater who reads the open-source code, but it makes cheating slow and short-lived.
  To remove a cheater: `update public.players set banned = true where lower(nickname) = lower('TheirName');`

## Reserved nickname (nyxapse)
`nyxapse` is reserved so nobody can pretend to be the game; the server refuses it. The developer nickname `Shadowed` is NOT reserved (it is allowed like any other name, first come first served, so join with it early).
To use `nyxapse` yourself, open a 10-minute window in the SQL Editor, then join in the app within 10 minutes:
`insert into public.meta (k, v) values ('allow_reserved', (now() + interval '10 minutes')::text) on conflict (k) do update set v = excluded.v;`

## Earlier progress and Quick match (`matchmaking.sql`)
Optional. Run it after `schema.sql` and `friends.sql`; it is safe to run again. Until you run it the app keeps working as before.

**Earlier progress.** When someone joins the leaderboard, the app sends what they had already played, once (`import_history`):
- Wins from the current week (UTC) are sent as normal wins, so they count on this week's board.
- Older wins and wins from before the win log existed become profile totals: total wins, total Brain Power and best levels per game.
  These only fill the profile. They do not change the weekly board, divisions or rewards, and the imported best levels are never used to allow a score.
- Limits: at most 20,000 wins, at most 650 Brain Power per win, levels 1 to 10,000, only known games. A player is imported once (`players.hist_done`).

**Quick match** (`quick_match`). Pick a game and mode, press Quick match:
- Everyone plays the **same level**: the highest level the weakest player in the match has cleared. It never goes up during the match
  (the game replaces "Next level" with "Back to match" and forces the level on every start).
- Players must start within about a quarter of each other's level. A waiting room widens that gap by another quarter each minute, so small player bases still get matches.
- Divisions must still be within one ladder step (`dv_ok`). Free-for-all: 2 to 10 players, starts 12 seconds after a second player joins, or when full.
  Teams (1v1, 2v2, 3v3) start when every slot is full. An empty quick-match lobby is closed after 10 minutes. If the host leaves, the next player becomes host.
- **Coins:** the winner gets 120 + 2 per level (up to +100), everyone else who finished gets 25, a player who did not finish gets 10.
  The big prize needs at least 2 finishers and is limited to 20 per player per day. Friend rooms (not Quick match) pay as before.
- The match clock is 5 minutes, and the fastest clean clear wins, as in friend rooms.
