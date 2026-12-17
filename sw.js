const V = '1.0.0';
const SHELL = 'bt-shell-' + V;      // precached app shell
const RUNTIME = 'bt-runtime2-' + V;  // everything fetched later (kept separate so trimming never eats the shell)
const F = ['./', 'index.html', 'about.html', 'privacy.html', 'math.html', 'grammar.html', 'grammar.png', 'react.html', 'react.png', 'simon.html', 'simon.png', 'anagram.html', 'anagram.png', 'dots.html', 'memory.html', 'stroop.html', 'aim.html', 'avoid.html', 'oddout.html', 'nback.html', 'sequence.html', 'terms.html', 'sequence.png', 'logo.png', 'maths.png', 'Dots.png', 'memory.png', 'Focus.png', 'Aim.png', 'Reflex.png', 'oddout.png', 'nback.png', 'manifest.json', 'icon.png', 'icon-192.png', 'icon-512.png', 'css/about.css?v=1.0.0', 'css/aim.css?v=1.0.0', 'css/avoid.css?v=1.0.0', 'css/dots.css?v=1.0.0', 'css/grammar.css?v=1.0.0', 'css/react.css?v=1.0.0', 'css/simon.css?v=1.0.0', 'css/anagram.css?v=1.0.0', 'css/index.css?v=1.0.0', 'css/math.css?v=1.0.0', 'css/memory.css?v=1.0.0', 'css/oddout.css?v=1.0.0', 'css/nback.css?v=1.0.0', 'css/sequence.css?v=1.0.0', 'css/shell.css?v=1.0.0', 'css/stroop.css?v=1.0.0', 'css/ui.css?v=1.0.0', 'js/aim.js?v=1.0.0', 'js/avoid.js?v=1.0.0', 'js/config.js?v=1.0.0', 'js/dots.js?v=1.0.0', 'js/game.js?v=1.0.0', 'js/grammar.js?v=1.0.0', 'js/react.js?v=1.0.0', 'js/simon.js?v=1.0.0', 'js/anagram.js?v=1.0.0', 'js/index.js?v=1.0.0', 'js/leaderboard.js?v=1.0.0', 'js/math.js?v=1.0.0', 'js/memory.js?v=1.0.0', 'js/oddout.js?v=1.0.0', 'js/qr.js?v=1.0.0', 'js/nback.js?v=1.0.0', 'js/namefilter.js?v=1.0.0', 'js/avatars.js?v=1.0.0', 'js/sequence.js?v=1.0.0', 'js/shell.js?v=1.0.0', 'js/social.js?v=1.0.0', 'js/stroop.js?v=1.0.0', 'js/theme.js?v=1.0.0', 'typing.html', 'typing.png', 'css/typing.css?v=1.2.0', 'js/typing.js?v=1.2.0', 'sort.html', 'sort.png', 'css/sort.css?v=1.2.0', 'js/sort.js?v=1.2.0', 'color.html', 'color.png', 'css/color.css?v=1.2.0', 'js/color.js?v=1.2.0', 'chain.html', 'chain.png', 'css/chain.css?v=1.2.0', 'js/chain.js?v=1.2.0', 'image.html', 'image.png', 'css/image.css?v=1.2.0', 'js/image.js?v=1.2.0', 'recall.html', 'recall.png', 'css/recall.css?v=1.2.0', 'js/recall.js?v=1.2.0', 'match-0.png', 'match-1.png', 'match-2.png', 'match-3.png', 'match-4.png', 'match-5.png', 'match-6.png', 'match-7.png', 'match-8.png', 'match-9.png', 'match-10.png', 'match-11.png'];

// Install: cache each file independently, so one missing/renamed file can't block the whole worker.
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(SHELL)
      .then(c => Promise.allSettled(F.map(u => c.add(new Request(u, { cache: 'reload' })))))
      .then(() => self.skipWaiting())
  );
});

// Activate: drop old caches and take control of already-open tabs.
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== RUNTIME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Keep the runtime cache bounded without touching the precached shell.
async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max).map(k => c.delete(k)));
}

// Newest saved copy first: RUNTIME holds what was fetched last, the shell holds the install-time copy.
function fromCache(req) {
  return caches.open(RUNTIME).then(c => c.match(req)).then(r => r || caches.match(req));
}
function save(req, res) {
  if (res && res.ok) { const cp = res.clone(); caches.open(RUNTIME).then(c => c.put(req, cp)).then(() => trim(RUNTIME, 120)); }
  return res;
}
// Always ask the server whether the file changed (this also skips the browser's own 10-minute cache).
const fresh = req => fetch(req, { cache: 'no-cache' }).then(res => save(req, res));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // Pictures: answer from cache at once and refresh in the background.
  if (req.destination === 'image') {
    e.respondWith(fromCache(req).then(c => { const net = fresh(req).catch(() => c); return c || net; }));
    return;
  }

  // Pages, styles and scripts: network first, saved copy only when offline.
  e.respondWith(fresh(req).catch(() => fromCache(req).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
