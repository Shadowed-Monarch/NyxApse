// Static project checks. Run from the repo root: node tools/test_project.js
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let problems = 0;

function fail(message) {
  console.log('FAIL:', message);
  problems++;
}
function localPath(raw, base = ROOT) {
  const clean = raw.split(/[?#]/, 1)[0];
  if (!clean || /^(?:https?:|\/\/|data:|mailto:|tel:|javascript:|#|%23)/i.test(clean)) return null;
  return path.resolve(base, clean.replace(/^\//, ''));
}

const htmlFiles = fs.readdirSync(ROOT).filter(name => name.endsWith('.html'));
const commonScripts = [
  'theme.js', 'game.js', 'shell.js', 'config.js', 'avatars.js', 'namefilter.js', 'leaderboard.js'
];
const serviceWorker = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const precacheMatch = serviceWorker.match(/const F = \[([\s\S]*?)\];/);
const precache = precacheMatch
  ? new Set([...precacheMatch[1].matchAll(/'([^']+)'/g)].map(match => match[1].split(/[?#]/, 1)[0].replace(/^\.\//, '')))
  : null;
if (!precache) fail('Could not read the service-worker precache list');
for (const file of htmlFiles) {
  const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const base = file.slice(0, -5);
  const gameScript = path.join(ROOT, 'js', base + '.js');
  if (fs.existsSync(gameScript)) {
    let previousPosition = -1;
    for (const script of commonScripts) {
      const ref = new RegExp(`<script\\s+src=[\"']js/${script.replace('.', '\\.')}\\?v=[^\"']+[\"']`, 'i');
      const match = html.match(ref);
      if (!match) {
        fail(`${file} is missing the shared ${script} script`);
        continue;
      }
      const position = html.indexOf(match[0]);
      if (position <= previousPosition) fail(`${file} loads ${script} in the wrong order`);
      previousPosition = position;
    }
  }

  for (const match of html.matchAll(/\b(?:src|href)=[\"']([^\"']+)[\"']/gi)) {
    const target = localPath(match[1]);
    if (target && !fs.existsSync(target)) fail(`${file} points to missing file ${match[1]}`);
    const rel = match[1].split(/[?#]/, 1)[0].replace(/^\.\//, '');
    if (target && precache && rel && !precache.has(rel)) fail(`${file} uses ${match[1]} which is missing from the offline precache`);
  }

}


// The newer games use the same page structure as the original games.
const unifiedGamePages = ['chain.html', 'color.html', 'image.html', 'recall.html', 'sort.html', 'typing.html'];
for (const file of unifiedGamePages) {
  const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const own = html.indexOf(`css/${file.replace('.html', '.css')}?v=`);
  const ui = html.indexOf('css/ui.css?v=');
  const shell = html.indexOf('css/shell.css?v=');
  if (!(own >= 0 && own < ui && ui < shell)) fail(`${file} loads its stylesheets in the wrong order`);
  if (/new-game-layout|game-ui/.test(html)) fail(`${file} loads a stylesheet the original games do not use`);
  if ((html.match(/id=["']lvl-display["']/g) || []).length !== 1) fail(`${file} must have exactly one level display`);
}

// Every script must report the same build number, or the app shows a red "files are out of date" bar on every page.
{
  const builds = {};
  const grab = (file, re) => { const m = re.exec(fs.readFileSync(path.join(ROOT, file), 'utf8')); builds[file] = m ? m[1] : '(missing)'; };
  grab('js/theme.js', /BT_BUILD = '([^']*)'/);
  grab('js/game.js', /BT\.build = '([^']*)'/);
  grab('js/shell.js', /shell: '([^']*)'/);
  grab('js/leaderboard.js', /build: '([^']*)'/);
  grab('js/social.js', /build: '([^']*)'/);
  if (new Set(Object.values(builds)).size !== 1) fail('Build numbers differ between scripts: ' + JSON.stringify(builds) + ' (use tools/set_version.py)');
}

// Check local url(...) references in stylesheets too.
for (const file of fs.readdirSync(path.join(ROOT, 'css')).filter(name => name.endsWith('.css'))) {
  const cssPath = path.join(ROOT, 'css', file);
  const css = fs.readFileSync(cssPath, 'utf8');
  for (const match of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) {
    const target = localPath(match[1], path.dirname(cssPath));
    if (target && !fs.existsSync(target)) fail(`css/${file} points to missing file ${match[1]}`);
  }
}

// Ensure the install-time offline list does not contain stale file names.
if (precache) {
  for (const file of precache) {
    const target = localPath(file);
    if (target && !fs.existsSync(target)) fail(`sw.js precaches missing file ${file}`);
  }
}

// Root-level source files are compatibility mirrors. Keep duplicated files in sync.
for (const file of fs.readdirSync(ROOT).filter(name => name.endsWith('.js'))) {
  const nested = path.join(ROOT, 'js', file);
  if (fs.existsSync(nested) && fs.readFileSync(path.join(ROOT, file), 'utf8') !== fs.readFileSync(nested, 'utf8')) {
    fail(`${file} is out of sync with js/${file}`);
  }
}
for (const [mirror, canonical] of [['schema.sql', 'supabase/schema.sql'], ['friends.sql', 'supabase/friends.sql']]) {
  const a = fs.readFileSync(path.join(ROOT, mirror), 'utf8');
  const b = fs.readFileSync(path.join(ROOT, canonical), 'utf8');
  if (a !== b) fail(`${mirror} is out of sync with ${canonical}`);
}

console.log(`checked ${htmlFiles.length} HTML pages, CSS links, offline assets and shared game scripts. Problems: ${problems}`);
process.exit(problems ? 1 : 0);
