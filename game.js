/* game.js - shared NyxAim logic: ranks, streak, stats, sounds, save tools, UX helpers */
const BT_RANKS = [
 {name:'Student',min:0,icon:'🎓'},{name:'Scholar',min:500,icon:'📜'},{name:'Sage',min:1500,icon:'🦉'},
 {name:'Genius',min:3000,icon:'💡'},{name:'Prodigy',min:6000,icon:'⚡'},{name:'Mastermind',min:10000,icon:'👑'},
 {name:'Grandmaster',min:20000,icon:'🏆'},{name:'Overlord',min:50000,icon:'🌌'},
{name:'Titan',min:100000,icon:'🗿'},{name:'Celestial',min:200000,icon:'☄️'},{name:'Eternal',min:400000,icon:'♾️'},
{name:'Mythic',min:800000,icon:'🐉'},{name:'Transcendent',min:1500000,icon:'🌠'},{name:'Cosmic',min:3000000,icon:'🪐'},
{name:'Infinite',min:6000000,icon:'💫'},{name:'Nyxborn',min:12000000,icon:'🌑'}];
const BT_GAMES = {grammar:'Grammar',math:'Math',dots:'Dots',memory:'Memory',focus:'Focus',aim:'Aim',reflex:'Reflex',odd:'Odd One Out',nback:'N-Back',seq:'Sequence',react:'Reaction',simon:'Simon',anagram:'Anagram',typing:'Typing Sprint',sort:'Number Sort',color:'Color Rush',chain:'Word Chain',image:'Image Match',recall:'Pattern Recall'};
const BT = {}; window.BT = BT;   // const globals are not on window by themselves
(function () {
 const LS = localStorage, rawSet = Storage.prototype.setItem, si = window.setInterval, st = window.setTimeout;
 const num = k => parseInt(LS.getItem(k)) || 0;
  const PAGES = {'grammar.html':'grammar','math.html':'math','dots.html':'dots','memory.html':'memory','stroop.html':'focus','aim.html':'aim','avoid.html':'reflex','oddout.html':'odd','nback.html':'nback','sequence.html':'seq','react.html':'react','simon.html':'simon','anagram.html':'anagram','typing.html':'typing','sort.html':'sort','color.html':'color','chain.html':'chain','image.html':'image','recall.html':'recall'};
  const FILES = {grammar:'grammar.html',math:'math.html',dots:'dots.html',memory:'memory.html',focus:'stroop.html',aim:'aim.html',reflex:'avoid.html',odd:'oddout.html',nback:'nback.html',seq:'sequence.html',react:'react.html',simon:'simon.html',anagram:'anagram.html',typing:'typing.html',sort:'sort.html',color:'color.html',chain:'chain.html',image:'image.html',recall:'recall.html'};
 const KEY = PAGES[location.pathname.split('/').pop()];
 BT.daily = () => {   // 2–3 games, same for everyone on a given day. Prefer cognitive variety.
  let h = 0; for (const ch of BT.today()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  // Domain buckets for better brain-training balance
  const domains = {
    speed: ['react','aim','focus','math','typing','sort','color'],
    memory: ['memory','nback','seq','simon','image','recall'],
    attention: ['dots','odd','reflex','anagram','color','sort'],
    language: ['grammar','anagram','focus','typing','chain']
  };
  const pool = Object.keys(BT_GAMES);
  const n = 2 + ((h >>> 3) % 2); // 2 or 3
  const list = [];
  let x = h;
  // First pick one from different domains when possible
  const domainKeys = Object.keys(domains);
  const usedDom = new Set();
  for (let i = 0; i < n && pool.length; i++) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    // Prefer a domain not yet used
    let candidates = pool.filter(g => {
      for (const [d, arr] of Object.entries(domains)) {
        if (arr.includes(g) && !usedDom.has(d)) return true;
      }
      return false;
    });
    if (!candidates.length) candidates = pool.slice();
    const pick = candidates[Math.floor(x / 65536) % candidates.length];
    list.push(pick);
    pool.splice(pool.indexOf(pick), 1);
    for (const [d, arr] of Object.entries(domains)) if (arr.includes(pick)) usedDom.add(d);
  }
  // Theme label for the day
  // the label comes from the games actually picked: one skill -> that skill, otherwise a mix
  const doms = [...new Set(list.map(g => Object.keys(domains).find(d => domains[d].includes(g))))];
  const theme = doms.length === 1 ? {speed:'Speed & Focus', memory:'Working Memory', attention:'Attention Control', language:'Language & Logic'}[doms[0]] : 'Mixed Training';
  return {list, need: n, theme};
 };
 BT.FILES = FILES;
 BT.surprise = () => {
  const list = Object.keys(FILES);
  const pick = list[Math.floor(Math.random() * list.length)];
  if (window.NX && NX.navigate) NX.navigate(FILES[pick]); else location.href = FILES[pick];
 };
 BT.KEY = KEY;   // lets other scripts (social.js) tell which game this page is
 BT.dailyState = () => {   // what the Daily challenge button and popup show
  const k = BT.daily(), t = BT.today(); let pr; try { pr = JSON.parse(LS.getItem('bt_daily_prog')) || {}; } catch (e) { pr = {}; }
  const dn = pr.d === t && Array.isArray(pr.done) ? pr.done.filter(x => k.list.includes(x)) : [];
  return {list: k.list, done: dn, complete: LS.getItem('bt_daily_done') === t, theme: k.theme || 'Mixed Training'};
 };
 const SALT = 'bt1-Shadowed-7f3a', PROT = k => /^bt_(coins|unlocked_.+|skins|current_skin|wins|ach|streak|daily_total|pb|wallet|cal|best_streak|daily_prog|ledger|lbase|lanchor)$/.test(k);
 const hash = s => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); };
 let noSign = false, tamperMsg = '';
 const snap = () => JSON.stringify(Object.fromEntries(Object.keys(LS).filter(PROT).sort().map(k => [k, LS.getItem(k)])));
 const sign = () => { const s = snap(); rawSet.call(LS, 'bt_sig', hash(SALT + s)); rawSet.call(LS, 'bt_bk', s); rawSet.call(LS, 'bt_bksig', hash(SALT + 'bk' + s)); };
 BT.build = '1.0.0';
 BT.raw = (k, v) => { rawSet.call(LS, k, v); if (!noSign && PROT(k)) sign(); };
 // Anti-tamper: progress is signed; edits made in DevTools are detected and undone
 function verifySig() {
  const sig = LS.getItem('bt_sig'), s = snap();
  if (!sig && !LS.getItem('bt_bksig')) { if (s !== '{}') sign(); return; }   // fresh or pre-update save
  if (hash(SALT + s) === sig) return;
  const bk = LS.getItem('bt_bk'); let ok = false;
  noSign = true;
  Object.keys(LS).filter(PROT).forEach(k => LS.removeItem(k));
  if (bk && hash(SALT + 'bk' + bk) === LS.getItem('bt_bksig')) { try { const o = JSON.parse(bk); Object.keys(o).forEach(k => rawSet.call(LS, k, o[k])); ok = true; } catch (e) {} }
  noSign = false; sign();
  tamperMsg = ok ? '⚠️ Save was edited outside the game. Your last real progress was restored.' : '⚠️ Save was edited outside the game, so progress was reset.';
  if (document.body) { toast(tamperMsg); tamperMsg = ''; }
 }
 // ---------- Earnings ledger: every reward is a chained log entry, and your totals must match the log ----------
  const LEDGER_MAX = 200, GKEYS = ['grammar','math','dots','memory','focus','aim','reflex','odd','nback','seq','react','simon','anagram','typing','sort','color','chain','image','recall'];
 BT.SKINS = Object.fromEntries(BT_SKIN_LIST.map(s => [s.id, s.cost]));   // prices (earned skins can never be bought)
  BT.BONUS = {grammar: 10, math: 10, dots: 14, focus: 10, aim: 20, odd: 10, anagram: 20, reflex: 0, typing: 0, sort: 0, color: 8, chain: 8, image: 0, recall: 0};   // most extra seconds a round can legitimately earn
  BT.MIN_S = {grammar: 8, math: 5, dots: 1.5, memory: 2.5, focus: 4, aim: 3, odd: 3, nback: 25, seq: 3, react: 3, simon: 2, anagram: 4, typing: 10, sort: 2, color: 4, chain: 5, image: 4, recall: 3};   // fastest believable clear, in seconds
 const lget = () => { try { return JSON.parse(LS.getItem('bt_ledger')) || []; } catch (e) { return []; } };
 const lbase = () => { try { return JSON.parse(LS.getItem('bt_lbase')); } catch (e) { return null; } };
 const lh = (prev, body) => hash(SALT + 'L' + prev + JSON.stringify(body));
 function derive(base, L) {
  const d = {bp: base.bp, c: base.c, w: base.w, u: Object.assign({}, base.u)};
  L.forEach(e => { if (e.t === 'win') { d.bp += e.bp; d.c += e.c; d.w++; d.u[e.g] = Math.max(d.u[e.g] || 1, e.l + 1); } else d.c += e.c; });
  return d;
 }
 function chainBreak(L, anchor) { let prev = anchor; for (let i = 0; i < L.length; i++) { const {h, ...body} = L[i]; if (lh(prev, body) !== h) return i; prev = h; } return -1; }
 function ledgerAdd(e) {
  let L = lget(), base = lbase(), anchor = LS.getItem('bt_lanchor') || '';
  const prev = L.length ? L[L.length - 1].h : anchor, body = Object.assign({}, e, {ts: Date.now()});
  L.push(Object.assign({}, body, {h: lh(prev, body)}));
  if (L.length > LEDGER_MAX) { const old = L.splice(0, 50); base = derive(base, old); anchor = old[old.length - 1].h; BT.raw('bt_lbase', JSON.stringify(base)); BT.raw('bt_lanchor', anchor); }
  BT.raw('bt_ledger', JSON.stringify(L));
 }
 const bonus = (c, why) => { ledgerAdd({t: 'bonus', why, c}); BT.raw('bt_wallet', num('bt_wallet') + c); };
 BT.grant = (c, why) => { c = Math.floor(Number(c)); if (c > 0 && c <= 3000) { bonus(c, String(why || 'reward').slice(0, 60)); toast('🏆 ' + String(why || 'Reward').slice(0, 40) + ' · +' + c + ' 🪙'); } };   // leaderboard coin rewards
 document.addEventListener('keydown', e => {   // Space or P pauses / resumes any running game
  if ((e.code === 'Space' || e.code === 'KeyP') && !e.repeat && typeof game !== 'undefined' && game.isPlaying) {
   if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
   if (document.querySelector('.bt-modal,.bt-help')) return;   // Settings / Leaderboard / help are open: don't resume underneath them
   e.preventDefault(); pause(!BT.paused);
  }
 });
 function spend(c) { ledgerAdd({t: 'buy', c: -c}); BT.raw('bt_wallet', num('bt_wallet') - c); BT.lastSpend = {amt: c, t: Date.now()}; }
 function checkLedger() {
  let base = lbase(), L = lget(), flagged = false;
  if (!base) {   // first run (or a save from before the ledger): today's totals become the starting point
   const w0 = LS.getItem('bt_wallet') === null ? 500 : num('bt_wallet'), u = {};
   GKEYS.forEach(k => { u[k] = num('bt_unlocked_' + k) || 1; });
   base = {bp: num('bt_coins'), c: w0, w: num('bt_wins'), u};
   noSign = true; rawSet.call(LS, 'bt_lbase', JSON.stringify(base)); rawSet.call(LS, 'bt_lanchor', hash(SALT + 'G' + JSON.stringify(base)));
   rawSet.call(LS, 'bt_ledger', '[]'); rawSet.call(LS, 'bt_wallet', String(w0)); noSign = false; sign(); return;
  }
  const bad = chainBreak(L, LS.getItem('bt_lanchor') || '');
  noSign = true;
  if (bad >= 0) { L = L.slice(0, bad); rawSet.call(LS, 'bt_ledger', JSON.stringify(L)); flagged = true; }
  const d = derive(base, L);
  const fix = (k, val, cur) => { if (cur === val || (val === 1 && LS.getItem(k) === null)) return; if (cur > val) flagged = true; rawSet.call(LS, k, String(val)); };   // too high = edited, too low = heal
  fix('bt_coins', d.bp, num('bt_coins')); fix('bt_wallet', d.c, num('bt_wallet')); fix('bt_wins', d.w, num('bt_wins'));
  GKEYS.forEach(k => fix('bt_unlocked_' + k, d.u[k] || 1, num('bt_unlocked_' + k) || 1));
  noSign = false; sign();
  if (flagged) { tamperMsg = '⚠️ Some numbers did not match your play history, so they were set back.'; if (document.body) { toast(tamperMsg); tamperMsg = ''; } }
 }
 // Only reconcile the ledger when no round is being committed. Games write bt_unlocked_* before bt_coins,
 // so checking mid-win used to flag a real level-up as tampering and roll the reward back.
 function verify() { verifySig(); if (!BT.ctx) checkLedger(); }
 verify();
 BT.TIMERS = {math: {base: 30, min: -10, max: 20}, dots: {base: 9, min: -3, max: 10}, memory: {base: 3, min: -1, max: 3}, focus: {base: 30, min: -10, max: 20}, aim: {base: 25, min: -10, max: 20}, reflex: {base: 20, min: -10, max: 20, inverse: true}, odd: {base: 30, min: -10, max: 20}};
 BT.off = () => 0;   // game timers are no longer adjustable (old saved timer settings are ignored)
 BT.time = (k, base) => Math.max(3, Math.round(base + BT.off(k)));
 BT.timeFactor = k => { const d = BT.TIMERS[k]; if (!d) return 1; const o = BT.off(k); return Math.max(0.5, Math.min(1.5, d.inverse ? (d.base + o) / d.base : d.base / (d.base + o))); };
 BT.reward = l => l <= 30 ? l * 5 : 150 + Math.floor(Math.sqrt(l - 30)) * 5;
 // Cognitive domains, adaptive difficulty, weekly practice (v1.0.0 training layer)
 BT.DOMAINS = {
  speed: {name:'Speed', icon:'⚡', games:['react','aim','math','reflex','typing','sort','color']},
  memory: {name:'Memory', icon:'🧠', games:['memory','nback','seq','simon','image','recall']},
  attention: {name:'Attention', icon:'👁️', games:['focus','dots','odd','color']},
  verbal: {name:'Language', icon:'📝', games:['grammar','anagram','typing','chain']}
 };
 BT.domainOf = g => Object.keys(BT.DOMAINS).find(d => BT.DOMAINS[d].games.includes(g)) || 'speed';
 const readJSON = (k, fb) => { try { const o = JSON.parse(LS.getItem(k)); return o && typeof o === 'object' ? o : fb; } catch (e) { return fb; } };
 BT.domainXP = () => readJSON('bt_domain_xp', {speed:0,memory:0,attention:0,verbal:0});
 BT.adaptMap = () => readJSON('bt_adapt', {});
 BT.adapt = g => { const s = BT.adaptMap()[g] || 0; return Math.max(-2, Math.min(3, s)); };
 BT.noteFail = g => {
  const m = BT.adaptMap(); m[g] = Math.max(-2, (m[g] || 0) - 1); BT.raw('bt_adapt', JSON.stringify(m));
 };
 const isoWeek = () => { const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const w = new Date(d.getFullYear(),0,4); return d.getFullYear() + '-W' + String(1 + Math.round(((d - w) / 864e5 - 3 + ((w.getDay() + 6) % 7)) / 7)).padStart(2,'0'); };
 BT.noteTrain = (g, lvl) => {
  const dom = BT.domainOf(g), xp = BT.domainXP();
  xp[dom] = (xp[dom] || 0) + 8 + Math.min(lvl, 20);
  BT.raw('bt_domain_xp', JSON.stringify(xp));
  const ad = BT.adaptMap(); ad[g] = Math.min(3, (ad[g] || 0) + 1); BT.raw('bt_adapt', JSON.stringify(ad));
  const tday = BT.today();
  let sess = readJSON('bt_session', {d: tday, n: 0, last: [], domains: []});
  if (sess.d !== tday) sess = {d: tday, n: 0, last: [], domains: []};
  sess.n++; sess.last = (sess.last || []).concat(g).slice(-4);
  if (!sess.domains.includes(dom)) sess.domains.push(dom);
  BT.raw('bt_session', JSON.stringify(sess));
  const wk = isoWeek();
  let week = readJSON('bt_week', {id: wk, domains: [], paid: false});
  if (week.id !== wk) week = {id: wk, domains: [], paid: false};
  if (!week.domains.includes(dom)) week.domains.push(dom);
  const payWeek = !week.paid && week.domains.length >= 4;
  if (payWeek) week.paid = true;
  BT.raw('bt_week', JSON.stringify(week));
  const msgs = [];
  if (payWeek && BT.grant) BT.grant(40, 'Weekly mix: 4 domains');
  if (sess.n === 4) msgs.push('Nice session. Short daily practice beats long grinds.');
  const last3 = sess.last.slice(-3);
  if (last3.length === 3 && last3.every(x => x === g) && sess.n >= 3) msgs.push('Try a different domain next — mixing skills trains more than repeating one game.');
  msgs.forEach((m, i) => setTimeout(() => toast(m), 1600 + i * 1400));
  BT.lastDomain = BT.DOMAINS[dom].name;
  const box = document.getElementById('bt-domains'); if (box) BT.paintDomains(box);
 };
 BT.paintDomains = el => {
  const xp = BT.domainXP(), week = readJSON('bt_week', {domains:[]});
  el.innerHTML = Object.entries(BT.DOMAINS).map(([id, d]) => {
   const v = xp[id] || 0, pct = Math.min(100, (v % 200) / 2);
   const lvl = 1 + Math.floor(v / 200);
   const on = (week.domains || []).includes(id) ? ' on' : '';
   return '<div class="dom-row' + on + '"><span class="dom-name">' + d.icon + ' ' + d.name + '</span><span class="dom-bar"><i style="width:' + pct + '%"></i></span><b>D' + lvl + '</b></div>';
  }).join('') + '<div class="dom-foot">Weekly mix: ' + ((week.domains || []).length) + '/4 domains' + (week.paid ? ' · bonus claimed' : ' · +40 🪙 at 4') + '. Scores track the trained skill, not general IQ.</div>';
 };
 BT.rank = bp => BT_RANKS.filter(r => bp >= r.min).pop();
 BT.today = () => new Date().toDateString();
 const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
 BT.streak = () => { const l = LS.getItem('bt_last_day'); if (!l) return 0; const y = new Date(Date.now() - 864e5).toDateString(); return (l === BT.today() || l === y) ? num('bt_streak') : 0; };
 BT.cal = () => { try { return JSON.parse(LS.getItem('bt_cal')) || {}; } catch (e) { return {}; } };
 BT.markDay = v => { const c = BT.cal(), k = iso(new Date()); if ((c[k] || 0) < v) { c[k] = v; BT.raw('bt_cal', JSON.stringify(c)); } };

 // Pause every game timer while the tab is hidden
 window.setInterval = (f, t, ...a) => si(() => { if (!document.hidden && !BT.paused) f(...a); }, t, ...a);
 BT.sync = () => document.documentElement.classList.toggle('bt-paused', document.hidden || !!BT.paused);
 document.addEventListener('visibilitychange', BT.sync);

 // One-shot delay that pauses with the game. Plain setTimeout keeps running behind the PAUSED overlay
 // (and while the tab is hidden), so games that need a delayed step should use BT.after instead.
 const afters = new Map(); let afterId = 0;
 BT.after = (ms, fn) => {
  const tok = ++afterId; let left = Math.max(0, ms), last = Date.now();
  const tick = () => {
   if (!afters.has(tok)) return;                                   // cancelled
   const now = Date.now(), dt = now - last; last = now;
   if (document.hidden || BT.paused) { afters.set(tok, st(tick, 60)); return; }   // paused: no time passes
   left -= dt;
   if (left <= 0) { afters.delete(tok); fn(); return; }
   afters.set(tok, st(tick, Math.min(60, left)));
  };
  afters.set(tok, st(tick, Math.min(60, left)));
  return tok;
 };
 BT.clearAfter = (...toks) => toks.flat().forEach(t => { const id = afters.get(t); if (id != null) { clearTimeout(id); afters.delete(t); } });
 BT.clearAllAfter = () => { afters.forEach(id => clearTimeout(id)); afters.clear(); };

 // Time trained (the streak now counts days with a win)
 si(() => { if (!document.hidden) BT.raw('bt_time_s', num('bt_time_s') + 5); }, 5000);

 // Sound effects + vibration (toggle with localStorage bt_sfx = 'off')
 let ctx;
 function beep(notes) {
  if (btCfg().sfx === false || LS.getItem('bt_sfx') === 'off') return;
  try {
   ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
   if (ctx.state === 'suspended') ctx.resume();
   let at = ctx.currentTime;
   notes.forEach(([f, d]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.3, at); g.gain.exponentialRampToValueAtTime(0.001, at + d);
    o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + d); at += d * 0.8;
   });
  } catch (e) {}
 }
 const buzz = p => btCfg().vibe !== false && navigator.vibrate && navigator.vibrate(p);
 function toast(msg) {
  const d = document.createElement('div'); d.textContent = msg;
  d.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);background:var(--accent);color:#000;padding:10px 18px;border-radius:20px;font-weight:bold;z-index:99999;box-shadow:0 4px 20px #0008;max-width:90vw;text-align:center';
  document.body.appendChild(d); setTimeout(() => d.remove(), 3500);
 }

 // Any increase of bt_coins = a win: sound, stats, daily bonus, rank-up
 let busy = false;
 BT.ctx = null;
 BT.chl = null;   // set on a game page when a Friend Challenge is running (see social.js)
 const reject = why => { BT.blocked = (BT.blocked || 0) + 1; if (document.body) toast('⚠️ That change was not earned in a game, so it was undone.' + (why ? ' (' + why + ')' : '')); };
 function onWin(ctx) {
  if (ctx.lvl > (num('bt_unlocked_' + KEY) || 1)) { reject('level ' + ctx.lvl + ' is not unlocked'); setTimeout(() => location.reload(), 2500); return; }   // you can't win a level you haven't reached; the page reloads so the shown level matches the save
  busy = true;
  const lvl = ctx.lvl, old = num('bt_coins'), tf = BT.timeFactor(KEY), tday = BT.today(), lday = LS.getItem('bt_last_day'), msgs = [];
  const bpGain = Math.round(BT.reward(lvl) * tf);                        // the game never decides the reward, this code does
  let gain = Math.round((5 + Math.min(lvl, 50)) * tf);
  if (lday !== tday) {                                                   // streak: only days with a win count
   const yd = new Date(Date.now() - 864e5).toDateString(), sk = lday === yd ? num('bt_streak') + 1 : 1;
   BT.raw('bt_streak', sk); BT.raw('bt_last_day', tday); if (sk > num('bt_best_streak')) BT.raw('bt_best_streak', sk);
  }
  BT.markDay(1);
  if (LS.getItem('bt_bonus_date') !== tday) { BT.raw('bt_bonus_date', tday); const b = Math.min(BT.streak(), 7) * 10; gain += b; msgs.push('🔥 Streak bonus +' + b + ' 🪙'); }
  const dc = BT.daily();                                                 // daily challenge: win each chosen game once today
  if (dc.list.includes(KEY) && LS.getItem('bt_daily_done') !== tday) {
   let pr; try { pr = JSON.parse(LS.getItem('bt_daily_prog')) || {}; } catch (e) { pr = {}; }
   if (pr.d !== tday || !Array.isArray(pr.done)) pr = {d: tday, done: []};
   if (!pr.done.includes(KEY)) {
    pr.done.push(KEY); BT.raw('bt_daily_prog', JSON.stringify(pr));
    if (pr.done.length >= dc.list.length) { BT.raw('bt_daily_done', tday); BT.raw('bt_daily_total', num('bt_daily_total') + 1); BT.markDay(2); gain += 80; msgs.push('🎯 Daily challenge complete! +80 🪙'); }
    else { const nx = dc.list.find(k => !pr.done.includes(k)); msgs.push('🎯 Daily challenge ' + pr.done.length + '/' + dc.list.length); BT.dailyNext(nx, pr.done.length, dc.list.length); }
   }
  }
  const sec = Math.round(ctx.sec * 10) / 10;
  if (BT.off(KEY) === 0) {                                               // best times only count at the normal timer
   let pb; try { pb = JSON.parse(LS.getItem('bt_pb')) || {}; } catch (e) { pb = {}; }
   pb[KEY] = pb[KEY] || {}; const prev = pb[KEY][lvl];
   if (!prev || sec < prev) { pb[KEY][lvl] = sec; BT.raw('bt_pb', JSON.stringify(pb)); if (prev) msgs.push('⚡ New best: ' + sec + 's'); }
  }
  BT.t0 = 0;
  ledgerAdd({t: 'win', g: KEY, l: lvl, s: sec, bp: bpGain, c: gain});     // the log entry comes first, the totals follow it
  const bp = old + bpGain;
  BT.raw('bt_coins', bp); BT.raw('bt_wallet', num('bt_wallet') + gain); BT.raw('bt_wins', num('bt_wins') + 1);
  if ((num('bt_unlocked_' + KEY) || 1) === lvl) BT.raw('bt_unlocked_' + KEY, lvl + 1);
  BT.lastCoins = gain; BT.lastTF = tf; BT.lastReward = bpGain; BT.newBest = msgs.some(m => m.includes('New best'));
  if (typeof game !== 'undefined' && 'brains' in game) { game.brains = bp; game.updateUI && game.updateUI(); }
  if (KEY) BT.noteTrain(KEY, lvl);
  beep([[523,.12],[659,.12],[784,.25]]); buzz(60);
  msgs.forEach((m, i) => setTimeout(() => toast(m), i * 1200));
  confetti(); checkAch();
  if (window.LB && LB.enabled()) LB.queueSubmit();
  const a = BT.rank(old), c = BT.rank(bp);
  if (a !== c) setTimeout(() => toast('🎉 Rank up: ' + c.icon + ' ' + c.name + '!'), 600 + msgs.length * 1200);
  busy = false;
 }
 Storage.prototype.setItem = function (k, v) {
  if (this !== LS || !PROT(k)) return rawSet.call(this, k, v);          // settings, profile and so on are stored normally
  if (BT.chl) return;                                                    // Friend Challenge: no solo progress, no solo coins
  verify();                                                              // undo any outside edit first
  const ctx = BT.ctx;
  if (k === 'bt_coins') { if (ctx && ctx.win && !busy) onWin(ctx); else reject(ctx ? ctx.why : 'no game running'); return; }
  if (k.indexOf('bt_unlocked_') === 0) {
   const g = k.slice(12), cur = num(k) || 1;
   if (!(ctx && ctx.win && g === ctx.key && Number(v) === ctx.lvl + 1 && (cur === ctx.lvl || cur === ctx.lvl + 1))) reject();   // allowed: the level comes from the win entry below
   return;
  }
  if (k === 'bt_wallet') { const nv = Number(v), cur = num('bt_wallet'); if (Number.isInteger(nv) && nv >= 0 && nv < cur) spend(cur - nv); else reject(); return; }   // only spending
  let own; try { own = JSON.parse(LS.getItem('bt_skins')) || ['red']; } catch (e) { own = ['red']; }
  if (k === 'bt_skins') {
   let nl; try { nl = JSON.parse(v); } catch (e) { nl = null; }
   const add = nl && Array.isArray(nl) ? nl.filter(x => !own.includes(x)) : [];
   if (nl && nl.length === own.length + 1 && own.every(x => nl.includes(x)) && add.length === 1 && BT.SKINS[add[0]] !== undefined && BT.lastSpend && Date.now() - BT.lastSpend.t < 4000 && BT.lastSpend.amt >= BT.SKINS[add[0]]) { BT.lastSpend.amt -= BT.SKINS[add[0]]; BT.raw(k, v); } else reject();
   return;
  }
  if (k === 'bt_current_skin') { if (own.includes(v)) BT.raw(k, v); else reject(); return; }
  reject();                                                              // everything else can only be changed by the game's own code
 };

 function confetti() {
  if (btCfg().confetti === false) return;
  const cols = ['#ff0055','#ffcc00','#00ff88','#00ccff','#9900ff'];
  for (let i = 0; i < 40; i++) {
   const e = document.createElement('div');
   e.style.cssText = 'position:fixed;top:-10px;left:' + Math.random() * 100 + 'vw;width:8px;height:12px;background:' + cols[i % 5] + ';z-index:99999;pointer-events:none';
   document.body.appendChild(e);
   e.animate([{transform:'translateY(0) rotate(0deg)',opacity:1},{transform:'translateY(105vh) rotate(' + (360 + Math.random() * 360) + 'deg)',opacity:.8}], {duration: 1500 + Math.random() * 1500, easing:'ease-in'}).onfinish = () => e.remove();
  }
 }
 BT.confetti = confetti;
 const ACH = [
  {id:'first',icon:'🏁',name:'First Win',test:() => num('bt_wins') >= 1},
  {id:'w50',icon:'💪',name:'50 Wins',test:() => num('bt_wins') >= 50},
  {id:'s3',icon:'🔥',name:'3-Day Streak',test:() => BT.streak() >= 3},
  {id:'s7',icon:'⚡',name:'7-Day Streak',test:() => BT.streak() >= 7},
  {id:'l10',icon:'🔟',name:'Level 10',test:() => Object.keys(BT_GAMES).some(k => num('bt_unlocked_' + k) >= 10)},
  {id:'l50',icon:'🚀',name:'Level 50',test:() => Object.keys(BT_GAMES).some(k => num('bt_unlocked_' + k) >= 50)},
  {id:'l100',icon:'💯',name:'Level 100',test:() => Object.keys(BT_GAMES).some(k => num('bt_unlocked_' + k) >= 100)},
  {id:'all',icon:'🎮',name:'All-Rounder',test:() => Object.keys(BT_GAMES).every(k => num('bt_unlocked_' + k) >= 2)},
  {id:'gen',icon:'💡',name:'Genius Rank',test:() => num('bt_coins') >= 3000},
  {id:'skins',icon:'🎨',name:'Collector',test:() => { try { return JSON.parse(LS.getItem('bt_skins')).length >= 10; } catch (e) { return false; } }},
  {id:'daily',icon:'🎯',name:'Challenger',test:() => num('bt_daily_total') >= 1},
  {id:'hour',icon:'⏱',name:'1 Hour Trained',test:() => num('bt_time_s') >= 3600},
  {id:'w10',icon:'👍',name:'10 Wins',test:() => num('bt_wins') >= 10},
  {id:'w100',icon:'🏅',name:'100 Wins',test:() => num('bt_wins') >= 100},
  {id:'w500',icon:'🏆',name:'500 Wins',test:() => num('bt_wins') >= 500},
  {id:'l25',icon:'🧗',name:'Level 25',test:() => Object.keys(BT_GAMES).some(k => num('bt_unlocked_' + k) >= 25)},
  {id:'allten',icon:'🌟',name:'Master of All',test:() => Object.keys(BT_GAMES).every(k => num('bt_unlocked_' + k) >= 10)},
  {id:'sch',icon:'🎓',name:'Scholar',test:() => num('bt_coins') >= 1000},
  {id:'mm',icon:'🧠',name:'Mastermind',test:() => num('bt_coins') >= 10000},
  {id:'rich',icon:'💰',name:'Saver',test:() => num('bt_wallet') >= 1000},
  {id:'nb3',icon:'🧩',name:'Deep Memory (N=3)',test:() => num('bt_unlocked_nback') >= 16},
  {id:'sq8',icon:'🔁',name:'Long Sequence',test:() => num('bt_unlocked_seq') >= 16},
  {id:'d10',icon:'📅',name:'10 Daily Challenges',test:() => num('bt_daily_total') >= 10},
  {id:'s30',icon:'⚔️',name:'30-Day Streak',test:() => Math.max(num('bt_best_streak'), BT.streak()) >= 30},
  {id:'h10',icon:'🕰',name:'10 Hours Trained',test:() => num('bt_time_s') >= 36000},
  {id:'lb',icon:'📊',name:'On the Board',test:() => LS.getItem('bt_lb_tier') !== null},
  {id:'lbs',icon:'🥈',name:'Silver Climber',test:() => Number(LS.getItem('bt_lb_tier') || -1) >= 1},
  {id:'lbg',icon:'🥇',name:'Gold Climber',test:() => Number(LS.getItem('bt_lb_tier') || -1) >= 2},
  {id:'lbd',icon:'💎',name:'Diamond Climber',test:() => Number(LS.getItem('bt_lb_tier') || -1) >= 4},
   {id:'gr10',icon:'🎯',name:'Grammar Pro (Level 10)',test:() => num('bt_unlocked_grammar') >= 10},
   {id:'ty10',icon:'⌨️',name:'Fast Fingers (Typing Sprint 10)',test:() => num('bt_unlocked_typing') >= 10},
   {id:'so10',icon:'🔢',name:'Number Sorter (Level 10)',test:() => num('bt_unlocked_sort') >= 10},
   {id:'co10',icon:'🎨',name:'Color Sprinter (Level 10)',test:() => num('bt_unlocked_color') >= 10},
   {id:'ch10',icon:'🔗',name:'Word Linker (Level 10)',test:() => num('bt_unlocked_chain') >= 10},
   {id:'im10',icon:'🖼️',name:'Image Master (Level 10)',test:() => num('bt_unlocked_image') >= 10},
   {id:'re10',icon:'🧩',name:'Pattern Keeper (Level 10)',test:() => num('bt_unlocked_recall') >= 10},
   {id:'newall',icon:'🌟',name:'New Wave (all 6 new games)',test:() => ['typing','sort','color','chain','image','recall'].every(k => (num('bt_unlocked_' + k) || 1) >= 2)}
  ];
 function grantSkins() {   // earned skins appear on their own once you qualify
  let own; try { own = JSON.parse(LS.getItem('bt_skins')) || ['red']; } catch (e) { own = ['red']; }
  const got = BT_SKIN_LIST.filter(s => s.cond && !own.includes(s.id) && ((s.cond === 'lvl100' && GKEYS.some(k => (num('bt_unlocked_' + k) || 1) >= 100)) || (s.cond === 'streak30' && Math.max(num('bt_best_streak'), BT.streak()) >= 30) || (/^tier\d$/.test(s.cond) && Number(LS.getItem('bt_lb_tier') || -1) >= Number(s.cond.slice(4)))));
  if (got.length) { BT.raw('bt_skins', JSON.stringify(own.concat(got.map(s => s.id)))); got.forEach((s, i) => setTimeout(() => toast('🎨 New skin unlocked: ' + s.name + '!'), 1500 + i * 1200)); }
 }
 function checkAch() {
  grantSkins();
  let got; try { got = JSON.parse(LS.getItem('bt_ach')) || []; } catch (e) { got = []; }
  const fresh = ACH.filter(a => !got.includes(a.id) && a.test());
  if (fresh.length) { BT.raw('bt_ach', JSON.stringify(got.concat(fresh.map(a => a.id)))); bonus(25 * fresh.length, 'badge'); fresh.forEach((a, i) => setTimeout(() => toast('🏅 Achievement: ' + a.icon + ' ' + a.name + ' +25 🪙'), 2500 + i * 1200)); }
  return got.concat(fresh.map(a => a.id));
 }
 BT.checkAch = checkAch; BT.achTotal = ACH.length;
 BT.ach = () => { const got = checkAch(); return ACH.map(a => ({id: a.id, icon: a.icon, name: a.name, got: got.includes(a.id)})); };   // for the Achievements popup
 const HOW = {
  grammar:'Read the sentence and tap the word or phrase that fills the gap correctly. Get 10 right to clear the level. Each right answer adds 1 second, and a wrong answer costs 3 seconds. On a keyboard you can press 1, 2, 3 or 4. Higher levels use harder grammar and more choices.',
  math:'Type the answer to the falling equation. Solve 10 to clear the level. Each correct answer adds 1 second.',
  dots:'Tap the numbered dots in order, starting from 1, before time runs out. A wrong tap fails the level.',
  memory:'Watch the glowing blocks, then tap all of them from memory. One wrong tap fails the level.',
  focus:'Tap or type the COLOR of the word, not the word itself. Solve 10 to clear the level.',
  odd:'Tap the one shape that is different from the others (color, size or rotation). Find 10 to clear the level. A wrong tap costs 3 seconds.',
  aim:'Two bubbles fall at once. Tap them before they reach the bottom. Pop 15 to clear the level (the goal rises to 20 by level 100).',
  reflex:'Move your mouse or finger to dodge the falling bubbles. Survive until the timer reaches 0.',
  nback:'A square lights up on the grid, one at a time. <b>N</b> is the number shown at the top of the screen. It tells you how many turns back to look.<br><br>Tap <b>SAME</b> (or press <b>Enter</b>) when the lit square is in the <b>same place it was N turns ago</b>. If it is different, do nothing.<br><br><b>Example, N = 2:</b> top-left, then center, then top-left again. The 3rd square matches the one 2 turns back, so tap SAME. With N = 1 you only compare with the square just before.<br><br>You cannot match during the first N turns. A wrong tap or a missed match is a mistake. 3 mistakes fail the level.',
  seq:'Watch the squares light up one after another. Then <b>tap the same squares in the same order</b>. The sequence gets longer as you level up. One wrong tap fails the level.',
  react:'Wait for the screen to turn green, then tap as fast as you can. Complete several successful trials to clear the level. Too early (red) is a fail for that trial. Average reaction time improves your score feel; higher levels require faster reactions.',
  simon:'Watch the colored pads light up in sequence, then repeat the pattern by tapping them in the same order. The sequence grows longer each round. One mistake fails the level.',
  anagram:'Unscramble the letters to form a valid English word. Tap letters to build your answer, or use the keyboard. Solve the required number of words before time runs out. Harder levels use longer words.',
   typing:'Type the word shown on screen exactly. Clear the goal before time runs out. Higher levels bring longer words and phrases.',
   sort:'Tap the numbers from smallest to largest. A wrong tap ends the level. The grid grows with each level.',
   color:'Read the color NAME shown, then tap the matching color pad as fast as you can. Higher levels ask for more answers in less time.',
   chain:'Pick the word that starts with the last letter of the word shown. Each correct link scores; a wrong link ends the level.',
   image:'Watch the image cards for a moment, then flip two at a time to find every matching pair. Fewer moves are better.',
   recall:'Watch the tiles light up in order, then tap them in the same order. The pattern grows as you level up.'
  };
 const G9 = (lit, extra) => '<div class="dm-g">' + Array.from({length: 9}, (_, i) => '<i' + (lit[i] !== undefined ? ' class="a" style="animation-delay:' + lit[i] + 's"' : '') + '></i>').join('') + '</div>' + (extra || '');
 const DEMO = {
  grammar: () => '<div class="dm"><b class="dm-big">She <span class="dm-blink">goes</span> home.</b></div><div class="dm"><b class="dm-cap">go &nbsp;·&nbsp; goes</b></div>',
  math: () => '<div class="dm"><b class="dm-big">7 + 5 = <span class="dm-blink">12</span></b></div>',
  dots: () => '<div class="dm"><div class="dm-dots"><i></i><i></i><i></i><i></i><i></i></div><b class="dm-big">&nbsp;How many?</b></div>',
  memory: () => '<div class="dm">' + G9({1: 0, 3: .9, 8: 1.8}, '<b class="dm-cap">then tap them</b>') + '</div>',
  focus: () => '<div class="dm"><b class="dm-big" style="color:#33a0ff">RED</b><b class="dm-cap">&nbsp;type the COLOR: BLUE</b></div>',
  aim: () => '<div class="dm"><div class="dm-ring"></div><b class="dm-cap">&nbsp;tap it before it shrinks</b></div>',
  reflex: () => '<div class="dm"><div class="dm-fall"><u></u><s></s></div><b class="dm-cap">&nbsp;dodge the bubbles</b></div>',
  odd: () => '<div class="dm"><div class="dm-g">' + Array.from({length: 9}, (_, i) => '<i style="background:' + (i === 5 ? '#5aa9ff' : '#3a86e0') + '"' + (i === 5 ? ' class="dm-pulse"' : '') + '></i>').join('') + '</div><b class="dm-cap">&nbsp;tap the odd one</b></div>',
  nback: () => '<div class="dm"><div class="dm-g">' + Array.from({length: 9}, (_, i) => '<i' + (i === 0 ? ' class="dm-twice"' : i === 4 ? ' class="dm-once"' : '') + '></i>').join('') + '</div><b class="dm-same">SAME!</b></div>',
  seq: () => '<div class="dm">' + G9({0: 0, 4: .9, 8: 1.8}, '<b class="dm-cap">&nbsp;1 ? 2 ? 3, then repeat</b>') + '</div>',
   typing: () => '<div class="dm"><b class="dm-big" style="letter-spacing:2px">sp<span class="dm-blink">e</span>ed</b><b class="dm-cap">&nbsp;type it before time runs out</b></div>',
   sort: () => '<div class="dm"><b class="dm-big">3 &nbsp; 1 &nbsp; 2</b><b class="dm-cap">&nbsp;tap 1, then 2, then 3</b></div>',
   color: () => '<div class="dm"><b class="dm-big" style="color:#33a0ff">BLUE</b><b class="dm-cap">&nbsp;tap the BLUE pad</b></div>',
   chain: () => '<div class="dm"><b class="dm-big">cat → <span style="color:var(--accent)">tiger</span></b><b class="dm-cap">&nbsp;last letter → first letter</b></div>',
   image: () => '<div class="dm"><div class="dm-g"><i class="a"></i><i></i><i class="a"></i><i></i></div><b class="dm-cap">&nbsp;find the matching images</b></div>',
   recall: () => '<div class="dm">' + G9({0: 0, 4: .9, 8: 1.8}, '<b class="dm-cap">&nbsp;watch, then repeat</b>') + '</div>'
  };
 function showHelp(k) {
  if (!document.getElementById('bt-demo-css')) {
   const st = document.createElement('style'); st.id = 'bt-demo-css';
   st.textContent = '.dm{display:flex;justify-content:center;align-items:center;min-height:92px;margin:4px 0 8px;gap:6px}.dm-g{display:grid;grid-template-columns:repeat(3,24px);gap:5px}.dm-g i{width:24px;height:24px;border-radius:6px;background:#2a2a2a;display:block}.dm-g i.a{animation:dmlit 3.6s infinite}@keyframes dmlit{0%,14%{background:var(--accent);box-shadow:0 0 10px var(--accent)}22%,100%{background:#2a2a2a;box-shadow:none}}.dm-twice{animation:dmtw 3.6s infinite}@keyframes dmtw{0%,12%,50%,62%{background:var(--accent);box-shadow:0 0 10px var(--accent)}16%,46%,66%,100%{background:#2a2a2a;box-shadow:none}}.dm-once{animation:dmon 3.6s infinite}@keyframes dmon{25%,37%{background:var(--accent);box-shadow:0 0 10px var(--accent)}40%,100%,0%{background:#2a2a2a;box-shadow:none}}.dm-same{margin-left:10px;color:var(--accent);opacity:0;animation:dmsame 3.6s infinite}@keyframes dmsame{0%,48%{opacity:0}52%,64%{opacity:1}68%,100%{opacity:0}}.dm-big{font-size:1.5rem}.dm-cap{font-size:.8rem;opacity:.8}.dm-blink{animation:dmbl 1.6s infinite}@keyframes dmbl{0%,45%{opacity:0}55%,100%{opacity:1}}.dm-dots{position:relative;width:70px;height:60px}.dm-dots i{position:absolute;width:10px;height:10px;border-radius:50%;background:var(--accent);animation:dmdot 2.4s infinite}.dm-dots i:nth-child(1){left:4px;top:8px}.dm-dots i:nth-child(2){left:40px;top:4px;animation-delay:.1s}.dm-dots i:nth-child(3){left:22px;top:30px;animation-delay:.2s}.dm-dots i:nth-child(4){left:54px;top:36px;animation-delay:.3s}.dm-dots i:nth-child(5){left:8px;top:46px;animation-delay:.4s}@keyframes dmdot{0%,40%{opacity:1}55%,100%{opacity:0}}.dm-ring{width:54px;height:54px;border:3px solid var(--accent);border-radius:50%;animation:dmring 1.8s infinite}@keyframes dmring{0%{transform:scale(1);opacity:1}85%{transform:scale(.25);opacity:1}100%{transform:scale(.25);opacity:0}}.dm-fall{position:relative;width:60px;height:70px;overflow:hidden}.dm-fall u{position:absolute;left:10px;top:-14px;width:14px;height:14px;border-radius:50%;background:#f44;animation:dmfall 1.6s infinite linear}.dm-fall s{position:absolute;left:8px;bottom:2px;width:14px;height:14px;border-radius:50%;background:#fff;animation:dmdodge 3.2s infinite ease-in-out}@keyframes dmfall{to{transform:translateY(90px)}}@keyframes dmdodge{0%,100%{transform:translateX(0)}50%{transform:translateX(36px)}}.dm-pulse{animation:dmpu 1.2s infinite}@keyframes dmpu{50%{transform:scale(1.18)}}';
   document.head.appendChild(st);
  }
  const o = document.createElement('div');
  o.className = 'bt-help'; o.tabIndex = -1; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', BT_GAMES[k] + ' — how to play');
  o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:99998;display:flex;align-items:center;justify-content:center;padding:20px';
  o.innerHTML = '<div class="bt-help-box" style="max-width:340px;max-height:92vh;overflow:auto;background:#111;color:#fff;border:2px solid var(--accent);border-radius:16px;padding:22px;text-align:center;line-height:1.5"><h2 style="margin-top:0">' + BT_GAMES[k] + ': how to play</h2>' + (DEMO[k] ? DEMO[k]() : '') + '<p>' + HOW[k] + '</p><p style="font-size:.75rem;opacity:.6;margin:0 0 12px">Space or P pauses the game.</p><button style="padding:10px 28px;border-radius:20px;border:2px solid var(--accent);background:none;color:#fff;cursor:pointer;font-size:1rem">Got it</button></div>';
  const wasPaused = !!BT.paused;
  if (typeof game !== 'undefined' && game.isPlaying) pause(true);   // reading the rules must never cost you the round
  let closed = false;
  const close = () => {
   if (closed) return; closed = true;
   document.removeEventListener('keydown', onKey);
   BT.raw('bt_seen_' + k, '1');
   if (!wasPaused && typeof game !== 'undefined' && game.isPlaying) pause(false);
   if (document.documentElement.classList.contains('bt-anim')) { o.classList.add('bt-out'); setTimeout(() => o.remove(), 200); } else o.remove();
  };
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  o.querySelector('button').onclick = close;
  o.addEventListener('pointerdown', e => { if (e.target === o) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(o); o.focus();
 }
 function pause(on) {
  BT.paused = on; BT.sync();
  let o = document.getElementById('bt-pause');
  if (on && !o) {
   o = document.createElement('div'); o.id = 'bt-pause';
   o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);color:#fff;z-index:99997;display:flex;flex-direction:column;align-items:center;justify-content:center';
   o.innerHTML = '<h1>⏸ PAUSED</h1><button style="padding:12px 34px;border-radius:25px;border:2px solid var(--accent);background:none;color:#fff;cursor:pointer;font-size:1.2rem">Resume</button>';
   o.querySelector('button').onclick = () => pause(false);
   document.body.appendChild(o);
  }
  if (!on && o) o.remove();
 }

 const WIN_MSGS = ["🔥 LEVEL CRUSHED!", "💥 THAT WAS CLEAN!", "⚡ YOU'RE ON FIRE!", "🧠 BIG BRAIN ENERGY!", "🚀 LEVEL UP, LEGEND!", "😤 UNSTOPPABLE!", "🏆 ABSOLUTE WIN!", "✨ SHARP. VERY SHARP."];
 const LOSE_MSGS = ["So close. Run it back! 🔥", "Warm-up round. Go again! 💪", "That one stung. The next one's yours! ⚡", "Almost! Your brain is getting sharper. 🧠", "Every legend drops a round. Again! 🚀", "Shake it off. You've got this! 😤"];
 const TIME_MSGS = ["⏱️ The clock won that one. Beat it next time!", "⏱️ Just a few seconds short. Go again! 🔥", "⏱️ So close! Speed it up. You can do it! ⚡"];
 const HIT_MSGS = ["💥 Clipped! Dodge it back!", "😤 The bubbles got you. Not next time!", "🔥 One tiny slip. Run it back!"];
 const pick = (arr, key) => { let i; do { i = Math.floor(Math.random() * arr.length); } while (arr.length > 1 && i === BT['_last' + key]); BT['_last' + key] = i; return arr[i]; };
 function resultMessage(h, original) {
  const lose = original.includes('💀'), lvl = typeof selectedLvl !== 'undefined' ? selectedLvl : '';
  const p = document.createElement('p'); p.style.cssText = 'margin:6px 0 0;font-size:1.05rem;opacity:.85;max-width:90%';
  if (lose) {
   h.textContent = pick(/WASTED/i.test(original) ? HIT_MSGS : /TIME/i.test(original) ? TIME_MSGS : LOSE_MSGS, 'l');
   let n = 1; try { n = (parseInt(sessionStorage.getItem('bt_ls_' + KEY + '_' + lvl)) || 0) + 1; sessionStorage.setItem('bt_ls_' + KEY + '_' + lvl, n); } catch (e) {}
   p.textContent = n >= 3 ? 'Tip: use ◀ to warm up on an easier level, then come back stronger. 💪' : 'Level ' + lvl + ' is waiting. Try again!';
  } else {
   h.textContent = pick(WIN_MSGS, 'w');
   try { sessionStorage.removeItem('bt_ls_' + KEY + '_' + lvl); } catch (e) {}
   p.textContent = '+' + (BT.lastReward || BT.reward(lvl)) + ' BP · +' + (BT.lastCoins || 0) + ' 🪙 · Level ' + lvl + ' cleared' + (BT.lastDomain ? ' · ' + BT.lastDomain : '') + (BT.lastTF && BT.lastTF !== 1 ? ' · timer ×' + BT.lastTF.toFixed(2) : '') + (BT.newBest ? ' · ⚡ New best time!' : '');
  }
  h.after(p);
 }

 // Save tools
 BT.dailyNext = (key, n, total) => {   // popup after a daily game: counts down, then opens the next one by itself
  setTimeout(() => {
   if (document.getElementById('bt-dnext')) return;
   const b = document.createElement('div'); b.id = 'bt-dnext'; let t = 5, dead = false;
   b.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99997;background:#111;color:#fff;border:2px solid var(--accent);border-radius:16px;padding:12px 16px;text-align:center;max-width:90vw;box-shadow:0 6px 24px rgba(0,0,0,.5)';
   if (document.documentElement.classList.contains('bt-anim')) b.style.animation = 'nx-sheet .3s cubic-bezier(.2,.9,.3,1.1) both';
   const go = () => { dead = true; b.remove(); const u = FILES[key]; if (window.NX && NX.navigate) NX.navigate(u); else location.href = u; };
   const draw = () => { b.innerHTML = '🎯 Daily ' + n + '/' + total + ' done!<br>Next: <b>' + BT_GAMES[key] + '</b> in ' + t + 's<br><button id="dn-go" style="margin:8px 6px 0;padding:6px 16px;border-radius:14px;border:2px solid var(--accent);background:none;color:#fff;cursor:pointer">Go now</button><button id="dn-stay" style="margin:8px 6px 0;padding:6px 16px;border-radius:14px;border:2px solid #666;background:none;color:#ccc;cursor:pointer">Stay</button>'; b.querySelector('#dn-go').onclick = go; b.querySelector('#dn-stay').onclick = () => { dead = true; b.remove(); }; };
   const tick = () => { if (dead) return; if (BT.paused) { setTimeout(tick, 500); return; } t--; if (t <= 0) go(); else { draw(); setTimeout(tick, 1000); } };
   draw(); document.body.appendChild(b); setTimeout(tick, 1000);
  }, 1800);
 };
 BT.saveString = () => {   // everything worth saving. Login tokens and cloud-save keys are never included.
  const o = {}; for (let i = 0; i < LS.length; i++) { const k = LS.key(i); if (k.startsWith('bt_') && !/^bt_(cloud|lb_session|epoch)/.test(k)) o[k] = LS.getItem(k); }
  return btoa(unescape(encodeURIComponent(JSON.stringify(o))));
 };
 BT.exportSave = () => {
  const s = BT.saveString();
  (navigator.clipboard ? navigator.clipboard.writeText(s) : Promise.reject()).then(() => alert('Save code copied!'), () => prompt('Copy your save code:', s));
 };
 BT.applySave = (s, noReload) => {   // checks the signature, then replaces the progress. Returns true if it worked.
  try { const o = JSON.parse(decodeURIComponent(escape(atob(String(s).trim())))); const body = JSON.stringify(Object.fromEntries(Object.keys(o).filter(PROT).sort().map(k => [k, o[k]])));
   if (!o.bt_sig || hash(SALT + body) !== o.bt_sig) return false;
   Object.keys(LS).filter(PROT).forEach(k => LS.removeItem(k)); noSign = true;
   Object.keys(o).forEach(k => k.startsWith('bt_') && !/^bt_(cloud|lb_session|epoch)/.test(k) && rawSet.call(LS, k, o[k])); noSign = false; sign(); if (!noReload) location.reload(); return true; }
  catch (e) { return false; }
 };
 BT.importSave = () => {
  const s = prompt('Paste your save code:'); if (!s) return;
  if (!BT.applySave(s)) alert('Invalid, edited or old save code. Export a fresh code from the updated game.');
 };
 BT.resetSave = async force => {   // force = the Reset popup in Settings already asked
  if (!(force || confirm('Erase ALL progress, settings and offline copies on this device? This cannot be undone.'))) return;
  try { LS.clear(); } catch (e) { /* ignore */ }                                                               // every saved value
  try { sessionStorage.clear(); } catch (e) { /* ignore */ }
  try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (e) { /* ignore */ }   // offline copies of the pages
  try { if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch (e) { /* ignore */ }
  try { if (window.indexedDB && indexedDB.databases) for (const d of await indexedDB.databases()) indexedDB.deleteDatabase(d.name); } catch (e) { /* ignore */ }
  location.replace('index.html');                                                                               // fresh start from the home page
 };

 document.addEventListener('DOMContentLoaded', () => {
  if (tamperMsg) { toast(tamperMsg); tamperMsg = ''; }
  const st = document.createElement('style');
  st.textContent = '.bt-paused *{animation-play-state:paused!important}';
  document.head.appendChild(st);

  // Home / About: stats and rank table
  const s = document.getElementById('bt-stats');
  if (s) s.innerHTML = '🔥 ' + BT.streak() + '-day streak · 🏁 ' + num('bt_wins') + ' wins · ⏱ ' + Math.round(num('bt_time_s') / 60) + ' min trained<details><summary>Game levels</summary>' +
   Object.entries(BT_GAMES).map(([k, n]) => n + ' L' + (num('bt_unlocked_' + k) || 1)).join(' · ') + '</details>';
  const rl = document.getElementById('rank-list');
  if (rl) rl.innerHTML = BT_RANKS.map((r, i) => { const n = BT_RANKS[i + 1];
   return '<li><span class="rank-name">' + r.icon + ' ' + r.name.toUpperCase() + '</span> <span class="rank-val">' + r.min.toLocaleString() + (n ? ' - ' + (n.min - 1).toLocaleString() : '+') + ' BP (🧠)</span></li>'; }).join('');

  // Game pages: lose sound + level picker
  const gc = document.getElementById('game-container');
  if (gc) {
   let said = false;
   const b0 = document.getElementById('btn-container');
   new MutationObserver(() => {
    const b = document.getElementById('btn-container'); if (!b) return;
    const show = getComputedStyle(b).display !== 'none', h = b.querySelector('h1');
    if (!show) { said = false; return; }
    if (said || !h || h.dataset.bt) return;
    const t = h.textContent, lose = t.includes('💀');
    if (!lose && !/CLEAR|SURVIVED/i.test(t)) return;
    said = true; h.dataset.bt = '1';
    if (lose) { beep([[220,.2],[165,.35]]); buzz([120,60,120]); }
    resultMessage(h, t);
   }).observe(b0 || gc, {childList: true, subtree: true, attributes: true, attributeFilter: ['style']});   // only the end panel, not the animated play area
  }
  const key = PAGES[location.pathname.split('/').pop()], d = document.getElementById('lvl-display');
  if (key && d) {
   // ---------- Friend Challenge: the room picks the game and the level ----------
   try {
    const c = JSON.parse(LS.getItem('bt_chl'));
    if (c && c.room && c.game === key && c.level >= 1 && (!c.until || Date.now() < c.until + 120000)) BT.chl = c;
   } catch (e) { BT.chl = null; }
   if (BT.chl && typeof selectedLvl !== 'undefined') {
    selectedLvl = Math.max(1, Math.min(10000, parseInt(BT.chl.level) || 1));
    const ban = document.createElement('div');
    ban.className = 'bt-chl-ban';
    ban.setAttribute('role', 'status');
    ban.innerHTML = '⚔️ <b>Match</b> · ' + BT_GAMES[key] + ' · level ' + selectedLvl +
     '<small>Same level for everyone, it never goes up · fastest clean clear wins · coins are paid when the match ends</small>';
    document.body.insertBefore(ban, document.body.firstChild);
    document.documentElement.classList.add('bt-chl-on');
    // The level is fixed for the whole match: "Next level" is replaced, and the shown result never claims solo rewards.
    const lockMatchUI = () => {
     document.querySelectorAll('#btn-container button, .game-btn').forEach(bn => {
      if (bn.dataset.chl || !/^\s*next/i.test(bn.textContent)) return;
      bn.dataset.chl = '1'; bn.textContent = '🏁 BACK TO MATCH';
      bn.onclick = ev => { ev.preventDefault(); const fb = document.querySelector('[aria-label="Friends and challenges"]'); if (fb) fb.click(); else location.href = 'index.html'; };
     });
     document.querySelectorAll('.nx-result-msg').forEach(m => {
      if (m.dataset.chl || !/cleared|BP/i.test(m.textContent)) return;
      m.dataset.chl = '1'; m.textContent = '✅ Cleared in ' + (BT.chlSec || '?') + 's. Your time was sent. The winner earns coins when the match ends.';
     });
    };
    new MutationObserver(lockMatchUI).observe(document.body, {childList: true, subtree: true, characterData: true});
   }
   const mk = (txt, dl) => {
    const b = document.createElement('button'); b.textContent = txt;
    b.setAttribute('aria-label', dl > 0 ? 'Next level' : 'Previous level');
    b.style.cssText = 'background:none;border:1px solid var(--border);color:var(--text);border-radius:8px;cursor:pointer;margin:0 6px;padding:0 8px;min-width:34px;min-height:34px;font-size:1rem';
    if (BT.chl) { b.disabled = true; b.style.opacity = '.3'; b.style.cursor = 'default'; }
    b.onclick = () => {
     if (BT.chl || typeof game === 'undefined' || game.isPlaying) return;   // the level is fixed by the challenge
     selectedLvl = Math.min(num('bt_unlocked_' + key) || 1, Math.max(1, selectedLvl + dl));
     game.updateUI && game.updateUI();
    };
    return b;
   };
   d.before(mk('◀', -1)); d.after(mk('▶', 1));
   if (BT.chl) {   // a match is timed: start as soon as the page is ready, unless the rules or welcome are open
    const sb = document.getElementById('start-btn') || document.getElementById('main-start-btn');
    if (sb) {
     let attempts = 0;
     const iv = setInterval(() => {   // pause-aware: does not tick while a modal pauses the page
      if (!BT.chl || typeof game === 'undefined' || game.isPlaying) { clearInterval(iv); return; }
      if (document.querySelector('.bt-help, .bt-modal')) return;   // wait for the dialog, without using up attempts
      if (++attempts > 4) { clearInterval(iv); return; }
      sb.click();
     }, 600);
    }
   }
  }

  // Focus game: tap-to-answer color buttons (better on phones)
  const ans = document.getElementById('ans'), ia = document.getElementById('input-area');
  if (ans && ia && typeof colorList !== 'undefined') {
   ans.setAttribute('inputmode', 'none'); document.documentElement.classList.add('bt-colors');
   const row = document.createElement('div');
   row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:10px;width:95%;max-width:800px';
   colorList.forEach(c => {
    const b = document.createElement('button'); b.textContent = c.name;
    b.className = 'fbtn'; b.dataset.sym = c.sym || ''; b.style.setProperty('--c', c.hex); b.style.setProperty('--cb', c.cb || c.hex);
    b.style.cssText += ';padding:10px 12px;border-radius:10px;background:var(--bg);font-weight:bold;cursor:pointer';
    b.onclick = () => { ans.value = c.name; ans.dispatchEvent(new Event('input')); };
    row.appendChild(b);
   });
   ia.after(row);
  }
  const got = checkAch();
  const ds = document.getElementById('daily-state');
  if (ds) {
    const st = BT.dailyState();
    ds.textContent = st.complete ? '✅' : st.done.length + '/' + st.list.length;
    const btn = ds.closest('.quick-btn') || ds.parentElement;
    if (btn) btn.classList.toggle('daily-pending', !st.complete && st.done.length < st.list.length);
  }
  const dl = document.getElementById('bt-daily');
  if (dl) {
   const k = BT.daily(), done = LS.getItem('bt_daily_done') === BT.today(); let pr; try { pr = JSON.parse(LS.getItem('bt_daily_prog')) || {}; } catch (e) { pr = {}; }
   const dn = pr.d === BT.today() && Array.isArray(pr.done) ? pr.done : [];
   dl.innerHTML = done ? '✅ Daily challenge complete! Come back tomorrow.' : '🎯 ' + (k.theme || 'Mixed') + ': ' + k.list.map(x => (dn.includes(x) ? '✅ ' : '▶ ') + '<a href="' + FILES[x] + '" style="color:var(--accent)">' + BT_GAMES[x] + '</a>').join(' → ') + ' · +80 🪙';
  }
  const domEl = document.getElementById('bt-domains');
  if (domEl && BT.paintDomains) BT.paintDomains(domEl);
  const as = document.getElementById('ach-state');
  if (as) as.textContent = got.length + '/' + ACH.length;
  const ac = document.getElementById('bt-ach');
  if (ac) ac.innerHTML = ACH.map(a => '<div title="' + a.name + '" style="width:76px;text-align:center;font-size:.65rem;opacity:' + (got.includes(a.id) ? 1 : .25) + '"><div style="font-size:1.7rem">' + a.icon + '</div>' + a.name + '</div>').join('');
  const cl = document.getElementById('bt-cal');
  if (cl) {
   let mo = new Date(); mo = new Date(mo.getFullYear(), mo.getMonth(), 1);
   const draw = () => {
    const cal = BT.cal(), y = mo.getFullYear(), m = mo.getMonth(), first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), today = iso(new Date());
    let h = '<div class="cal-head"><button class="header-btn" id="cal-prev" aria-label="Previous month">◀</button><b>' + mo.toLocaleString('en', {month: 'long', year: 'numeric'}) + '</b><button class="header-btn" id="cal-next" aria-label="Next month">▶</button></div>';
    h += '<div class="cal-grid">' + ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => '<span class="cal-dow">' + d + '</span>').join('');
    for (let i = 0; i < first; i++) h += '<span></span>';
    for (let d = 1; d <= days; d++) {
     const k = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'), v = cal[k] || 0;
     h += '<span class="cal-day' + (v ? ' on' : '') + (k === today ? ' today' : '') + '" title="' + (v === 2 ? 'Daily challenge done' : v ? 'Won a level' : '') + '">' + d + (v === 2 ? '<i>⭐</i>' : '') + '</span>';
    }
    const s = BT.streak();
    h += '</div><div class="cal-foot">🔥 Streak: <b>' + s + '</b> day' + (s === 1 ? '' : 's') + ' · Best: <b>' + Math.max(num('bt_best_streak'), s) + '</b> · ⭐ = daily challenge done</div>';
    cl.innerHTML = h;
    document.getElementById('cal-prev').onclick = () => { mo = new Date(y, m - 1, 1); draw(); };
    document.getElementById('cal-next').onclick = () => { mo = new Date(y, m + 1, 1); draw(); };
   };
   draw();
  }
  if (key && d) {
   const hb = (txt, label, fn) => { const b = document.createElement('button'); b.textContent = txt; b.setAttribute('aria-label', label); b.style.cssText = 'background:none;border:1px solid var(--border);color:var(--text);border-radius:8px;cursor:pointer;margin-left:6px;padding:0 8px;min-width:34px;min-height:34px;font-size:1rem'; b.onclick = fn; return b; };
   const pbEl = document.createElement('small'); pbEl.style.cssText = 'display:block;font-size:.65rem;color:var(--subtext);text-align:center';
   d.parentElement.append(hb('?', 'How to play', () => showHelp(key)), hb('⏸', 'Pause', () => { if (typeof game !== 'undefined' && game.isPlaying) pause(true); }), pbEl);
   const showPB = () => { let p; try { p = JSON.parse(LS.getItem('bt_pb')) || {}; } catch (e) { p = {}; } const v = (p[key] || {})[selectedLvl]; pbEl.textContent = v ? '⚡ Best: ' + v + 's' : ''; };
   showPB(); setInterval(showPB, 1000);   // the wrapped interval pauses with the game and while hidden
   if (typeof game !== 'undefined') { const s0 = game.start.bind(game); game.start = () => {
     if (BT.chl && typeof selectedLvl !== 'undefined') { selectedLvl = BT.chl.level; if (game.updateUI) game.updateUI(); }   // a match is always played at its own level
     BT.t0 = Date.now(); BT.active = 0; clearInterval(BT._ai);
     BT._ai = setInterval(() => { BT.active += 0.25; }, 250);              // counts only time the game is really running (not paused, not hidden)
     s0();
     const t0 = typeof game.time === 'number' ? game.time : game.timeLeft;   // the seconds the game gave at the start
     BT.maxActive = (typeof t0 === 'number' && BT.BONUS[KEY] !== undefined) ? t0 + BT.BONUS[KEY] + 4 : Infinity;
    };
    const e0 = game.end.bind(game);
    game.end = (res, ...a) => {
     const lvl0 = typeof selectedLvl !== 'undefined' ? selectedLvl : 1;
     const sec = BT.t0 ? (Date.now() - BT.t0) / 1000 : 0;
     // Early levels are naturally short, so the floor grows with the level instead of rejecting an honest fast clear.
     const need = KEY === 'reflex' ? BT.time('reflex', 20) - 3 : Math.min(BT.MIN_S[KEY] || 3, 1.1 + lvl0 * 0.15);
     const why = res !== 'win' ? 'not a win' : sec < need ? 'cleared in ' + sec.toFixed(1) + 's, minimum ' + need.toFixed(1) + 's' : (BT.active || 0) > (BT.maxActive || Infinity) ? 'played too long' : typeof selectedLvl === 'undefined' ? 'no level' : '';
     BT.ctx = {win: !why, why, key: KEY, lvl: lvl0, sec};
     if (!why && BT.chl && BT.chl.game === KEY) {   // a clean challenge clear: let social.js send the time
      BT.chlSec = Math.round(sec * 10) / 10;
      try {
       const prev = JSON.parse(LS.getItem('bt_chl_res'));
       if (!prev || prev.room !== BT.chl.room || sec < prev.secs) LS.setItem('bt_chl_res', JSON.stringify({room: BT.chl.room, secs: Math.round(sec * 10) / 10, at: Date.now()}));
      } catch (e) { /* ignore */ }
      setTimeout(() => document.dispatchEvent(new CustomEvent('bt:challenge')), 80);
     }
     try { return e0(res, ...a); } finally { BT.ctx = null; busy = false; clearInterval(BT._ai); }
    };
   }
   if (!LS.getItem('bt_seen_' + key)) showHelp(key);
  }
  // Answer-box pages (Math, Focus): pin the layout to the part of the screen above the keyboard
  if (document.getElementById('input-area')) {
   const vv = window.visualViewport, root = document.documentElement; let base = 0, lastW = 0;
   const fit = () => {
    const h = vv ? vv.height : innerHeight;
    if (innerWidth !== lastW) { lastW = innerWidth; base = h; }
    base = Math.max(base, h);
    root.style.setProperty('--vvh', h + 'px'); root.style.setProperty('--vvt', (vv ? vv.offsetTop : 0) + 'px');
    root.classList.toggle('kb', h < base * 0.75);
    window.scrollTo(0, 0);
   };
   (vv || window).addEventListener('resize', fit); if (vv) vv.addEventListener('scroll', fit); fit();
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !/NyxApseApp/.test(navigator.userAgent)) navigator.serviceWorker.register('sw.js').catch(() => {});
 });
})();

// Remove the how-to-play line from the board as soon as a round begins.
(function () {
  const setup = () => {
    const box = document.querySelector('#game-container[data-hint]'); if (!box) return;
    const btn = document.querySelector('.game-btn');
    const mo = new MutationObserver(() => done());
    const done = () => { box.removeAttribute('data-hint'); mo.disconnect(); };
    mo.observe(box, {childList: true});
    if (btn) { mo.observe(btn, {attributes: true, attributeFilter: ['style']}); btn.addEventListener('click', done); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
