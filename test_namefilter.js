// Run from the repo root or tools/: node tools/test_namefilter.js
// Checks nickname filtering on the client and the reserved-name rule on the server.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = fs.existsSync(path.join(__dirname, 'supabase', 'schema.sql'))
  ? __dirname
  : path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'js/namefilter.js'), 'utf8');
global.window = {};
vm.runInThisContext(source + '\n;globalThis.N = NXName;');

const bad = [
  'shit', 'sh.t', 'sh1t', '$hit', 's h i t', 'shiiiit', 'f.u.c.k', 'fuuuck',
  'FuCk', 'f*ck', 'b!tch', 'a.s.s', 'ass', 'ass69', 'sex', 's3x', 'nigger',
  'n1gg3r', 'admin', 'Admin_01', 'c u n t', 'my.phone.0501234567', 'visit www.x',
  'dick', 'd1ck', 'kys', 'paki', 'nazi', 'rape', 'h1tler', 'p0rn', 'm0d',
  'official', 'fck', 'sht', 'sh-t', 'sh_t', 'f.ck'
];
const good = [
  'Shadow', 'Cassidy', 'Essex', 'Sussex', 'Scunthorpe', 'Peacock', 'Hancock',
  'Analysis', 'Grape', 'Therapist', 'Classic', 'Bassist', 'Assassin', 'Nazir',
  'Nazim', 'Janus', 'Pakistan', 'Rapello', 'Skyler', 'FoxyBrain', 'Mia_2024',
  'Badminton', 'Torpedo', 'Swank', 'Niger', 'Tiger9', 'Cocoon', 'Raccoon',
  'Moderate', 'Devon', 'Bob', 'Sam.Smith', 'Peninsula', 'Shiitake', 'Dickens',
  'Spice', 'Despicable', 'Cumin', 'Titan', 'Title', 'Mr.Brain', 'Dr.Who',
  'Pro.Gamer', 'Ali.Khan', 'Sara_K'
];
let problems = 0;
for (const name of bad) {
  if (N.check(name).ok) {
    console.log('NOT BLOCKED:', name);
    problems++;
  }
}
for (const name of good) {
  if (!N.check(name).ok) {
    console.log('WRONGLY BLOCKED:', name);
    problems++;
  }
}

// The client must allow the developer to type the reserved name. The server
// still rejects it unless a short-lived allow_reserved window is configured.
if (!N.check('NyxApse').ok) {
  console.log('CLIENT SHOULD ALLOW RESERVED NAME ENTRY: NyxApse');
  problems++;
}
const schema = fs.readFileSync(path.join(ROOT, 'supabase/schema.sql'), 'utf8');
const nameOkStart = schema.indexOf('create or replace function public.name_ok(p text)');
const nameOkEnd = schema.indexOf('-- <<< NAMEFILTER', nameOkStart);
const nameOkSql = nameOkStart >= 0 && nameOkEnd > nameOkStart
  ? schema.slice(nameOkStart, nameOkEnd)
  : '';
if (!/strong\s+text\[\]\s*:=\s*array\[[^\]]*'nyxapse'/i.test(nameOkSql)) {
  console.log('SERVER FILTER DOES NOT RESERVE NyxApse');
  problems++;
}
const registerStart = schema.indexOf('create or replace function public.register_player(');
const registerEnd = schema.indexOf('$$;', registerStart);
const registerSql = registerStart >= 0 && registerEnd > registerStart
  ? schema.slice(registerStart, registerEnd)
  : '';
if (!/lower\(nick\)\s*=\s*'nyxapse'[\s\S]{0,300}m\.k\s*=\s*'allow_reserved'/i.test(registerSql)) {
  console.log('SERVER RESERVED-NAME WINDOW CHECK IS MISSING');
  problems++;
}

console.log(`checked ${bad.length} blocked, ${good.length} allowed, plus reserved-name rules. Problems: ${problems}`);
process.exit(problems ? 1 : 0);
