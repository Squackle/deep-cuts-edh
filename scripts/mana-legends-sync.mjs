// Copies a tested Mana Legends build from a Game Lab checkout into
// games/mana-legends/play/ and records what was copied.
//
//   node scripts/mana-legends-sync.mjs --lab ../deep-cuts-game-lab- --sha <40-char Lab SHA>
//   node scripts/mana-legends-sync.mjs --check      # every copied file still matches the record
//
// Every file is an exact copy of what the Lab serves, except play/index.html:
// that is the Lab page with a site bootstrap (noindex, server off, Arcade link,
// no dev gallery link). The Lab's private balance page is not copied.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PLAY = join(ROOT, 'games/mana-legends/play');
const RECORD = join(ROOT, 'games/mana-legends/lab-source.json');
const sha256 = buf => createHash('sha256').update(buf).digest('hex');

export function siteBootstrap(html) {
  const swap = (from, to) => {
    if (!html.includes(from)) throw new Error('Lab index.html changed; update the site bootstrap for: ' + from);
    html = html.replace(from, to);
  };
  swap('<meta name="robots" content="noindex">', '<meta name="robots" content="noindex, nofollow">\n  <meta name="mana-legends-server" content="off">\n  <link rel="canonical" href="https://deep-cuts-edh.pages.dev/games/mana-legends/">');
  swap(' from Deep Cuts Game Lab.', ' on Deep Cuts EDH.');
  swap('<title>Mana Legends · Deep Cuts Game Lab</title>', '<title>Mana Legends · Deep Cuts EDH</title>');
  swap('href="/lab/favicon.svg"', 'href="/assets/favicon.svg"');
  swap('<a class="home-back" href="/">Game Lab</a>', '<a class="home-back" href="/games" target="_top">Arcade</a>');
  html = html.replace(/\n[ \t]*<!-- REMOVE BEFORE PUBLIC LAUNCH:[^\n]*-->\n[ \t]*<a class="dev-model-gallery"[^\n]*<\/a>/, '');
  if (html.includes('dev-model-gallery')) throw new Error('Could not remove the dev gallery link');
  return html;
}

async function sync(lab, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha || '')) throw new Error('Pass --sha with the full 40-character Lab commit');
  const game = resolve(lab, 'mana-legends');
  const { servedFiles } = await import(pathToFileURL(join(game, 'tools/build-stamp.mjs')).href);
  const build = JSON.parse(readFileSync(join(game, 'build.json'), 'utf8'));
  const rules = /"rulesVersion":\s*"([^"]+)"/.exec(readFileSync(join(game, 'autobattler/game-data.mjs'), 'utf8'))?.[1];
  const list = [...servedFiles(game).filter(p => !p.startsWith('balance/')), 'build.json'].sort();
  rmSync(PLAY, { recursive: true, force: true });
  const files = {};
  for (const path of list) {
    let body = readFileSync(join(game, path));
    if (path === 'index.html') body = Buffer.from(siteBootstrap(body.toString('utf8')));
    mkdirSync(dirname(join(PLAY, path)), { recursive: true });
    writeFileSync(join(PLAY, path), body);
    files[path] = sha256(body);
  }
  const record = { labSha: sha, version: build.version, build: build.build, rules, bootstrap: ['index.html'], files };
  writeFileSync(RECORD, JSON.stringify(record, null, 1) + '\n');
  console.log('copied ' + list.length + ' files, Mana Legends ' + build.version + ' (' + rules + ')');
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
    console.log('Mana Legends copy matches lab-source.json');
  } else {
    await sync(arg('--lab'), arg('--sha'));
  }
}
