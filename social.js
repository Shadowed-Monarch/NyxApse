/* social.js - friends, online presence and friend challenges (Supabase RPCs, no framework).
   The game works fully without this. It is loaded by shell.js on every page and only
   polls while Settings -> Leaderboard is on, so playing offline costs nothing. */
(function () {
 const C = window.NX_CONFIG || {}, LS = localStorage;
 const configured = () => !!(C.supabaseUrl && C.anonKey && /^https?:\/\//.test(C.supabaseUrl));
 const profile = () => { try { return JSON.parse(LS.getItem('bt_profile')); } catch (e) { return null; } };
 const enabled = () => configured() && !!btCfg().leaderboard && !!profile() && !!(window.LB && window.LB.rpc);
 const readJSON = k => { try { return JSON.parse(LS.getItem(k)); } catch (e) { return null; } };
 const writeJSON = (k, v) => { try { LS.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } };
 const removeKey = k => { try { LS.removeItem(k); } catch (e) { /* ignore */ } };
  const FILES = {grammar: 'grammar.html', math: 'math.html', dots: 'dots.html', memory: 'memory.html', focus: 'stroop.html', aim: 'aim.html', reflex: 'avoid.html', odd: 'oddout.html', nback: 'nback.html', seq: 'sequence.html', react: 'react.html', simon: 'simon.html', anagram: 'anagram.html', typing: 'typing.html', sort: 'sort.html', color: 'color.html', chain: 'chain.html', image: 'image.html', recall: 'recall.html'};

 let state = null, room = null, chatLog = [], chatAfter = 0, currentRoom = null;
 let timer = 0, ticking = false, going = false, doneAt = 0, polls = 0, fails = 0;
 const watchers = new Set();
 const emit = () => watchers.forEach(fn => { try { fn({state, room, chat: chatLog}); } catch (e) { /* ignore */ } });
 async function rpc(fn, args) { return window.LB.rpc(fn, args); }

 // The match this device is taking part in, chosen by the room (see goToMatch).
 function challenge() {
  const c = readJSON('bt_chl');
  return c && c.room && c.game && c.level && (!c.until || Date.now() < c.until + 120000) ? c : null;
 }
 function writeChallenge(rm) {
  writeJSON('bt_chl', {room: rm.id, game: rm.game, level: rm.level, until: Date.now() + Math.max(120000, (rm.ends_in || 300) * 1000), at: Date.now()});
 }
 function dropChallenge() { removeKey('bt_chl'); removeKey('bt_chl_res'); }

 function resetRoom() { room = null; currentRoom = null; chatLog = []; chatAfter = 0; doneAt = 0; }

 function takeRoom(r, id) {
  if (currentRoom !== id) { currentRoom = id; chatLog = []; chatAfter = 0; doneAt = 0; }
  room = r;
  if (Array.isArray(r.chat)) r.chat.forEach(m => { if (m && m.id && !chatLog.some(x => x.id === m.id)) chatLog.push(m); });
  chatLog.sort((a, b) => a.id - b.id);
  if (chatLog.length > 80) chatLog = chatLog.slice(-80);
  if (chatLog.length) chatAfter = chatLog[chatLog.length - 1].id;

  const rm = r.room || {}, c = challenge();
  if (rm.status === 'live') {
   if (c && c.room === rm.id) writeChallenge(rm);          // keeps the context fresh while playing
   else if (!going) goToMatch(rm);                         // room just started: open the game
  } else if (rm.status === 'done') {
   if (!doneAt) doneAt = Date.now();
   const seen = LS.getItem('bt_chl_seen');
   if (seen !== rm.id) { LS.setItem('bt_chl_seen', rm.id); emit(); }   // let the results screen open once
  }
 }

 async function submitPending() {
  const c = challenge(); if (!c) return null;
  const p = readJSON('bt_chl_res');
  if (!p || p.room !== c.room || !(p.secs > 0)) return null;
  try {
   const out = await rpc('room_finish', {p_room: p.room, p_secs: p.secs});
   if (out && out.ok) {
    writeJSON('bt_chl_done', {room: p.room, best: out.best, at: Date.now()});
    removeKey('bt_chl_res');
    if (out.kept) removeKey('bt_chl_res');
    return out;
   }
   if (out && /^(too_late|not_live|no_room|not_in_room)$/.test(out.error || '')) removeKey('bt_chl_res');
   return out;
  } catch (e) { return null; }   // offline: retried by the next poll
 }
 function finish(secs) {
  const c = challenge(); if (!c || !(secs > 0)) return Promise.resolve(null);
  const old = readJSON('bt_chl_res');
  const rec = {room: c.room, secs: Math.round(secs * 10) / 10, at: Date.now()};
  if (old && old.room === c.room && old.secs <= rec.secs) return Promise.resolve(null);   // keep the better attempt
  writeJSON('bt_chl_res', rec);
  return submitPending().then(out => { emit(); return out; });
 }

 function goToMatch(rm) {
  if (typeof game !== 'undefined' && game.isPlaying) return;   // never interrupt a solo round; the next poll retries
  going = true;
  writeChallenge(rm);
  const file = FILES[rm.game] || 'index.html';
  const here = location.pathname.split('/').pop();
  const same = (window.BT && BT.KEY === rm.game) && here === file;
  setTimeout(() => {
   if (same) location.reload();
   else if (typeof NX !== 'undefined' && NX.navigate) NX.navigate(file);
   else location.href = file;
   setTimeout(() => { going = false; }, 4000);
  }, 900);
 }

 async function dismiss() {
  const c = challenge(), id = (c && c.room) || (room && room.room && room.room.id);
  if (id) { try { await rpc('leave_room', {p_room: id}); } catch (e) { /* ignore */ } }
  if (id) LS.removeItem('bt_chl_seen');
  dropChallenge(); resetRoom(); emit(); schedule(60);
 }

 function schedule(ms) {
  clearTimeout(timer);
  if (!enabled()) return;
  timer = setTimeout(tick, ms || (currentRoom ? 3000 : 12000));
 }
 async function tick() {
  if (!enabled()) return;
  if (document.hidden) return schedule();
  if (ticking) return schedule(1500);
  ticking = true;
  let gone = false;
  try {
   const c = challenge();
   if (c) {
    await submitPending();
    const r = await rpc('room_state', {p_room: c.room, p_after: chatAfter});
    if (r && r.ok) takeRoom(r, c.room);
    else if (r && /^(no_room|not_in_room)$/.test(r.error || '')) gone = true;
    if (++polls % 4 === 0) { try { const s = await rpc('social_state', {}); if (s && s.ok) state = s; } catch (e) { /* ignore */ } }
   } else {
    const s = await rpc('social_state', {});
    if (s && s.ok) {
     fails = 0;
     state = s;
     if (s.room && s.room.ok) takeRoom(s.room, s.room.room.id);
     else if (currentRoom) resetRoom();
    } else if (s && /^(not_joined|not_signed_in)$/.test(s.error || '')) { fails = 0; state = s; if (currentRoom) resetRoom(); }
    else if (s) { fails = 0; }   // a real answer we do not act on
   }
  } catch (e) {
   // server unreachable, or friends.sql has not been applied yet: stop showing "Connecting..." forever
   if (++fails >= 3 && !state) state = {ok: false, error: 'network'};
  }
  ticking = false;
  if (gone) { dropChallenge(); resetRoom(); }
  if (currentRoom && room && room.room && room.room.status === 'done' && doneAt && Date.now() - doneAt > 120000) {
   dismiss(); return;
  }
  emit();
  schedule();
 }

 function start() {
  if (!enabled()) return;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(20); });
  document.addEventListener('bt:challenge', () => { submitPending().then(() => { emit(); schedule(60); }); });
  schedule(120);
 }

 window.NXSocial = {
  build: '1.0.0', configured, enabled,
  state: () => state, room: () => room, chat: () => chatLog, challenge,
  on(fn) { watchers.add(fn); try { fn({state, room, chat: chatLog}); } catch (e) { /* ignore */ } return () => watchers.delete(fn); },
  refresh: () => schedule(20),
  listRooms: () => rpc('list_rooms', {}),
  createRoom: (game, level, mode, teamSize, isPublic, capacity) => rpc('create_room', {p_game: game, p_level: level, p_mode: mode, p_team_size: teamSize == null ? null : teamSize, p_public: !!isPublic, p_capacity: capacity || 5}),
  quickMatch: (game, mode, teamSize, capacity) => rpc('quick_match', {p_game: game, p_mode: mode === 'team' ? 'team' : 'ffa', p_team_size: mode === 'team' ? (teamSize || 1) : null, p_capacity: capacity || 4}),
  joinRoom: id => rpc('join_room', {p_room: id}),
  leaveRoom: () => dismiss(),
  setReady: (id, ready) => rpc('set_ready', {p_room: id, p_ready: !!ready}),
  startRoom: id => rpc('start_room', {p_room: id}),
  sendChat: (id, kind, body) => rpc('send_chat', {p_room: id, p_kind: kind, p_body: body}),
  invite: (id, nick) => rpc('invite_friend', {p_room: id, p_nick: nick}),
  addFriend: ident => rpc('friend_add', {p_ident: String(ident || '')}),
  respond: (nick, accept) => rpc('friend_respond', {p_nick: nick, p_accept: !!accept}),
  removeFriend: nick => rpc('friend_remove', {p_nick: nick}),
  finish, dismiss, result: () => readJSON('bt_chl_done'), stop
 };
 function stop() { clearTimeout(timer); timer = 0; }

 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
 else start();
})();
