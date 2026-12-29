import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { check } from '../scripts/austin-below-sync.mjs';

test('Austin Below Arcade copy matches its recorded Lab files', () => {
  const { record, problems } = check();
  assert.deepEqual(problems, []);
  assert.match(record.labSha, /^[0-9a-f]{40}$/);
  assert.ok(Object.keys(record.files).includes('boot.mjs'));
  assert.ok(!Object.keys(record.files).some(p => p.startsWith('data/')), 'map builder stays in the Lab');
  const wrapper = fs.readFileSync('games/austin-below/index.html', 'utf8');
  assert.match(wrapper, new RegExp('<meta name="dc-game-source" content="' + record.labSha + '">'));
});

test('Austin Below play documents are noindex and link back to the Arcade, not the Lab', () => {
  for (const file of ['index.html', 'classic.html']) {
    const html = fs.readFileSync('games/austin-below/play/' + file, 'utf8');
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
    assert.match(html, /rel="canonical" href="https:\/\/deepcutsedh\.com\/games\/austin-below\/"/);
    assert.doesNotMatch(html, /href="\/"|\/lab\/|Game Lab/);
  }
  const wrapper = fs.readFileSync('games/austin-below/index.html', 'utf8');
  assert.match(wrapper, /<iframe title="Austin Below game" src="\/games\/austin-below\/play\/"/);
  assert.match(fs.readFileSync('_headers', 'utf8'), /\/games\/austin-below\/play\/\*\n  ! X-Frame-Options\n  ! Content-Security-Policy\n  X-Frame-Options: SAMEORIGIN/);
});
