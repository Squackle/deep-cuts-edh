import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { check } from '../scripts/mana-legends-sync.mjs';

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('Mana Legends copy matches the recorded Lab build file for file', () => {
  const { record, problems } = check();
  assert.deepEqual(problems, []);
  assert.match(record.labSha, /^[0-9a-f]{40}$/);
  assert.match(record.rules, /^mana-legends-\d+\.\d+\.\d+/);
  assert.deepEqual(record.bootstrap, ['index.html']);
  assert.ok(!Object.keys(record.files).some(p => p.startsWith('balance/') || p.startsWith('models/') || p.startsWith('tests/')));
  assert.equal(JSON.parse(read('games/mana-legends/play/build.json')).version, record.version);
});

test('public page uses the shared site template and embeds only the internal game', () => {
  const html = read('games/mana-legends/index.html');
  const { record } = check();
  for (const s of ['class="site-header"', 'class="primary-nav"', 'class="site-footer"', 'class="games-masthead"', '/header-profile.js', 'src="/games/mana-legends/play/"', record.labSha])
    assert.ok(html.includes(s), s);
  assert.doesNotMatch(html, /name="robots" content="noindex/);
});

test('internal game runs with the server off, noindex, and links back to the Arcade', () => {
  const inner = read('games/mana-legends/play/index.html');
  assert.match(inner, /<meta name="mana-legends-server" content="off">/);
  assert.match(inner, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(inner, /<a class="home-back" href="\/games" target="_top">Arcade<\/a>/);
  assert.doesNotMatch(inner, /dev-model-gallery|\/lab\/favicon|Deep Cuts Game Lab/);
  const remote = read('games/mana-legends/play/autobattler/remote.mjs');
  assert.match(remote, /async function send\(path, options\) \{\n  if \(serverOff\(\)\) return null;/);
  assert.match(remote, /export function sendBalance\([^)]*\) \{\n  if \(serverOff\(\)\) return;/);
});

test('only the internal play document may be framed, same origin only', () => {
  const headers = read('_headers');
  for (const path of ['/games/mana-legends/play/', '/games/mana-legends/play/index.html', '/games/mana-legends/play', '/games/mana-legends/play/index'])
    assert.ok(headers.includes('\n' + path + '\n  ! X-Frame-Options\n  ! Content-Security-Policy\n  X-Frame-Options: SAMEORIGIN\n  Content-Security-Policy: frame-ancestors \'self\'; base-uri \'self\'; object-src \'none\'\n  X-Robots-Tag: noindex, nofollow\n'), path);
  assert.doesNotMatch(headers, /^\/games\/mana-legends\/\s*$/m);
});
