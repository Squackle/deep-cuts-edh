// Copies Austin Below from a Game Lab checkout into games/austin-below/play/
// and records what was copied. The Lab is owner-only, so the Arcade serves
// its own pinned copy.
//
//   node scripts/austin-below-sync.mjs --lab ../deep-cuts-game-lab- --sha <40-char Lab SHA>
//   node scripts/austin-below-sync.mjs --check      # every copied file still matches the record
//
// Every file is an exact copy of what the Lab serves (its map builder in data/
// stays behind), except index.html and classic.html: those get the site
// bootstrap (title, favicon, canonical, Arcade back links).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PLAY = join(ROOT, 'games/austin-below/play');
const RECORD = join(ROOT, 'games/austin-below/lab-source.json');
const BOOTSTRAP = ['index.html', 'classic.html'];
const sha256 = buf => createHash('sha256').update(buf).digest('hex');

export function siteBootstrap(path, html) {
  const swap = (from, to, all = false) => {
    if (!html.includes(from)) throw new Error('Lab ' + path + ' changed; update the site bootstrap for: ' + from);
    html = all ? html.replaceAll(from, to) : html.replace(from, to);
  };
  swap('<title>Austin Below · Game Lab</title>', '<title>Austin Below · Deep Cuts EDH</title>\n  <link rel="canonical" href="https://deepcutsedh.com/games/austin-below/">');
  swap('href="/lab/favicon.svg"', 'href="/assets/favicon.svg"');
  if (path === 'index.html') {
    swap('href="/" data-icon="back" aria-label="Game Lab" title="Game Lab"', 'href="/games" target="_top" data-icon="back" aria-label="Arcade" title="Arcade"', true);
  } else {
    swap('<a class="back" href="/" aria-label="Back to Game Lab">‹ <span>Game Lab</span></a>', '<a class="back" href="./" aria-label="Back to Austin Below">‹ <span>Austin Below</span></a>');
  }
  if (!/<meta name="robots" content="noindex/.test(html)) throw new Error(path + ' lost its noindex meta');
  if (/href="\/"/.test(html)) throw new Error(path + ' still links to the Lab home');
  return html;
}

function sync(lab, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha || '')) throw new Error('Pass --sha with the full 40-character Lab commit');
  const head = execFileSync('git', ['-C', lab, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  if (head !== sha) throw new Error('Lab checkout is at ' + head + ', not ' + sha);
  const list = execFileSync('git', ['-C', lab, 'ls-files', 'austin-below'], { encoding: 'utf8' })
    .split('\n').filter(Boolean).map(p => p.slice('austin-below/'.length))
    .filter(p => !p.startsWith('data/')).sort();
  rmSync(PLAY, { recursive: true, force: true });
  const files = {};
  for (const path of list) {
    let body = readFileSync(resolve(lab, 'austin-below', path));
    if (BOOTSTRAP.includes(path)) body = Buffer.from(siteBootstrap(path, body.toString('utf8')));
    mkdirSync(dirname(join(PLAY, path)), { recursive: true });
    writeFileSync(join(PLAY, path), body);
    files[path] = sha256(body);
  }
  writeFileSync(RECORD, JSON.stringify({ labSha: sha, bootstrap: BOOTSTRAP, files }, null, 1) + '\n');
  console.log('copied ' + list.length + ' Austin Below files from Lab ' + sha.slice(0, 7));
}

export function check() {
  const record = JSON.parse(readFileSync(RECORD, 'utf8'));
  const problems = [];
  for (const [path, hash] of Object.entries(record.files)) {
    const full = join(PLAY, path);
    if (!existsSync(full)) problems.push('missing ' + path);
    else if (sha256(readFileSync(full)) !== hash) problems.push('changed ' + path);
  }
  return { record, problems };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const arg = name => args[args.indexOf(name) + 1];
  if (args.includes('--check')) {
    const { problems } = check();
    if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
    console.log('Austin Below copy matches lab-source.json');
  } else {
    sync(arg('--lab'), arg('--sha'));
  }
}
