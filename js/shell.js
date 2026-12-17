/* shell.js - settings, profile, welcome screen, menu and the focus sound (shared by every page) */
(function () {
 const LS = localStorage, $ = s => document.querySelector(s);
 const AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐙', '🦉', '🐺', '🐧', '🦄', '🐲', '🤖'];
 const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
 const num = k => parseInt(LS.getItem(k)) || 0;
 const AV = (a, n) => window.NXAv ? NXAv.html(a, n || 24) : esc(a);   // an emoji, or one of the drawn icons
 const getProfile = () => { try { return JSON.parse(LS.getItem('bt_profile')); } catch (e) { return null; } };
 const setProfile = p => LS.setItem('bt_profile', JSON.stringify(p));

 // ---------- Focus sound: keeps playing from page to page ----------
 let ctx, src, gain, kind = null;
 const NOISE_TRIM = 0.5;   // white, pink and brown noise play at half of the old loudness (the Volume slider still goes from quiet to loud)
 function buffer(type) {
  const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), o = buf.getChannelData(0);
  if (type === 'white') { for (let i = 0; i < n; i++) o[i] = (Math.random() * 2 - 1) * 0.5; }
  else if (type === 'pink') {
   let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
   for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    o[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.2; b6 = w * 0.115926; }
  } else { let last = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; o[i] = (last + 0.02 * w) / 1.02; last = o[i]; o[i] *= 3.5; } }
  return buf;
 }
 function applyNoise() {
  const c = btCfg();
  if (c.noise === 'off') { if (gain && ctx) gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1); return; }
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  if (!gain) { gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination); }
  if (kind !== c.noise) {
   if (src) { try { src.stop(); } catch (e) {} }
   src = ctx.createBufferSource(); src.buffer = buffer(c.noise); src.loop = true; src.connect(gain); src.start(); kind = c.noise;
  }
  gain.gain.setTargetAtTime(c.vol * NOISE_TRIM, ctx.currentTime, 0.15);
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
 }
 // browsers may block sound until the first tap on a new page
 document.addEventListener('pointerdown', () => { if (ctx && ctx.state === 'suspended' && btCfg().noise !== 'off') ctx.resume().catch(() => {}); }, {passive: true});
 document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (btCfg().noise !== 'off') ctx.resume().catch(() => {}); });
 window.NXaudio = {apply: applyNoise, state: () => ({kind, ctx: ctx && ctx.state})};
 applyNoise();

 // ---------- Leaderboard on/off (joins the online board when it is set up) ----------
 async function setLeaderboard(on, say) {
  const tell = t => { if (say) say(t); };
  if (!on) { btSave({leaderboard: false}); tell('Your future wins will no longer be sent to the leaderboard. To remove your name from the public board, use "Delete my leaderboard data".'); return true; }
  if (!window.LB || !LB.configured()) { tell('The online leaderboard is not switched on in this version yet.'); return false; }
  const p = getProfile(); if (!p) { tell('Pick a nickname first: open Profile.'); return false; }
  if (LS.getItem('bt_terms') !== '1') {
   if (!confirm('To join the leaderboard you must be 16 or older (or older if your country requires it) and agree to the Terms (terms.html) and the Privacy Policy (privacy.html).\n\nYour nickname, avatar and wins are sent to the server and other players can see them.\n\nDo you agree?')) { tell('Not joined. You can still play everything offline.'); return false; }
   LS.setItem('bt_terms', '1');
  }
  tell('Joining...');
  const r = await LB.join(p.name, p.avatar);
  if (r.ok) { btSave({leaderboard: true}); tell('You are on the leaderboard as ' + p.name + '.'); LB.queueSubmit(); return true; }
  tell(r.error === 'nickname_taken' ? 'That nickname is already taken. Change it in Profile and try again.' : r.error === 'bad_nickname' ? 'That nickname is not allowed. Change it in Profile.' : 'Could not reach the leaderboard' + (r.code ? ' (' + r.code + ')' : '') + '. ' + lbHelp(r.code) + 'Try again later.');
  return false;
 }

 // what a server error code usually means (shown on the leaderboard screens so a problem can be found quickly)
 const lbHelp = c => /^http_(404|400)$/.test(c || '') ? 'The server database may not be set up yet. ' : /^http_(401|403|422)$/.test(c || '') ? 'The server refused the request (anonymous sign-ins may be switched off). ' : '';
 // ---------- Modals ----------
 let pausedByModal = false;
 function modal(html, locked, cls, onClose) {
  const m = document.createElement('div'); m.className = 'bt-modal' + (cls ? ' ' + cls : ''); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.tabIndex = -1;
  if (locked) m.dataset.locked = '1';
  m.innerHTML = '<div class="bt-card">' + html + '</div>';
  const prevFocus = document.activeElement;
  let closed = false;
  const finish = () => {
   if (closed) return; closed = true;
   m.remove();
   if (onClose) { try { onClose(); } catch (e) { /* ignore */ } }
   if (pausedByModal && !$('.bt-modal')) { BT.paused = false; BT.sync(); pausedByModal = false; }
   if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* ignore */ } }
  };
  const close = () => { if (m.dataset.closing) return; if (document.documentElement.classList.contains('bt-anim')) { m.dataset.closing = '1'; m.classList.add('bt-out'); setTimeout(finish, 200); } else finish(); };
  m.addEventListener('click', e => { if (e.target.closest('[data-close]') || (e.target === m && !locked)) close(); });
  document.body.appendChild(m);
  // move focus into the dialog so keyboard and screen-reader users are not left on the page behind
  const first = m.querySelector('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
  setTimeout(() => { try { (first || m).focus(); } catch (e) { /* ignore */ } }, 0);
  if (typeof game !== 'undefined' && game.isPlaying && !BT.paused) { BT.paused = true; BT.sync(); pausedByModal = true; }
  return {el: m, close};
 }
 // Escape closes the top dialog; Tab is trapped inside it while it is open.
 document.addEventListener('keydown', e => {
  const ms = document.querySelectorAll('.bt-modal'), m = ms[ms.length - 1];
  if (e.key === 'Escape') { document.body.classList.remove('menu-open'); if (m && !m.dataset.locked) { const x = m.querySelector('[data-close]'); if (x) x.click(); } return; }
  if (e.key === 'Tab' && m) {
   const f = [...m.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled && el.offsetParent !== null);
   if (!f.length) { e.preventDefault(); m.focus(); return; }
   const first = f[0], last = f[f.length - 1];
   if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
   else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
 });
 const head = t => '<div class="bt-head"><h2>' + t + '</h2><button class="bt-x" data-close aria-label="Close">✕</button></div>';

 // ---------- Settings ----------
 function openSettings() {
  const seg = (key, opts) => '<div class="seg" data-key="' + key + '">' + opts.map(o => '<button data-v="' + o[0] + '">' + o[1] + '</button>').join('') + '</div>';
  const sw = (key, label) => '<div class="row"><span>' + label + '</span><input type="checkbox" class="sw" data-key="' + key + '"></div>';
  const m = modal(head('⚙️ Settings') +
   '<div class="tabs"><button data-tab="sound" class="on">🔊 Sound</button><button data-tab="look">🎨 Look</button><button data-tab="effects">✨ Effects</button><button data-tab="online">🏆 Online</button><button data-tab="data">💾 Data</button></div><div class="tab on" data-tab="sound"><h3>🔊 Sound</h3><div class="row"><span>Focus sound</span>' + seg('noise', [['off', 'Off'], ['brown', 'Brown'], ['pink', 'Pink'], ['white', 'White']]) + '</div>' +
   '<div class="row"><span>Volume</span><input type="range" data-key="vol" min="0.05" max="1.5" step="0.05"></div>' + sw('sfx', 'Sound effects') + sw('vibe', 'Vibration') +
   '</div><div class="tab" data-tab="look"><h3>🎨 Look</h3><div class="row"><span>Theme</span>' + seg('theme', [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Auto']]) + '</div>' +
   '<div class="row"><span>Style</span>' + seg('style', [['neon', 'Neon'], ['minimal', 'Minimal']]) + '</div>' +
   '<p class="hint">Minimal is flat, sleek and fast: no glow, shadows, grain, blur or colour animation. It keeps your colours.</p>' + sw('mono', 'Black &amp; white') + sw('cb', 'Colorblind-friendly (symbols + safe colours)') + sw('big', 'Large text') + sw('compact', 'Compact layout') +
   '</div><div class="tab" data-tab="effects"><h3>✨ Effects</h3>' + sw('anim', 'Menu, popup and page-slide animations (off in Minimal style and when your device asks for reduced motion)') + sw('glow', 'Glow effects') + sw('grain', 'Background grain') + sw('confetti', 'Confetti') + '<p class="hint">Minimal style turns glow, grain and confetti off for speed.</p>' +
   '</div><div class="tab" data-tab="online"><h3>🏆 Leaderboard</h3>' + sw('leaderboard', 'Show me on leaderboards') + '<p class="hint" id="lb-note"></p><div class="bt-btns"><button class="bt-btn" data-act="lbdel">Delete my leaderboard data</button></div>' +
   '<h3>☁️ Cloud save</h3><div class="row"><span>Back up my progress automatically</span><input type="checkbox" class="sw" data-key="cloud"></div><p class="hint">Off by default. When on, your game progress is stored on the server, so you can restore it after clearing data or on a new phone. For players 16 and older. <a href="privacy.html">Privacy</a></p><div class="bt-btns"><button class="bt-btn" data-act="cloudcode">🔑 Show my code</button><button class="bt-btn" data-act="cloudsync">🔄 Save now</button></div><p class="hint" id="cloud-note"></p>' +
   '</div><div class="tab" data-tab="data"><h3>💾 Data</h3><div class="bt-btns"><button class="bt-btn" data-act="export">📤 Export</button><button class="bt-btn" data-act="import">📥 Import</button><button class="bt-btn" data-act="reset">🗑 Reset</button><button class="bt-btn" data-act="cache">🧹 Clear app cache</button></div>' +
   '<p class="hint">Export shows a short code and a QR code (needs Cloud save on). Import takes the code, a scanned QR, or a photo of one, to move your progress to another device.</p>' +
   '<p class="hint"><a href="about.html">About</a> · <a href="privacy.html">Privacy</a> · <a href="terms.html">Terms</a></p></div>', false, 'bt-side');   // a side panel, not a centred popup
  const el = m.el;
  const sync = () => { const c = btCfg();
   el.querySelectorAll('.seg').forEach(s => s.querySelectorAll('button').forEach(b => b.classList.toggle('on', c[s.dataset.key] === b.dataset.v)));
   el.querySelectorAll('input.sw').forEach(i => { i.checked = i.dataset.key === 'cloud' ? !!(window.LB && LB.cloud.on()) : !!c[i.dataset.key]; });
   const v = el.querySelector('[data-key="vol"]'); v.value = c.vol; };
  el.addEventListener('click', e => {
   const tb = e.target.closest('.tabs button');
   if (tb) { el.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === tb)); el.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x.dataset.tab === tb.dataset.tab)); return; }
   const b = e.target.closest('.seg button'), a = e.target.closest('[data-act]');
   if (b) { const key = b.parentElement.dataset.key, v = b.dataset.v;
    if (key === 'style') btSave(v === 'minimal' ? {style: 'minimal', glow: false, grain: false, confetti: false} : {style: 'neon', glow: true, grain: true, confetti: true});
    else btSave({[key]: v});
    if (key === 'noise') applyNoise(); sync(); }
   if (a) { const t = a.dataset.act;
    if (t === 'lbdel') { const note = el.querySelector('#lb-note');
     if (!window.LB || !LB.configured()) note.textContent = 'The online leaderboard is not switched on in this version yet, so there is nothing to delete.';
     else if (confirm('Delete your nickname and win records from the leaderboard server?')) { note.textContent = 'Deleting...'; LB.deleteMe().then(r => { btSave({leaderboard: false}); note.textContent = r && r.ok ? 'Your leaderboard data was deleted.' : 'Could not reach the server. Try again later.'; sync(); }); } }
    if (t === 'cloudcode') { const note = el.querySelector('#cloud-note'); if (window.LB && LB.cloud.on()) showCode(LB.cloud.code(), (getProfile() || {}).name); else note.textContent = 'Cloud save is off. Turn it on first.'; }
    if (t === 'cloudsync') { const note = el.querySelector('#cloud-note'); if (!window.LB || !LB.cloud.on()) note.textContent = 'Cloud save is off. Turn it on first.'; else { note.textContent = 'Saving...'; LB.cloud.sync(true).then(r => { note.textContent = r && r.ok ? 'Saved.' : r && r.error === 'too_fast' ? 'Saved a moment ago. Try again in a few seconds.' : 'Could not reach the server. It will retry by itself.'; }); } }
    if (t === 'export') openExport(); if (t === 'import') openRestore(); if (t === 'reset') openReset(); }
  });
  let volT = 0;
  el.addEventListener('input', e => {
   const i = e.target;
   if (i.dataset.key === 'vol') {
    // Persist the volume without re-applying the whole theme on every pixel of the drag; the sound follows shortly after.
    LS.setItem('bt_settings', JSON.stringify(Object.assign(btCfg(), {vol: Number(i.value)})));
    clearTimeout(volT); volT = setTimeout(applyNoise, 80);
   }
  });
  el.addEventListener('change', e => { const i = e.target; if (!i.classList.contains('sw')) return;
   if (i.dataset.key === 'cloud') { cloudToggle(i, t => { el.querySelector('#cloud-note').textContent = t; }); return; }
   if (i.dataset.key === 'leaderboard') { setLeaderboard(i.checked, t => { el.querySelector('#lb-note').textContent = t; }).then(() => sync()); return; }
   btSave({[i.dataset.key]: i.checked}); sync(); });
  sync();
 }

 // ---------- Cloud save screens ----------
 // ---------- QR codes: show and scan the short restore code ----------
 const qrPayload = (nick, code) => 'nyxapse:1:' + encodeURIComponent(nick || '') + ':' + code;
 const qrParse = t => { const m = /^nyxapse:1:([^:]+):(\d{10})$/.exec(String(t || '').trim()); if (!m) return null; try { return {nick: decodeURIComponent(m[1]), code: m[2]}; } catch (e) { return null; } };
 const loadQR = () => window.NXQR ? Promise.resolve() : new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'js/qr.js?v=' + BT.build; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
 function drawQR(box, nick, code) { loadQR().then(() => { box.innerHTML = NXQR.svg(qrPayload(nick, code), 200); box.style.display = ''; }).catch(() => {}); }
 async function scanQR(say, done) {
  try { await loadQR(); } catch (e) { say('Could not load the scanner. Type the nickname and code instead.'); return; }
  let det = null; try { if (window.BarcodeDetector) det = new BarcodeDetector({formats: ['qr_code']}); } catch (e) { det = null; }   // the phone's own reader if it has one, else ours
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', {willReadFrequently: true});
  const read = async (src, sw, sh, maxSide) => {
   if (det) { try { const r = await det.detect(src); if (r.length) return r[0].rawValue; } catch (e) { /* use ours */ } }
   const sc = Math.min(1, maxSide / Math.max(sw, sh)); cv.width = Math.max(1, Math.round(sw * sc)); cv.height = Math.max(1, Math.round(sh * sc));
   cx.drawImage(src, 0, 0, cv.width, cv.height); const im = cx.getImageData(0, 0, cv.width, cv.height);
   return NXQR.decode(im.data, im.width, im.height);
  };
  const m = modal(head('📷 Scan QR code') + '<video id="sc-v" playsinline muted style="width:100%;border-radius:12px;background:#000"></video><p class="hint" id="sc-n">Starting the camera...</p><div class="bt-btns"><button class="bt-btn" id="sc-img">🖼 Use a photo or screenshot</button></div><input type="file" accept="image/*" id="sc-f" hidden>');
  const v = m.el.querySelector('#sc-v'), note = t => { m.el.querySelector('#sc-n').textContent = t; };
  let stream = null, dead = false;
  const stop = () => { dead = true; if (stream) stream.getTracks().forEach(t => t.stop()); };
  m.el.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === m.el) stop(); });
  const got = txt => { const p = qrParse(txt); if (!p) { note('That is not a NyxApse QR code.'); return false; } stop(); m.close(); done(p); return true; };
  const loop = async () => { if (dead) return; try { if (v.videoWidth) { const r = await read(v, v.videoWidth, v.videoHeight, 960); if (r && got(r)) return; } } catch (e) { /* keep trying */ } setTimeout(loop, 200); };
  m.el.querySelector('#sc-img').onclick = () => m.el.querySelector('#sc-f').click();
  m.el.querySelector('#sc-f').onchange = async e => {
   const f = e.target.files && e.target.files[0]; if (!f) return; note('Reading the picture...');
   try { const bmp = await createImageBitmap(f); let r = null; for (const side of [1400, 900, 600]) { r = await read(bmp, bmp.width, bmp.height, side); if (r) break; } if (!r) note('No QR code found in that picture. Try a sharper, closer one.'); else got(r); }
   catch (err) { note('Could not read that picture.'); }
   e.target.value = '';
  };
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { v.style.display = 'none'; note('The camera cannot be used here (camera API missing; secure page: ' + (window.isSecureContext ? 'yes' : 'no') + '). You can still use a photo or screenshot of the QR code.'); return; }
  try { stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}}); if (dead) { stop(); return; } v.srcObject = stream; await v.play(); note('Point the camera at the QR code on your other device.'); loop(); }
  catch (e) {
   v.style.display = 'none';
   let st = ''; try { st = (await navigator.permissions.query({name: 'camera'})).state; } catch (e2) { /* not supported here */ }
   const inApp = location.protocol === 'file:' || /NyxApseApp/.test(navigator.userAgent), tail = ' You can also use a photo or screenshot of the QR code.';
   note(e && e.name === 'NotAllowedError'
    ? (inApp ? 'The app was not given the camera. Open Android Settings, then Apps, NyxApse, Permissions, and allow Camera. If Camera is not listed there, install the newest version of the app.'
       : st === 'denied' ? 'The camera is blocked for this site. Tap the lock icon in the address bar, open Permissions, allow Camera, then reload.'
       : 'The camera was not allowed. Allow it when your browser asks.') + tail
    : 'The camera is not available (' + ((e && e.name) || 'error') + ').' + tail);
  }
 }
 function openExport() {
  if (window.LB && LB.cloud.on() && getProfile()) { showCode(LB.cloud.code(), getProfile().name); return; }
  const m = modal(head('📤 Export') + '<p class="hint">The short code and QR code come from Cloud save. Turn it on in Settings → Online, then come back here: you get your nickname, a 10-digit code and a QR code to scan on the new device.</p><p class="hint">If you prefer not to use Cloud save, you can still copy the long offline save code.</p><div class="bt-btns"><button class="bt-btn" id="ex-long">📋 Copy long offline code</button><button class="bt-btn pri" data-close>Close</button></div>');
  m.el.querySelector('#ex-long').onclick = () => BT.exportSave();
 }
 const needTerms = () => { if (LS.getItem('bt_terms') === '1') return true; if (!confirm('This stores data on the server, so you must be 16 or older (or older if your country requires it) and agree to the Terms (terms.html) and the Privacy Policy (privacy.html).\n\nDo you agree?')) return false; LS.setItem('bt_terms', '1'); return true; };
 function showCode(code, nick) {
  const m = modal(head('🔑 Your restore code') + '<p class="hint"><b>Take a screenshot now</b> and keep it safe. If you clear your data or change phones, you restore your progress with your nickname and this code. Anyone with the code can restore your save, so do not share it.</p>' +
   '<div class="code-box"><div class="hint">Nickname</div><b>' + esc(nick || '') + '</b><div class="hint">Code</div><div class="code">' + esc(LB.cloud.pretty(code)) + '</div></div><div id="cc-qr" style="display:none;text-align:center;margin:8px 0"></div><p class="hint">On the new device: Settings → Data → Import → Scan QR code.</p>' +
   '<div class="bt-btns"><button class="bt-btn" id="cc-copy">📋 Copy code</button><button class="bt-btn pri" id="cc-ok">Done</button></div><p class="hint">You can see this code again in Settings → Online → Show my code, as long as this app keeps its data.</p>');
  m.el.querySelector('#cc-copy').onclick = () => { try { navigator.clipboard.writeText(code); } catch (e) { /* ignore */ } m.el.querySelector('#cc-copy').textContent = '✅ Copied'; };
  m.el.querySelector('#cc-ok').onclick = () => m.close();
  drawQR(m.el.querySelector('#cc-qr'), nick, code);
 }
 async function cloudToggle(box, say) {
  if (!window.LB || !LB.configured()) { box.checked = false; say('The online features are not switched on in this version yet.'); return; }
  if (box.checked) {
   if (!getProfile()) { box.checked = false; say('Pick a nickname first: open Profile.'); return; }
   if (!needTerms()) { box.checked = false; say('Not turned on. You can still play everything offline.'); return; }
   say('Turning on...'); const r = await LB.cloud.enable();
   if (r.ok) { say('Cloud save is on.'); showCode(r.code, r.nick); } else { box.checked = false; say(r.error === 'network' ? 'Could not reach the server. Try again later.' : 'Could not turn it on (' + (r.error || 'error') + ').'); }
  } else {
   if (!confirm('Turn off Cloud save and delete your copy from the server? You will not be able to restore with your code any more.')) { box.checked = true; return; }
   say('Turning off...'); const r = await LB.cloud.disable();
   if (r.ok) { say('Cloud save is off and your cloud copy was deleted.'); }
   else { box.checked = true; say('Could not reach the server to delete your cloud copy, so Cloud save is still on. Try again later.'); }   // keep the code until the server confirms, or it can never be restored or deleted
  }
 }
 function openRestore() {
  const m = modal(head('☁️ Restore my progress') + '<p class="hint">Scan the QR code, or enter the nickname and the 10-digit code from your screenshot. This replaces the progress on this device.</p>' +
   '<input id="rs-nick" class="bt-in" maxlength="16" placeholder="Nickname" autocomplete="off"><input id="rs-code" class="bt-in" inputmode="numeric" maxlength="11" placeholder="Code (10 digits)" autocomplete="off">' +
   '<p class="err" id="rs-err"></p><div class="bt-btns"><button class="bt-btn pri" id="rs-go">Restore</button><button class="bt-btn" id="rs-scan">📷 Scan QR code</button></div><div class="bt-btns"><button class="bt-btn" id="rs-long">📋 I have a long save code</button></div>');
  const err = t => { m.el.querySelector('#rs-err').textContent = t; };
  m.el.querySelector('#rs-long').onclick = () => { m.close(); BT.importSave(); };
  m.el.querySelector('#rs-scan').onclick = () => scanQR(err, p => { m.el.querySelector('#rs-nick').value = p.nick; m.el.querySelector('#rs-code').value = p.code; m.el.querySelector('#rs-go').click(); });
  m.el.querySelector('#rs-go').onclick = async () => {
   if (!window.LB || !LB.configured()) { err('The online features are not switched on in this version yet.'); return; }
   err('Restoring...'); const r = await LB.cloud.restore(m.el.querySelector('#rs-nick').value, m.el.querySelector('#rs-code').value);
   if (r.ok) { err('Restored!'); return; }
   err(r.error === 'locked' ? 'Too many wrong tries. Try again in about ' + Math.max(1, Math.ceil((r.retry_in || 3600) / 60)) + ' minutes.' : r.error === 'wrong' ? 'The nickname or the code is not right.' : r.error === 'network' ? 'Could not reach the server. Check your internet and try again.' : r.error === 'bad_save' ? 'That save could not be read.' : 'Could not restore (' + (r.error || 'error') + ').');
  };
 }

 // ---------- Profile ----------
 function refreshChip() { const p = getProfile(); if (!p) return; const a = $('#pf-avatar'), n = $('#pf-name'); if (a) a.innerHTML = AV(p.avatar, 26); if (n) n.textContent = p.name; }
 const validName = n => /^[A-Za-z0-9_.\- ]{3,16}$/.test(n);
 const nameError = n => !validName(n) ? 'Use 3-16 letters, numbers, spaces, _ . or -' : (window.NXName && !NXName.check(n).ok ? NXName.message(NXName.check(n)) : '');
 function avatarPicker(sel) { return '<div class="av-grid">' + AVATARS.concat(window.NXAv ? NXAv.ids : []).map(a => '<button type="button" class="av' + (a === sel ? ' on' : '') + '" data-av="' + a + '">' + AV(a, 30) + '</button>').join('') + '</div>'; }
 function wirePicker(el) { el.addEventListener('click', e => { const b = e.target.closest('.av'); if (b) { el.querySelectorAll('.av').forEach(x => x.classList.toggle('on', x === b)); } }); }
 const picked = el => (el.querySelector('.av.on') || {}).dataset.av || AVATARS[0];
 function openWelcome() {
  const m = modal('<div class="bt-head"><h2>👋 Welcome to NyxApse</h2></div><p class="hint">Pick a nickname and an avatar. Please don\'t use your real name. You can change both later in your profile.</p>' +
   '<input id="nick" class="bt-in" maxlength="16" placeholder="Nickname (3-16 characters)" autocomplete="off">' + avatarPicker(AVATARS[0]) +
   '<p class="err" id="nick-err"></p><div class="bt-btns"><button class="bt-btn pri" id="nick-go">Start playing</button><button class="bt-btn" id="nick-skip">Skip for now</button></div><div class="bt-btns"><button class="bt-btn" id="nick-restore">☁️ I have a restore code</button></div>', true);
  wirePicker(m.el);
  const fin = name => { setProfile({id: (crypto.randomUUID ? crypto.randomUUID() : 'p' + Date.now() + Math.random().toString(36).slice(2)), name, avatar: picked(m.el), created: Date.now()}); refreshChip(); m.close(); };
  m.el.querySelector('#nick-go').onclick = () => { const n = m.el.querySelector('#nick').value.trim().replace(/\s+/g, ' '); const er = nameError(n); if (er) { m.el.querySelector('#nick-err').textContent = er; return; } fin(n); };
  m.el.querySelector('#nick-restore').onclick = () => { m.close(); openRestore(); };
   m.el.querySelector('#nick-skip').onclick = () => fin('Player' + String(Math.floor(1000 + Math.random() * 9000)));
 }
 function openProfile() {
  let p = getProfile(); if (!p) { openWelcome(); return; }
  const bp = num('bt_coins'), r = BT.rank(bp), s = BT.streak(), ach = (() => { try { return JSON.parse(LS.getItem('bt_ach')).length; } catch (e) { return 0; } })();
  const lv = Object.entries(BT_GAMES).map(([k, n]) => '<span>' + n + ' <b>L' + (num('bt_unlocked_' + k) || 1) + '</b></span>').join('');
  const m = modal(head('👤 Profile') +
   '<div class="pf-top"><div class="pf-av">' + AV(p.avatar, 52) + '</div><div><b class="pf-nm">' + esc(p.name) + '</b><div class="hint">' + r.icon + ' ' + r.name + '</div></div></div>' +
   '<div class="stat-grid"><div>🧠<b>' + bp.toLocaleString() + '</b>Brain Power</div><div>🪙<b>' + num('bt_wallet').toLocaleString() + '</b>Coins</div><div>🔥<b>' + s + '</b>Streak (best ' + Math.max(num('bt_best_streak'), s) + ')</div><div>🏁<b>' + num('bt_wins') + '</b>Wins</div><div>⏱<b>' + Math.round(num('bt_time_s') / 60) + '</b>Minutes</div><div>🏅<b>' + ach + '/' + BT.achTotal + '</b>Badges</div></div>' +
   '<div id="pf-div"></div><div class="lv-grid">' + lv + '</div><h3>✏️ Edit</h3><input id="nick" class="bt-in" maxlength="16" value="' + esc(p.name) + '" autocomplete="off">' + avatarPicker(p.avatar) +
   '<p class="err" id="nick-err"></p><div class="bt-btns"><button class="bt-btn pri" id="pf-save">Save</button></div>' +
   '<div class="row"><span>Show me on leaderboards</span><input type="checkbox" class="sw" id="pf-lb"></div>');
  if (window.LB && LB.enabled()) LB.board('all').then(b => LB.me().then(me => { const box = m.el.querySelector('#pf-div'); if (box && me && me.joined) box.innerHTML = divLine(b && b.division != null ? b.division : me.dv, me.best_tier, me.best_cnt); })).catch(() => {});
  else { const c = (() => { try { return JSON.parse(LS.getItem('bt_lb_me')); } catch (e) { return null; } })(); const box = m.el.querySelector('#pf-div'); if (c && box && window.LB) box.innerHTML = divLine(c.dv, c.best_tier, c.best_cnt); }
  wirePicker(m.el); const lb = m.el.querySelector('#pf-lb'); lb.checked = !!btCfg().leaderboard; lb.onchange = async () => { const ok = await setLeaderboard(lb.checked, t => { m.el.querySelector('#nick-err').textContent = t; }); if (!ok) lb.checked = !lb.checked; };
  m.el.querySelector('#pf-save').onclick = () => { const n = m.el.querySelector('#nick').value.trim().replace(/\s+/g, ' '); const er = nameError(n); if (er) { m.el.querySelector('#nick-err').textContent = er; return; }
   p = Object.assign(p, {name: n, avatar: picked(m.el)}); setProfile(p); refreshChip(); if (btCfg().leaderboard && window.LB && LB.configured()) LB.join(p.name, p.avatar); m.close(); };
 }

 // ---------- Another player's public profile ----------
 function divLine(d, bestTier, bestCnt) {
  d = Number(d) || 0; bestTier = Number(bestTier) || 0; bestCnt = Number(bestCnt) || 0;
  const t = LB.TIERS[LB.tierOf(d)] || LB.TIERS[0], bt = LB.TIERS[bestTier] || LB.TIERS[0];
  return '<div class="div-line"><span style="color:' + t[2] + '">' + LB.shield(d, 26) + ' <b>' + LB.divName(d) + '</b></span><span class="hint">Best: ' + LB.badge(bestTier, bestCnt) + ' ' + bt[0] + (bestCnt >= 2 ? ' · ' + bestCnt + ' seasons' : '') + '</span></div>';
 }
 async function openPlayer(nick) {
  const m = modal(head('👤 Player') + '<div id="pl-body">Loading...</div>');
  const box = m.el.querySelector('#pl-body');
  try {
   const r = await LB.profileOf(nick);
   if (!r || !r.found) { box.innerHTML = '<p class="hint">This player is not available.</p>'; return; }
   const rk = BT.rank(r.total_bp || 0), ml = r.maxlvl || {};
   const lv = Object.entries(BT_GAMES).map(([k, n]) => '<span>' + n + ' <b>' + (ml[k] ? 'L' + ml[k] : '-') + '</b></span>').join('');
   box.innerHTML = '<div class="pf-top"><div class="pf-av">' + AV(r.avatar, 52) + '</div><div><b class="pf-nm">' + esc(r.nick) + '</b><div class="hint">' + rk.icon + ' ' + rk.name + '</div></div></div>' +
    divLine(r.dv, r.best_tier, r.best_cnt) +
    '<div class="stat-grid"><div>🧠<b>' + Number(r.total_bp || 0).toLocaleString() + '</b>Leaderboard BP</div><div>🏁<b>' + (r.total_wins || 0) + '</b>Wins</div></div>' +
    '<h3>Best level per game</h3><div class="lv-grid">' + lv + '</div>' +
    '<div class="bt-btns"><button class="bt-btn" id="pl-rep">🚩 Report</button></div><p class="hint" id="pl-msg"></p>';
   box.querySelector('#pl-rep').onclick = async () => {
    if (!confirm('Report ' + r.nick + ' for cheating or an inappropriate name?')) return;
    const x = await LB.report(r.nick).catch(() => null);
    box.querySelector('#pl-msg').textContent = x && x.ok ? 'Thanks. Reports are checked, and a player reported by several people is hidden until reviewed.' : x && x.error === 'too_new' ? 'Reporting is for players with at least 3 days and 20 wins.' : x && x.error === 'other_group' ? 'You can only report players in your own group.' : 'Could not send the report. Try again later.';
   };
  } catch (e) { box.innerHTML = '<p class="hint">Can\'t reach the leaderboard right now.</p>'; }
 }

 // ---------- Leaderboard screen ----------
 function openRanks() {
  if (!window.LB || !LB.configured()) {
   modal(head('🏆 Leaderboard') + '<p>The online leaderboard is not switched on in this version yet. Your progress and rank are still saved on this device.</p>');
   return;
  }
  const opts = [['all', 'Overall']].concat(Object.entries(BT_GAMES)).map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join('');
  const m = modal(head('🏆 Leaderboard') + '<select id="lb-game" class="bt-in">' + opts + '</select><div id="lb-meta" class="hint"></div><div id="lb-body" class="lb-body">Loading...</div><div id="lb-join"></div><div class="bt-btns"><button class="bt-btn" id="lb-ref">Refresh</button></div>');
  const el = m.el, body = el.querySelector('#lb-body'), meta = el.querySelector('#lb-meta'), joinBox = el.querySelector('#lb-join');
  const left = t => Math.floor(t / 86400) + 'd ' + Math.floor(t % 86400 / 3600) + 'h';
  const zoneMark = z => ({up: '▲', down: '▼', crown: '👑', steady: '•'}[z] || '');
  const load = async () => {
   body.textContent = 'Loading...';
   try {
    const game = el.querySelector('#lb-game').value, r = await LB.board(game);
    const rows = r.rows || [], hasDiv = r.division !== null && r.division !== undefined;
    showJoin(hasDiv);
    meta.innerHTML = hasDiv
     ? '<b style="color:' + LB.TIERS[LB.tierOf(r.division)][2] + '">' + LB.shield(r.division, 22) + ' ' + LB.divName(r.division) + '</b> · group of ' + r.group_size + '<br>Week ends in ' + left(r.resets_in || 0) + ' · season ends in ' + left(r.season_resets_in || 0)
     : 'This week · Brain Power earned · resets in ' + left(r.resets_in || 0);
    body.innerHTML = rows.length ? rows.map(x => { const z = ['up', 'down', 'crown', 'steady'].includes(x.zone) ? x.zone : ''; return '<div class="lb-row' + (x.me ? ' me' : '') + (z ? ' z-' + z : '') + '" data-nick="' + esc(x.nick) + '"><b>#' + (Number(x.rank) || 0) + '</b><span class="zone" title="' + z + '">' + zoneMark(z) + '</span><span class="lb-av">' + AV(x.avatar, 26) + '</span><span class="lb-nm">' + esc(x.nick) + '</span><b>' + Number(x.bp).toLocaleString() + '</b></div>'; }).join('') +
     (game === 'all' && hasDiv ? '<p class="hint">▲ Ascent Zone moves up · • Steady · ▼ Drop Zone moves down. You need at least 1 win this week to move up. Tap a name to see their profile.</p>' : '<p class="hint">Tap a name to see their profile.</p>') : '<p class="hint">' + (hasDiv ? 'No scores yet this week. Be the first!' : 'Join the leaderboard to get a division and a group.') + '</p>';
    LB.claim(); LB.me();
   } catch (e) { const c = e && e.message; meta.textContent = ''; body.innerHTML = '<p class="hint">Can\'t reach the leaderboard right now' + (c ? ' (' + esc(c) + ')' : '') + '. ' + lbHelp(c) + 'Your progress is safe, and your wins are sent when you are back online.</p>'; }
  };
  body.onclick = e => { const row = e.target.closest('.lb-row[data-nick]'); if (row) openPlayer(row.dataset.nick); };
  const showJoin = joined => {   // joined = what the server says; the local switch alone is not proof you are on the board
   joinBox.innerHTML = joined ? '' : '<p class="hint">You are not on the leaderboard yet. The leaderboard is for players 16 and older (or older if your country requires it). Joining shares your nickname, avatar and win records, and you agree to the <a href="terms.html">Terms</a> and <a href="privacy.html">Privacy Policy</a>.</p><button class="bt-btn pri" id="lb-on">Show me on the leaderboard</button><p class="err" id="lb-msg"></p>';
   const b = joinBox.querySelector('#lb-on');
   if (b) b.onclick = async () => { if (await setLeaderboard(true, t => { joinBox.querySelector('#lb-msg').textContent = t; })) { showJoin(true); setTimeout(load, 1500); } };
  };
  el.querySelector('#lb-game').onchange = load; el.querySelector('#lb-ref').onclick = load; load();   // the server decides "joined"; don't flash a state from the local flag
 }

 // ---------- Reset: start a brand-new game ----------
 // Erases this device. If the player ever used the leaderboard or Cloud save, the server copy is deleted too,
 // which frees their nickname so anyone else can take it.
 function openReset() {
  const online = !!(window.LB && LB.configured() && localStorage.getItem('bt_lb_session'));
  const m = modal(head('🗑 Start a new game?') +
   '<p class="hint"><b>This erases everything on this device:</b> coins, levels, skins, badges, streaks, your profile, settings and the saved offline copy of the app. It is also the fix if the game gets stuck.</p>' +
   (online ? '<p class="hint"><b>It also deletes your leaderboard records and cloud backup from the server.</b> Your rank, division and restore code are gone for good, and <b>your nickname becomes free, so someone else can take it.</b></p>' : '') +
   '<p class="hint">This cannot be undone. Are you sure?</p><p class="hint" id="rs-note"></p>' +
   '<div class="bt-btns"><button class="bt-btn" data-close>Cancel</button><button class="bt-btn pri" id="rs-go" style="background:#d32f2f;border-color:#d32f2f;color:#fff">Yes, erase everything</button></div>');
  const note = m.el.querySelector('#rs-note'), go = m.el.querySelector('#rs-go');
  const erase = () => BT.resetSave(true);
  go.onclick = async () => {
   if (!online) return erase();
   go.disabled = true; note.textContent = 'Deleting your online data...';
   const r = await LB.deleteMe();
   if (r && r.ok) return erase();
   note.innerHTML = 'Could not reach the server, so your online data and nickname would stay in place.';
   go.disabled = false; go.textContent = 'Try again';
   if (!m.el.querySelector('#rs-local')) { const b = document.createElement('button'); b.className = 'bt-btn'; b.id = 'rs-local'; b.textContent = 'Erase this device only'; b.onclick = erase; go.parentNode.appendChild(b); }
  };
 }

 // ---------- Daily challenge popup ----------
 function openDaily() {
  const st = BT.dailyState(), next = st.list.find(k => !st.done.includes(k)), sk = BT.streak();
  const theme = (BT.daily().theme || 'Mixed Training');
  const rows = st.list.map(k => { const d = st.done.includes(k); return '<a class="dc-row' + (d ? ' done' : '') + '" href="' + BT.FILES[k] + '"><span>' + (d ? '✅' : '▶') + '</span><b>' + esc(BT_GAMES[k]) + '</b><small>' + (d ? 'Done' : 'Win one level') + '</small></a>'; }).join('');
  modal(head('🎯 Daily challenge') + '<p class="hint">' + (st.complete ? '✅ All done for today! Come back tomorrow for a new challenge.' : 'Today\'s focus: <b>' + theme + '</b>. Win one level in each game below. Everyone gets the same set. Finish all for <b>+80 🪙</b>.') + '</p><div class="dc-list">' + rows + '</div>' +
   (!st.complete && next ? '<div class="bt-btns"><a class="bt-btn pri" href="' + BT.FILES[next] + '">▶ Start ' + esc(BT_GAMES[next]) + '</a></div>' : '') +
   '<p class="hint">🔥 Streak: <b>' + sk + '</b> day' + (sk === 1 ? '' : 's') + '. Days you finish the challenge get a ⭐ on the streak calendar.</p>');
 }
 // ---------- Achievements popup ----------
 function openAch() {
  const list = BT.ach(), n = list.filter(a => a.got).length;
  modal(head('🏅 Achievements') + '<p class="hint">' + n + ' of ' + list.length + ' earned. Each badge pays 25 🪙.</p><div class="ach-grid">' +
   list.map(a => '<div class="ach' + (a.got ? ' got' : '') + '"><div class="ach-i">' + a.icon + '</div>' + esc(a.name) + '</div>').join('') + '</div>');
 }

 // ---------- Friends & Friend Challenges ----------
 const GAME_KEYS = Object.keys(BT_GAMES);
 let socialLoad = null;
 function loadSocial() {   // loaded on demand so pages that never open Friends stay light
  if (window.NXSocial) return Promise.resolve(window.NXSocial);
  if (socialLoad) return socialLoad;
  socialLoad = new Promise((ok, no) => {
   const s = document.createElement('script'); s.src = 'js/social.js?v=' + BT.build;
   s.onload = () => { socialLoad = null; window.NXSocial ? ok(window.NXSocial) : no(new Error('missing')); };
   s.onerror = () => { socialLoad = null; no(new Error('load')); };
   document.head.appendChild(s);
  });
  return socialLoad;
 }
 const shieldFor = d => window.LB ? LB.shield(Number(d) || 0, 22) : '';
 const divFor = d => window.LB ? LB.divName(Number(d) || 0) : '';
 const dotFor = on => '<span class="soc-dot' + (on ? ' on' : '') + '" title="' + (on ? 'Online' : 'Offline') + '"></span>';
 const modeLabel = rm => rm.mode === 'team' ? (Number(rm.team_size) || 1) + 'v' + (Number(rm.team_size) || 1) : 'Free-for-all · ' + (rm.capacity || '?') + ' players';
 const roomNow = () => { const S = window.NXSocial; const r = S && S.room ? S.room() : null; return r && r.room ? r : null; };
 const fmtSecs = s => s == null ? '' : Number(s).toFixed(1) + 's';
 const mmss = s => { s = Math.max(0, Math.round(Number(s) || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
 const maxLevel = g => Math.max(1, num('bt_unlocked_' + g) || 1);
 const SOCERR = {
  network: 'Network problem. Try again.', not_joined: 'Turn on the leaderboard first.', not_signed_in: 'Turn on the leaderboard first.',
  full: 'That room is full.', division: 'Division mismatch: a room stays within one ladder step.', already_started: 'That match already started.',
  closed: 'That room is closed.', not_found: 'No player found with that code or nickname.', self: 'That is you!', no_request: 'That request is gone.',
  too_many: 'Too many requests right now. Try again in a bit.', need_players: 'Not enough players yet.', not_ready: 'Everyone must be ready first.',
  not_host: 'Only the host can start.', no_room: 'That room no longer exists.', in_live_room: 'Finish your live match first.',
  already_in_room: 'You are already in a room.', bad_time: 'That time was not accepted.', too_late: 'The match clock ran out.',
  bad_message: 'That message is not allowed.', too_fast: 'Slow down a little.', not_live: 'The match is not running.',
  not_in_room: 'You are not in that room.', not_lobby: 'That room is no longer a lobby.', bad_game: 'Pick a game.', bad_level: 'Pick a level from 1 to your unlocked level.',
  bad_mode: 'Pick a valid mode.', already: 'Already done.', not_friend: 'You can only invite friends.', bad: 'Type a friend code or nickname.'
 };
 const socErr = e => SOCERR[e] || ('Something went wrong' + (e ? ' (' + e + ')' : '') + '.');
 const PRESETS = [['hi', 'Hi'], ['gl', 'GL'], ['gg', 'GG'], ['wp', 'WP'], ['ready', 'Ready'], ['wait', 'Wait'], ['nice', 'Nice'], ['almost', 'Almost'], ['lol', 'LOL'], ['oops', 'Oops'], ['brb', 'BRB'], ['ty', 'TY']];
 const EMOJIS = ['👍', '🔥', '😂', '😮', '😭', '💪', '👏', '🎉', '🤝', '😎'];
 const segHtml = (key, items, val) => '<div class="seg" data-key="' + key + '">' + items.map(x => '<button data-v="' + x[0] + '"' + (String(x[0]) === String(val) ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') + '</div>';
 const draft = {game: 'math', level: 1, mode: 'ffa', team: 1, cap: 5, pub: true};
 let identText = '', socTab = 'friends', socPanel = null;

 function socRow(x, actions) {
  return '<div class="soc-row"><span class="soc-av">' + (x.online === undefined ? '' : dotFor(x.online)) + AV(x.avatar, 24) + '</span><div class="soc-id"><b>' + esc(x.nick) + '</b><small>' + shieldFor(x.dv) + ' ' + esc(divFor(x.dv)) + '</small></div><span class="soc-act">' + (actions || '') + '</span></div>';
 }
 function socFriends(st) {
  if (!window.LB || !LB.configured()) return '<p class="hint">Online play is not switched on in this version.</p>';
  const p = getProfile();
  if (!p) return '<p class="hint">Pick a nickname first: open <b>Profile</b>, then come back.</p>';
  const S = window.NXSocial;
  if (!S || !S.enabled()) return '<p class="hint">Friends use the online leaderboard. Turn it on to create your player and get a friend code everyone can type.</p><div class="bt-btns"><button class="bt-btn pri" data-soc="enable">Turn on the leaderboard</button></div><p class="err soc-msg"></p>';
  if (!st) return '<p class="hint">Connecting...</p>';
  if (st.error === 'not_joined' || st.error === 'not_signed_in') return '<p class="hint">Friends use the online leaderboard. Turn it on to create your player and get a friend code everyone can type.</p><div class="bt-btns"><button class="bt-btn pri" data-soc="enable">Turn on the leaderboard</button></div><p class="err soc-msg"></p>';
  if (!st.ok) return '<p class="hint">Can\'t reach the server right now. Friends will work again when you are back online.</p>';
  const me = st.me || {}, inRoom = roomNow();
  let h = '<div class="soc-code"><div><div class="hint">Your friend code</div><b>' + esc(me.code || '') + '</b><small>' + esc(me.nick || p.name) + ' · ' + esc(divFor(me.dv)) + '</small></div><button class="bt-btn" data-soc="copy">📋 Copy</button></div>';
  h += '<div class="soc-add"><input class="bt-in" id="soc-ident" maxlength="20" autocomplete="off" spellcheck="false" placeholder="Friend code or nickname" aria-label="Friend code or nickname"><button class="bt-btn pri" data-soc="add">Add</button></div><p class="err soc-msg"></p>';
  const inc = st.incoming || [];
  if (inc.length) h += '<h3>Requests</h3>' + inc.map(x => socRow(x, '<button class="soc-mini ok" data-soc="accept" data-nick="' + esc(x.nick) + '">Accept</button><button class="soc-mini" data-soc="decline" data-nick="' + esc(x.nick) + '">Decline</button>')).join('');
  const fr = st.friends || [];
  h += '<h3>Friends <small>' + fr.filter(f => f.online).length + ' online</small></h3>';
  h += fr.length ? fr.map(f => socRow(f, (inRoom ? '<button class="soc-mini ok" data-soc="invite" data-nick="' + esc(f.nick) + '"' + (f.online ? '' : ' disabled title="Offline"') + '>Invite</button>' : '') + '<button class="soc-mini" data-soc="unfriend" data-nick="' + esc(f.nick) + '" aria-label="Remove ' + esc(f.nick) + '">✕</button>')).join('') : '<p class="hint">No friends yet. Share your code, or add someone by their nickname.</p>';
  const out = st.outgoing || [];
  if (out.length) h += '<h3>Waiting</h3>' + out.map(x => socRow(x, '<span class="soc-wait">Pending</span>')).join('');
  const inv = st.invites || [];
  if (inv.length) h += '<h3>Invites</h3>' + inv.map(x => '<div class="soc-row"><span class="soc-av">' + AV(x.avatar, 24) + '</span><div class="soc-id"><b>' + esc(x.by) + '</b><small>' + esc(BT_GAMES[x.game] || x.game) + ' · level ' + x.level + ' · ' + esc(modeLabel(x)) + ' · ' + x.players + '/' + (x.capacity || '?') + '</small></div><button class="soc-mini ok" data-soc="joinroom" data-room="' + esc(x.room) + '">Join</button></div>').join('');
  h += '<p class="hint">Only preset messages and emoji are used in rooms. Rooms keep the highest and lowest division within one ladder step, for friends and public rooms alike.</p>';
  return h;
 }
 function chatHtml(log) {
  if (!log || !log.length) return '<p class="hint">Say hello 👋</p>';
  return log.map(c => c.kind === 'system'
   ? '<div class="soc-sys">' + esc((c.body === 'joined' ? c.nick + ' joined' : c.body === 'left' ? c.nick + ' left' : c.body === 'start' ? 'Match started' : c.nick + ' ' + c.body)) + '</div>'
   : '<div class="soc-bub' + (c.kind === 'emoji' ? ' emo' : '') + '"><b>' + esc(c.nick) + '</b> ' + esc(c.body) + '</div>').join('');
 }
 function socP(p, rm) {
  const time = p.secs != null ? '<b class="soc-time">' + fmtSecs(p.secs) + '</b>' : (rm.status === 'live' ? '<span class="soc-wait">…</span>' : p.ready ? '<span class="soc-ready">✓ ready</span>' : '<span class="soc-wait">waiting</span>');
  return '<div class="soc-p' + (p.me ? ' me' : '') + '">' + dotFor(p.online) + '<span class="soc-av">' + AV(p.avatar, 24) + '</span><div class="soc-id"><b>' + esc(p.nick) + '</b><small>' + (rm.mode === 'team' ? 'Team ' + (Number(p.team) === 0 ? 'A' : 'B') + ' · ' : '') + esc(divFor(p.dv)) + '</small></div>' + (p.host ? '<span class="soc-tag">host</span>' : '') + '<span class="soc-end">' + time + '</span></div>';
 }
 function socPlay(st) {
  if (!window.LB || !LB.configured()) return '<p class="hint">Online play is not switched on in this version.</p>';
  if (!getProfile()) return '<p class="hint">Pick a nickname first: open <b>Profile</b>.</p>';
  const S = window.NXSocial, r = roomNow();
  if (r) return socRoom(r);
  if (!S || !S.enabled()) return '<p class="hint">Friend Challenges use the online leaderboard. Everyone in a room must be 16+ (or older where the law says so) and have accepted the Terms and Privacy Policy.</p><div class="bt-btns"><button class="bt-btn pri" data-soc="enable">Turn on the leaderboard</button></div><p class="err soc-msg"></p>';
  if (st && st.error === 'not_joined') return '<p class="hint">Turn on the leaderboard to create your player, then you can host and join rooms.</p><div class="bt-btns"><button class="bt-btn pri" data-soc="enable">Turn on the leaderboard</button></div><p class="err soc-msg"></p>';
  const lv = Math.max(1, Math.min(Number(draft.level) || 1, maxLevel(draft.game)));
  let h = '<h3>Create a room</h3><div class="soc-form">';
  h += '<label class="soc-lbl">Game<select class="bt-in" id="soc-game">' + GAME_KEYS.map(k => '<option value="' + k + '"' + (k === draft.game ? ' selected' : '') + '>' + esc(BT_GAMES[k]) + '</option>').join('') + '</select></label>';
  h += '<label class="soc-lbl">Level <small>(your unlocked max: L' + maxLevel(draft.game) + ')</small><input class="bt-in" id="soc-level" type="number" inputmode="numeric" min="1" max="' + maxLevel(draft.game) + '" value="' + lv + '"></label>';
  h += '<div class="row"><span>Mode</span>' + segHtml('soc-mode', [['ffa', 'Free-for-all'], ['team', 'Teams']], draft.mode) + '</div>';
  h += draft.mode === 'team'
   ? '<div class="row"><span>Team size</span>' + segHtml('soc-team', [['1', '1v1'], ['2', '2v2'], ['3', '3v3']], draft.team) + '</div>'
   : '<div class="row"><span>Players</span>' + segHtml('soc-cap', [['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6'], ['7', '7'], ['8', '8'], ['9', '9'], ['10', '10']], draft.cap) + '</div>';
  h += '<div class="row"><span>Public room</span><input type="checkbox" class="sw" id="soc-public"' + (draft.pub ? ' checked' : '') + '></div></div>';
  h += '<div class="bt-btns"><button class="bt-btn pri" data-soc="create">Create room</button><button class="bt-btn pri" data-soc="quick">⚡ Quick match</button></div><p class="err soc-msg"></p>';
  h += '<p class="hint">Single level · fastest clean clear wins. A free-for-all needs 2+ players; teams start when every slot is full. The match window is 5 minutes.</p>';
  h += '<h3>Open rooms <small>within one ladder step</small></h3><div id="soc-rooms"><p class="hint">Loading...</p></div><div class="bt-btns"><button class="bt-btn" data-soc="refresh">Refresh</button></div>';
  return h;
 }
 function waitSince(id) {
  const k = 'bt_wait_' + id;
  try { let t = Number(sessionStorage.getItem(k)); if (!t) { t = Date.now(); sessionStorage.setItem(k, t); } return t; } catch (e) { return Date.now(); }
 }
 function waitText(t) { const s = Math.max(0, Math.floor((Date.now() - t) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
 setInterval(() => { const w = document.getElementById('soc-wait'); if (w) w.textContent = waitText(Number(w.dataset.since)); }, 1000);
 function socRoom(r) {
  const rm = r.room, ps = r.players || [];
  const mine = ps.find(p => p.me) || {};
  const isHost = !!rm.me_host, n = ps.length, ready = ps.filter(p => p.ready).length;
  const enough = rm.mode === 'team' ? n >= rm.capacity : n >= 2;
  const status = rm.status === 'lobby' ? 'Lobby' : rm.status === 'live' ? 'Live · fastest clear wins' : rm.status === 'done' ? 'Finished' : 'Closed';
  const inMatch = !!(window.BT && BT.chl && BT.chl.room === rm.id);
  let h = '<div class="soc-roomhead"><div><b>' + esc(BT_GAMES[rm.game] || rm.game) + ' · level ' + rm.level + '</b><small>' + esc(modeLabel(rm)) + ' · ' + status + (rm.is_public ? ' · public' : ' · private') + '</small></div>' + (rm.status === 'live' ? '<b class="soc-clock" id="soc-clock" data-ends="' + (Number(rm.ends_in) || 0) + '">' + mmss(rm.ends_in) + '</b>' : '') + '</div>';
  if (rm.status === 'lobby') h += '<p class="hint">' + n + '/' + rm.capacity + ' players · ' + ready + ' ready. ' + (rm.mode === 'team' ? 'Teams start when every slot is full.' : 'A free-for-all starts with at least 2 players.') + '</p>';
  const list = ps.slice().sort((a, b) => rm.mode === 'team' ? ((Number(a.team) || 0) - (Number(b.team) || 0) || ((a.secs == null ? 1e9 : a.secs) - (b.secs == null ? 1e9 : b.secs))) : 0);
  h += '<div class="soc-ps">' + list.map(p => socP(p, rm)).join('') + '</div>';
  if (rm.status === 'lobby' && n < rm.capacity) {
   const on = (((window.NXSocial && NXSocial.state()) || {}).friends || []).filter(f => f.online && !ps.some(p => p.nick === f.nick));
   h += '<p class="hint">⏱ Waiting <b id="soc-wait" data-since="' + waitSince(rm.id) + '">' + waitText(waitSince(rm.id)) + '</b></p><h3>Invite a friend</h3>' +
    (on.length ? '<div class="bt-btns">' + on.map(f => '<button class="bt-btn" data-soc="invite" data-nick="' + esc(f.nick) + '">➕ ' + esc(f.nick) + '</button>').join('') + '</div>' : '<p class="hint">No friends are online right now.</p>');
  }
  if (rm.status === 'lobby') {
   const canStart = isHost && enough && ready >= n;
   h += '<div class="bt-btns"><button class="bt-btn' + (mine.ready ? '' : ' pri') + '" data-soc="ready">' + (mine.ready ? '✋ Not ready' : '✅ I\'m ready') + '</button>' + (isHost ? '<button class="bt-btn pri" data-soc="start"' + (canStart ? '' : ' disabled') + '>▶ Start match</button>' : '') + '<button class="bt-btn" data-soc="leave">Leave room</button></div>';
   if (isHost && !canStart) h += '<p class="hint">' + (!enough ? (rm.mode === 'team' ? 'Waiting for every slot to fill.' : 'Waiting for at least 2 players.') : 'Waiting for everyone to be ready.') + '</p>';
  } else if (rm.status === 'live') {
   h += '<div class="bt-btns">' + (inMatch ? '<span class="hint">You are in this match: finish the level to send your time.</span>' : '<button class="bt-btn pri" data-soc="playnow">▶ Play now</button>') + '<button class="bt-btn" data-soc="leave">' + (inMatch ? 'Forfeit & leave' : 'Leave') + '</button></div>';
   h += '<p class="hint">Your best time is kept if you replay. Leaving a live match counts as a forfeit.</p>';
  } else if (rm.status === 'done') {
   h += '<div class="bt-btns"><button class="bt-btn pri" data-soc="results">🏁 See results</button><button class="bt-btn" data-soc="leave">Close room</button></div>';
  }
  if (rm.status === 'lobby' || rm.status === 'live') {
   h += '<h3>Chat <small>presets &amp; emoji only</small></h3><div class="soc-chat" id="soc-chat">' + chatHtml(r.chat) + '</div>';
   h += '<div class="soc-presets">' + PRESETS.map(p => '<button class="soc-pre" data-soc="chat" data-kind="preset" data-body="' + p[0] + '">' + p[1] + '</button>').join('') + '</div>';
   h += '<div class="soc-emojis">' + EMOJIS.map(e => '<button class="soc-emo" data-soc="chat" data-kind="emoji" data-body="' + e + '" aria-label="Send ' + e + '">' + e + '</button>').join('') + '</div>';
  }
  h += '<p class="err soc-msg"></p>';
  return h;
 }
 async function loadRooms(P) {
  const box = P.querySelector('#soc-rooms'); if (!box) return;
  const S = window.NXSocial; if (!S) return;
  if (!S.enabled()) { box.innerHTML = '<p class="hint">Turn on the leaderboard to see open rooms.</p>'; return; }
  try {
   const r = await S.listRooms();
   const rows = r && r.ok ? (r.rooms || []) : [];
   if (!rows.length) { box.innerHTML = '<p class="hint">' + (r && !r.ok ? esc(socErr(r.error)) : 'No open rooms in your division right now. Create one and invite a friend.') + '</p>'; return; }
   box.innerHTML = rows.map(x => '<div class="soc-roomrow"><span class="soc-av">' + AV(x.host_avatar, 24) + '</span><div class="soc-id"><b>' + esc(BT_GAMES[x.game] || x.game) + ' · level ' + x.level + '</b><small>' + esc(modeLabel(x)) + ' · ' + x.players + '/' + x.capacity + ' · ' + esc(x.host) + ' · ' + (x.mins_ago > 0 ? x.mins_ago + 'm ago' : 'just now') + '</small></div>' + (window.BT && BT.chl ? '<span class="soc-wait">In match</span>' : '<button class="soc-mini ok" data-soc="joinroom" data-room="' + esc(x.room) + '">Join</button>') + '</div>').join('');
  } catch (e) { box.innerHTML = '<p class="hint">Can\'t reach the server right now.</p>'; }
 }
 function openFriends(tab) {
  loadSocial().then(S => {
   if (socPanel) { try { socPanel.close(); } catch (e) { /* ignore */ } }
   socTab = tab === 'play' ? 'play' : 'friends';
   let fpF = '', fpP = '', msgText = '', off = null, m = null;
   m = modal(head('👥 Friends &amp; Challenges') +
    '<div class="tabs soc-tabs"><button data-stab="friends" class="on">👥 Friends</button><button data-stab="play">⚔️ Play</button></div>' +
    '<div id="soc-friends"></div><div id="soc-play" hidden></div>', false, 'bt-side',
    () => { if (off) off(); if (socPanel === m) socPanel = null; });
   const el = m.el, F = el.querySelector('#soc-friends'), P = el.querySelector('#soc-play');
   socPanel = m;
   const setMsg = (t, bad) => { msgText = t || ''; el.querySelectorAll('.soc-msg').forEach(x => { x.textContent = msgText; x.classList.toggle('bad', !!bad); }); };
   const paintF = force => {
    const st = S.state();
    const key = st ? JSON.stringify([st.ok, st.error, st.me, st.friends, st.incoming, st.outgoing, st.invites, !!roomNow()]) : 'none';
    if (!force && key === fpF) return; fpF = key;
    F.innerHTML = socFriends(st);
    const ip = F.querySelector('#soc-ident'); if (ip) ip.value = identText;
    setMsg(msgText);
   };
   const paintP = force => {
    const r = roomNow();
    const key = r
     ? JSON.stringify([((S.state() || {}).friends || []).map(f => f.nick + f.online), r.room.id, r.room.status, r.room.me_host, r.room.capacity, r.room.mode, r.room.team_size, r.room.game, r.room.level, r.room.is_public, (r.players || []).map(p => [p.nick, p.ready, p.secs, p.team, p.me]), (r.chat || []).map(c => c.id), r.winner, msgText])
     : 'none:' + msgText + ':' + !!S.enabled();
    if (!force && key === fpP) return; fpP = key;
    P.innerHTML = socPlay(S.state());
    setMsg(msgText);
    if (!r) loadRooms(P);
    const ch = P.querySelector('#soc-chat'); if (ch) ch.scrollTop = ch.scrollHeight;
   };
   const paint = f => { paintF(f); paintP(f); };
   const showTab = t => {
    socTab = t === 'play' ? 'play' : 'friends';
    F.hidden = socTab !== 'friends'; P.hidden = socTab !== 'play';
    el.querySelectorAll('[data-stab]').forEach(x => x.classList.toggle('on', x.dataset.stab === socTab));
    paint(true);
   };
   if (socTab === 'play') showTab('play'); else { F.hidden = false; P.hidden = true; paint(true); }
   off = S.on(() => { if (!document.body.contains(el)) return; paint(false); });

   const preview = () => {
    const r = roomNow(); if (!r) return;
    if (r.room.game === (window.BT && BT.KEY)) location.reload();
    else if (window.NX && NX.navigate) NX.navigate(BT.FILES[r.room.game] || 'index.html');
    else location.href = BT.FILES[r.room.game] || 'index.html';
   };
   const act = async b => {
    const what = b.dataset.soc;
    if (what === 'copy') {
     const code = ((S.state() || {}).me || {}).code || '';
     const fallback = () => { const ta = document.createElement('textarea'); ta.value = code; ta.style.cssText = 'position:fixed;top:-100px'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ } ta.remove(); return ok; };
     let ok = false;
     try { await navigator.clipboard.writeText(code); ok = true; } catch (e) { ok = fallback(); }
     setMsg(ok ? 'Code copied: ' + code : 'Your code is ' + code, !ok);
     return;
    }
    if (what === 'enable') {
     b.disabled = true; const ok = await setLeaderboard(true, t => setMsg(t)); b.disabled = false;
     if (ok) { S.refresh(); setMsg('You are on the leaderboard. Add a friend below.'); }
     paint(true); return;
    }
    if (what === 'add') {
     const inp = el.querySelector('#soc-ident'), v = ((inp && inp.value) || identText || '').trim();
     if (!v) { setMsg('Type a friend code or nickname first.', true); return; }
     b.disabled = true; const r = await S.addFriend(v); b.disabled = false;
     if (r && r.ok) { identText = ''; const ip = el.querySelector('#soc-ident'); if (ip) ip.value = ''; setMsg(r.friends ? 'You and ' + r.nick + ' are friends now.' : r.already ? 'You are already friends with ' + r.nick + '.' : 'Request sent to ' + r.nick + '.'); S.refresh(); paint(true); }
     else setMsg(socErr(r && r.error), true);
     return;
    }
    if (what === 'accept' || what === 'decline') {
     b.disabled = true; const r = await S.respond(b.dataset.nick, what === 'accept'); b.disabled = false;
     if (!(r && r.ok)) setMsg(socErr(r && r.error), true); else setMsg(what === 'accept' ? 'You and ' + b.dataset.nick + ' are friends now.' : 'Request declined.');
     S.refresh(); paint(true); return;
    }
    if (what === 'unfriend') {
     if (!confirm('Remove ' + b.dataset.nick + ' from your friends?')) return;
     const r = await S.removeFriend(b.dataset.nick);
     if (!(r && r.ok)) setMsg(socErr(r && r.error), true); else setMsg(b.dataset.nick + ' was removed.');
     S.refresh(); paint(true); return;
    }
    if (what === 'invite') {
     const r = roomNow(); if (!r) return;
     b.disabled = true; const out = await S.invite(r.room.id, b.dataset.nick); b.disabled = false;
     setMsg(out && out.ok ? (out.already ? b.dataset.nick + ' is already in the room.' : 'Invite sent to ' + b.dataset.nick + '.') : socErr(out && out.error), !(out && out.ok));
     return;
    }
    if (what === 'joinroom') {
     b.disabled = true; const r = await S.joinRoom(b.dataset.room); b.disabled = false;
     if (r && r.ok) { setMsg('You joined the room.'); showTab('play'); S.refresh(); paint(true); }
     else setMsg(socErr(r && r.error), true);
     return;
    }
    if (what === 'quick') {
     b.disabled = true; setMsg('Looking for a match...');
     const l = await S.listRooms();
     if (!(l && l.ok)) { setMsg(socErr(l && l.error), true); b.disabled = false; return; }
     const rooms = (l.rooms || []).slice().sort((x, y) => (y.game === draft.game) - (x.game === draft.game) || y.players - x.players);
     let ok = null, joined = false;
     for (const x of rooms) { const r = await S.joinRoom(x.room); if (r && r.ok) { ok = r; joined = true; break; } }
     if (!ok) ok = await S.createRoom(draft.game, Math.max(1, Math.min(maxLevel(draft.game), Number(draft.level) || 1)), 'ffa', null, true, 5);
     b.disabled = false;
     if (!(ok && ok.ok)) { setMsg(socErr(ok && ok.error), true); return; }
     if (ok.room) await S.setReady(ok.room, true);
     setMsg(joined ? 'Match found. Waiting for the host to start.' : 'No open room yet, so you made one. Waiting for players.');
     await S.refresh(); paint(true); return;
    }
    if (what === 'create') {
     const g = draft.game, lv = Math.max(1, Math.min(maxLevel(g), Number(draft.level) || 1));
     b.disabled = true;
     const r = await S.createRoom(g, lv, draft.mode, draft.mode === 'team' ? draft.team : null, draft.pub, draft.mode === 'ffa' ? draft.cap : 5);
     b.disabled = false;
     if (r && r.ok) { setMsg('Room created. Invite a friend, or share the open room.'); S.refresh(); paint(true); }
     else setMsg(socErr(r && r.error), true);
     return;
    }
    if (what === 'refresh') { setMsg('Refreshing...'); S.refresh(); loadRooms(P); setTimeout(() => paint(true), 600); return; }
    if (what === 'ready') {
     const r = roomNow(); if (!r) return;
     const me = (r.players || []).find(p => p.me);
     b.disabled = true; const out = await S.setReady(r.room.id, !(me && me.ready)); b.disabled = false;
     if (!(out && out.ok)) setMsg(socErr(out && out.error), true);
     S.refresh(); paint(true); return;
    }
    if (what === 'start') {
     const r = roomNow(); if (!r) return;
     b.disabled = true; const out = await S.startRoom(r.room.id); b.disabled = false;
     if (!(out && out.ok)) { setMsg(socErr(out && out.error), true); if (out && out.have != null) setMsg('Only ' + out.have + '/' + (out.need || r.room.capacity) + ' players are here.', true); }
     S.refresh(); paint(true); return;
    }
    if (what === 'chat') {
     const r = roomNow(); if (!r) return;
     const out = await S.sendChat(r.room.id, b.dataset.kind, b.dataset.body);
     if (!(out && out.ok) && out && out.error !== 'too_fast') setMsg(socErr(out.error), true);
     S.refresh(); paint(true); return;
    }
    if (what === 'leave') {
     const r = roomNow();
     const wasMatch = !!(window.BT && BT.chl);
     if (r && r.room.status === 'live' && !confirm('Leave the live match? That counts as a forfeit.')) return;
     b.disabled = true; await S.leaveRoom(); b.disabled = false;
     setMsg(''); paint(true);
     if (wasMatch) setTimeout(() => location.reload(), 250);
     return;
    }
    if (what === 'playnow') { preview(); return; }
    if (what === 'results') { const r = roomNow(); if (r) openResults(r); return; }
   };
   el.addEventListener('click', e => {
    const tb = e.target.closest('[data-stab]'); if (tb) { showTab(tb.dataset.stab); return; }
    const seg = e.target.closest('.seg[data-key] button');
    if (seg) {
     const key = seg.parentElement.dataset.key, v = seg.dataset.v;
     if (key === 'soc-mode') { draft.mode = v === 'team' ? 'team' : 'ffa'; draft.level = Math.min(draft.level, maxLevel(draft.game)); }
     else if (key === 'soc-team') draft.team = Number(v) || 1;
     else if (key === 'soc-cap') draft.cap = Number(v) || 5;
     paint(true); return;
    }
    const b = e.target.closest('[data-soc]');
    if (b && !b.disabled) act(b).catch(() => setMsg(socErr('network'), true));
   });
   el.addEventListener('change', e => {
    if (e.target.id === 'soc-game') { draft.game = e.target.value; draft.level = 1; paint(true); }
    else if (e.target.id === 'soc-level') { const n = Math.max(1, Math.min(maxLevel(draft.game), Number(e.target.value) || 1)); draft.level = n; e.target.value = n; }
    else if (e.target.id === 'soc-public') draft.pub = !!e.target.checked;
   });
   el.addEventListener('input', e => { if (e.target.id === 'soc-ident') identText = e.target.value; });
  }).catch(() => {
   modal(head('👥 Friends') + '<p class="hint">The online files could not be loaded. Check your connection and try again.</p>');
  });
 }

 // live match, invite banners and results: these work on every page
 let liveBanner = null, liveTick = null, inviteBanner = null, resOpenFor = null;
 const seenInvites = new Set();
 function updateFriendsBadge(st) {
  const b = document.getElementById('friends-btn'); if (!b || !st) return;
  const n = Array.isArray(st.invites) ? st.invites.length : 0;
  let dot = b.querySelector('.soc-badge');
  if (n > 0) { if (!dot) { dot = document.createElement('span'); dot.className = 'soc-badge'; b.appendChild(dot); } dot.textContent = n > 9 ? '9+' : String(n); }
  else if (dot) dot.remove();
 }
 function hideLive() { if (liveBanner) { liveBanner.remove(); liveBanner = null; } if (liveTick) { clearInterval(liveTick); liveTick = null; } }
 function showLive(rm, endsIn) {
  hideLive();
  const d = document.createElement('div'); d.className = 'bt-live'; d.dataset.room = rm.id; d.setAttribute('role', 'status');
  d.innerHTML = '<span>⚔️</span><div class="soc-id"><b>Your match is live</b><small>' + esc(BT_GAMES[rm.game] || rm.game) + ' · level ' + rm.level + ' · <span class="bt-live-clock">' + mmss(endsIn) + '</span> left</small></div><button class="bt-btn pri" data-live="play">▶ Play</button><button class="bt-x" data-live="hide" aria-label="Dismiss">✕</button>';
  document.body.appendChild(d); liveBanner = d;
  let left = Number(endsIn) || 0;
  liveTick = setInterval(() => {
   left -= 1;
   const c = d.querySelector('.bt-live-clock'); if (c) c.textContent = mmss(left);
   if (left <= 0) hideLive();
  }, 1000);
  d.addEventListener('click', e => {
   const b = e.target.closest('[data-live]'); if (!b) return;
   if (b.dataset.live === 'hide') { hideLive(); return; }
   const file = (window.BT && BT.FILES && BT.FILES[rm.game]) || 'index.html';
   if (window.BT && BT.KEY === rm.game) location.reload();
   else if (window.NX && NX.navigate) NX.navigate(file);
   else location.href = file;
  });
 }
 function maybeLive(env) {
  const r = env.room;
  if (!r || !r.room || r.room.status !== 'live') {
   // a live banner must go away when the room finishes, closes, or the player leaves it
   if (liveBanner && (!r || !r.room || r.room.id === liveBanner.dataset.room)) hideLive();
   return;
  }
  if (window.BT && BT.chl && BT.chl.room === r.room.id) { hideLive(); return; }
  if (typeof game !== 'undefined' && game.isPlaying) return;   // never yank someone out of a solo round
  if (liveBanner && liveBanner.dataset.room === r.room.id) return;
  showLive(r.room, r.room.ends_in);
 }
 function maybeInvite(env) {
  updateFriendsBadge(env.state);
  const inv = (env.state && env.state.invites) || [];
  if (!inv.length) { if (inviteBanner) { inviteBanner.remove(); inviteBanner = null; } return; }
  const x = inv.find(i => !seenInvites.has(i.room));
  if (!x || (inviteBanner && inviteBanner.dataset.room === x.room)) return;
  if (document.querySelector('.bt-modal')) return;
  if (inviteBanner) { inviteBanner.remove(); inviteBanner = null; }
  seenInvites.add(x.room);
  const d = document.createElement('div'); d.className = 'bt-invite'; d.dataset.room = x.room; d.setAttribute('role', 'status');
  d.innerHTML = '<span class="soc-av">' + AV(x.avatar, 26) + '</span><div class="soc-id"><b>' + esc(x.by) + ' invited you</b><small>' + esc(BT_GAMES[x.game] || x.game) + ' · level ' + x.level + ' · ' + esc(modeLabel(x)) + '</small></div><button class="bt-btn pri" data-inv="join">Join</button><button class="bt-x" data-inv="no" aria-label="Dismiss">✕</button>';
  document.body.appendChild(d); inviteBanner = d;
  d.addEventListener('click', async e => {
   const b = e.target.closest('[data-inv]'); if (!b) return;
   if (b.dataset.inv === 'no') { d.remove(); if (inviteBanner === d) inviteBanner = null; return; }
   b.disabled = true;
   try { await loadSocial().then(S => S.joinRoom(x.room)); } catch (err) { /* ignore */ }
   d.remove(); if (inviteBanner === d) inviteBanner = null;
   openFriends('play');
  });
 }
 function openResults(env) {
  const S = window.NXSocial; if (!S) return;
  const rm = env.room.room, ps = (env.room.players || []).slice();
  const ffa = rm.mode !== 'team';
  if (ffa) ps.sort((a, b) => (a.secs == null ? 1e9 : a.secs) - (b.secs == null ? 1e9 : b.secs));
  else ps.sort((a, b) => (Number(a.team) - Number(b.team)) || ((a.secs == null ? 1e9 : a.secs) - (b.secs == null ? 1e9 : b.secs)));
  const winTeam = env.room.winner, winner = ffa ? (ps[0] && ps[0].secs != null ? ps[0].nick : null) : null;
  const rows = ps.map((p, i) => {
   const won = ffa ? p.nick === winner : winTeam != null && Number(p.team) === Number(winTeam);
   const place = ffa ? (p.secs == null ? '–' : i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1)) : (won ? '🏆' : (Number(p.team) === 0 ? 'A' : 'B'));
   return '<div class="soc-p' + (p.me ? ' me' : '') + (won ? ' won' : '') + '"><span class="soc-place">' + place + '</span><span class="soc-av">' + AV(p.avatar, 24) + '</span><div class="soc-id"><b>' + esc(p.nick) + '</b><small>' + (rm.mode === 'team' ? 'Team ' + (Number(p.team) === 0 ? 'A' : 'B') + ' · ' : '') + esc(divFor(p.dv)) + '</small></div><span class="soc-end">' + (p.secs != null ? '<b class="soc-time">' + fmtSecs(p.secs) + '</b>' : '<span class="soc-wait">no clear</span>') + '</span></div>';
  }).join('');
  const mine = ps.find(p => p.me);
  const mineLine = mine && mine.secs != null ? 'Your clean clear: <b>' + fmtSecs(mine.secs) + '</b>' : 'No clean clear this time.';
  const m = modal(head('🏁 ' + esc(BT_GAMES[rm.game] || rm.game) + ' · results') +
   '<p class="hint">' + esc(modeLabel(rm)) + ' · level ' + rm.level + ' · ' + (ffa ? 'fastest clean clear wins' : 'fastest team total wins') + '</p><div class="soc-res">' + rows + '</div><p class="hint">' + mineLine + '</p><p class="hint">Coins: 1st 120 · 2nd 80 · 3rd 60 · other finishers 40 · no clear 15. Team win 100 · loss 50. They are paid through the leaderboard reward box, usually within a few seconds.</p><div class="bt-btns"><button class="bt-btn pri" data-close>Done</button></div>',
   false, 'bt-side', () => {
    resOpenFor = null;
    const wasChl = !!(window.BT && BT.chl);
    Promise.resolve(S.dismiss()).then(() => { if (window.LB && LB.claim) LB.claim(); if (wasChl) setTimeout(() => location.reload(), 200); });
   });
  m.el.dataset.chlRes = '1';
 }
 function maybeResults(env) {
  const r = env.room;
  if (!r || !r.room || r.room.status !== 'done') return;
  if (resOpenFor === r.room.id || document.querySelector('.bt-modal[data-chl-res]')) return;
  resOpenFor = r.room.id;
  openResults(env);
 }
 function wireSocial() {
  loadSocial().then(S => {
   S.on(env => { if (env.state) maybeInvite(env); maybeLive(env); maybeResults(env); });
  }).catch(() => { /* offline */ });
 }

 // ---------- Menu ----------
 function go(where) {
  document.body.classList.remove('menu-open');
  if (where === 'profile') openProfile();
  if (where === 'settings') openSettings();
  if (where === 'home') { if ($('.game-grid')) window.scrollTo({top: 0, behavior: 'smooth'}); else navigate('index.html'); }
  if (where === 'games') { const g = $('.game-grid'); if (g) g.scrollIntoView({behavior: 'smooth', block: 'center'}); else navigate('index.html'); }
  if (where === 'shop') { if (typeof toggleShop === 'function') toggleShop(); else navigate('index.html'); }   // the shop lives on the home page
  if (where === 'ranks') openRanks();
  if (where === 'friends') openFriends();
  if (where === 'daily') openDaily();
  if (where === 'ach') openAch();
  if (where === 'about') navigate('about.html');
  if (where === 'privacy') navigate('privacy.html');
  if (where === 'terms') navigate('terms.html');
  syncMenuA11y();
 }
 // ---------- Page transitions: pages slide in from the right, going home slides back. Off in Minimal style, with reduced motion, or when animations are switched off ----------
 let navigating = false;
 function navigate(url) {
  if (navigating) return;   // a second click during the slide must not queue another navigation
  const root = document.documentElement;
  if (!root.classList.contains('bt-anim')) { navigating = true; location.href = url; return; }
  const bare = String(url).split('?')[0].split('#')[0];
  const fx = (/index\.html$/.test(bare) || /\/$/.test(bare)) ? 'back' : 'slide';
  try { sessionStorage.setItem('nx_enter', fx); } catch (e) { /* ignore */ }
  navigating = true;
  root.classList.add('nx-leave-' + fx);
  setTimeout(() => { location.href = url; }, 230);
 }
 document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) return;
  let u; try { u = new URL(a.href, location.href); } catch (err) { return; }
  if (u.origin !== location.origin || u.pathname === location.pathname || !(/\.html$/.test(u.pathname) || /\/$/.test(u.pathname))) return;
  e.preventDefault(); navigate(a.href);
 });
 window.addEventListener('pageshow', () => { navigating = false; document.documentElement.classList.remove('nx-leave-zoom', 'nx-leave-slide', 'nx-leave-back'); });
 // ---------- Scroll reveal: cards and sections fly in from different directions as you scroll down ----------
 document.addEventListener('DOMContentLoaded', () => {
  if (!('IntersectionObserver' in window) || !document.documentElement.classList.contains('bt-anim')) return;
  const FX = ['up', 'left', 'right', 'zoom'], els = [...document.querySelectorAll('.game-card, .section')];
  if (!els.length) return;
  els.forEach((el, i) => { el.classList.add('nx-reveal'); el.dataset.fx = FX[i % 4]; });
  const io = new IntersectionObserver(es => {
   es.filter(x => x.isIntersecting).forEach((x, k) => {
    const el = x.target; io.unobserve(el); el.style.transitionDelay = (k * 70) + 'ms';
    requestAnimationFrame(() => el.classList.add('nx-in'));
    el.addEventListener('transitionend', function done(ev) { if (ev.propertyName !== 'opacity') return; el.removeEventListener('transitionend', done); el.classList.remove('nx-reveal', 'nx-in'); el.style.transitionDelay = ''; delete el.dataset.fx; });
   });
  }, {threshold: 0.12});
  els.forEach(el => io.observe(el));
 });
 document.addEventListener('click', async e => {   // clears downloaded app files only; scores, coins and settings are kept
  const b = e.target.closest && e.target.closest('[data-act="cache"]'); if (!b) return;
  b.textContent = 'Clearing...';
  try { if (window.caches) { const k = await caches.keys(); await Promise.all(k.map(x => caches.delete(x))); } const rs = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations() : []; await Promise.all(rs.map(r => r.unregister())); } catch (err) { /* ignore */ }
  location.reload();
 });
 // Keep the off-canvas menu out of the tab order and accessibility tree while it is closed on small screens.
 function syncMenuA11y() {
  const btn = document.getElementById('menu-btn'), dock = document.getElementById('dock');
  const open = document.body.classList.contains('menu-open');
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (dock) { try { dock.inert = matchMedia('(max-width: 899px)').matches && !open; } catch (e) { /* older engines */ } }
 }
 window.NX = {openSettings, openProfile, openRanks, openPlayer, openDaily, openAch, openFriends, navigate, go, menu: () => { document.body.classList.toggle('menu-open'); syncMenuA11y(); }};

 document.addEventListener('DOMContentLoaded', () => {
  // all files must come from the same version (a half-finished upload or a cached old file shows up here)
  const builds = {theme: typeof BT_BUILD !== 'undefined' ? BT_BUILD : '?', game: BT.build, shell: '1.0.0', board: window.LB ? LB.build : '?'};
  if (Object.values(builds).some(v => v !== '1.0.0')) { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99998;background:#b00020;color:#fff;padding:10px 14px;font:14px sans-serif;text-align:center'; d.textContent = 'Some NyxApse files are out of date. Refresh the page (Ctrl+Shift+R) or clear this site\'s data, and make sure every file was uploaded.'; document.body.appendChild(d); }
  // settings button on every page
  if (!$('#gear')) {
   const h = $('header'); if (h) { const b = document.createElement('button'); b.id = 'gear'; b.className = 'header-btn'; b.textContent = '⚙️'; b.setAttribute('aria-label', 'Settings'); b.style.cssText = 'margin-left:auto'; b.onclick = openSettings; h.appendChild(b); }
  }
  // friends button next to settings (shows a badge when an invite arrives)
  if (!$('#friends-btn')) {
   const h = $('header'); if (h) {
    const b = document.createElement('button'); b.id = 'friends-btn'; b.className = 'header-btn'; b.textContent = '👥';
    b.setAttribute('aria-label', 'Friends and challenges'); b.setAttribute('aria-haspopup', 'dialog');
    b.style.cssText = 'margin-left:auto;position:relative';
    b.onclick = () => openFriends();
    const g = document.getElementById('gear'); if (g && g.parentNode === h) h.insertBefore(b, g); else h.appendChild(b);
   }
  }
  // profile lives on the home page only
  if ($('#profile-chip')) { refreshChip(); if (!getProfile()) openWelcome(); }
  syncMenuA11y();
  wireSocial();   // starts friends polling only when the leaderboard is on
 });
 window.addEventListener('resize', syncMenuA11y);
})();
