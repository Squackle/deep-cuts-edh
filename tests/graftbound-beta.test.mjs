// Public 1.15 beta: exact rules/source pin, isolated replay parity and real legacy-save migration.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as v38 from '../src/graftbound-verify/r38/server-replay.js';
import * as v30 from '../src/graftbound-verify/server-replay.js';
import {RULES_FILES} from '../src/graftbound-verify/r38/rules-files.mjs';
import {installReferenceSet,buildReferenceSet} from '../games/graftbound-play/beta/src/cards/reference-set.js';
import {installReferenceSet as installLegacy} from '../games/graftbound-play/src/cards/reference-set.js';
import {newRun as oldRun,enterNode as oldEnter} from '../games/graftbound-play/src/engine/run.js';
import {availableNodes as oldNodes} from '../games/graftbound-play/src/engine/campaign.js';
import {newMeta as oldMeta} from '../games/graftbound-play/src/engine/progression.js';
import {createStore as oldStore} from '../games/graftbound-play/src/engine/save.js';
import {startRanked as oldRanked} from '../games/graftbound-play/src/engine/ranked.js';
import {createStore,memoryStorage,KEYS} from '../games/graftbound-play/beta/src/engine/save.js';
import {depthBook} from '../games/graftbound-play/beta/src/engine/progression.js';
import {HERO_ORDER} from '../games/graftbound-play/beta/src/data/heroes.js';
import {dailySetup,DEPTHS,KEEPSAKES} from '../games/graftbound-play/beta/src/engine/mods.js';
import {expeditionTotals} from '../games/graftbound-play/beta/src/engine/scoring.js';
import {playRanked} from './helpers/graftbound-r38-ranked-bot.mjs';
import {protectLegacySaves,BACKUP_SUFFIX,RELEASE_MARKER} from '../games/graftbound-play/beta/site-save-guard.js';

const base = new URL('../games/graftbound-play/beta/',import.meta.url);
const server = new URL('../src/graftbound-verify/r38/',import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('lab-source-manifest.json',server),'utf8'));
const read = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');
installReferenceSet();
installLegacy();

test('r38 client and offline verifier match exact Lab Git blobs and the independent SHA-256 rules digest',()=>{
  assert.equal(manifest.sourceCommit,v38.LAB_SOURCE_SHA);
  assert.equal(manifest.rulesDigestSha256,v38.RULES_DIGEST);
  assert.equal(v38.RULES_VERSION,manifest.rulesVersion);
  assert.equal(v38.CARD_POOL_VERSION,manifest.cardPoolVersion);
  assert.equal(v38.BUILD_ID,'graftbound-'+manifest.gameVersion);
  assert.equal(v38.challengeFor(manifest.challenge.id).revision,38);
  assert.equal(v30.challengeFor(manifest.challenge.id).revision,30);
  assert.equal(v30.BUILD_ID,'graftbound-1.8.3-beta');
  assert.equal(manifest.files.length,51);
  assert.deepEqual(RULES_FILES,manifest.files.map(f=>f.path));
  const hashes=[createHash('sha256'),createHash('sha256')];
  for (const f of manifest.files) {
    const copies=[readFileSync(new URL(f.path,base)),readFileSync(new URL(f.path.slice(4),server))];
    for (let i=0;i<copies.length;i++) {
      const bytes=copies[i];
      assert.equal(bytes.length,f.bytes,f.path);
      assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),f.gitBlobSha,f.path);
      hashes[i].update(f.path+'\n').update(bytes).update('\n');
    }
    assert.deepEqual(copies[0],copies[1],f.path);
  }
  for (const h of hashes) assert.equal(h.digest('hex'),manifest.rulesDigestSha256);
});
test('the actual browser bundle is pinned to all shipped source bytes',()=>{
  function walk(relative='src/') {
    return readdirSync(new URL(relative,base),{withFileTypes:true}).flatMap(e=>
      e.isDirectory()?walk(relative+e.name+'/'):[relative+e.name]);
  }
  const h=createHash('sha256');
  for (const path of walk().filter(p=>p.endsWith('.js')).sort()) h.update(path).update('\0').update(readFileSync(new URL(path,base))).update('\0');
  const digest=h.digest('hex');
  assert.equal(digest.slice(0,12),'62fdfdd11bc9');
  const names=readdirSync(new URL('client/',base)).filter(n=>/^game\.[a-f0-9]+\.js$/.test(n));
  assert.deepEqual(names,['game.62fdfdd11bc9.js']);
  assert.match(readFileSync(new URL('client/'+names[0],base),'utf8'),new RegExp('graftbound-sources:'+digest));
  assert.match(readFileSync(new URL('site-beta.js',base),'utf8'),/import\('\.\/client\/game\.62fdfdd11bc9\.js'\)/);
});
test('200 real-card definitions, six heroes, ten Depths and six Keepsakes remain available',()=>{
  const pool=buildReferenceSet();
  assert.equal(pool.cards.length,200);assert.deepEqual(pool.rejected,[]);
  assert.equal(HERO_ORDER.length,6);assert.equal(DEPTHS.length,10);assert.equal(Object.keys(KEEPSAKES).length,6);
  assert.deepEqual(dailySetup('2026-12-03'),dailySetup('2026-12-03'));
  assert.notEqual(dailySetup('2026-12-03').seed,dailySetup('2026-12-04').seed);
});
test('r38 full client decision log replays identically in the separate verifier, and r30 is not accepted as r38',()=>{
  const {run,log}=playRanked();
  assert.ok(['won','lost'].includes(run.phase));assert.ok(log.length>20);
  let cp=v38.newCheckpoint(),out;
  for(let i=0;i<log.length;i+=17){out=v38.verifySegment(cp,log.slice(i,i+17));cp=out.run;}
  assert.deepEqual(cp,run);assert.deepEqual(out.totals,expeditionTotals(run));assert.equal(out.done,true);
  assert.throws(()=>v38.verifySegment(v30.newCheckpoint(),log.slice(0,1)),/Rules version mismatch/);
  assert.throws(()=>v30.verifySegment(v38.newCheckpoint(),log.slice(0,1)),/Rules version mismatch/);
  assert.throws(()=>v38.verifySegment(v38.newCheckpoint(),[{...log[0],score:99999}]),/Malformed/);
  assert.throws(()=>v38.verifySegment(v38.newCheckpoint(),Array(401).fill(log[0])),/Bad segment size/);
});
test('actual r30 battle and meta saves migrate without losing the original bytes, history or active battle',()=>{
  const storage=memoryStorage(),prior=oldStore(storage),run=oldRun({seed:42,tutorial:true});
  oldEnter(run,oldNodes(run.map,run.current)[0].id);
  const meta=oldMeta();meta.stats.runs=3;meta.stats.wins=1;meta.unlocks.firstVictory=true;
  meta.achievements.first_blood=123;meta.records={legacy:{score:1234}};
  prior.saveRun(run);prior.saveMeta(meta);
  const rawRun=storage.getItem(KEYS.run),rawMeta=storage.getItem(KEYS.meta);
  protectLegacySaves(storage);
  const updated=createStore(storage),loaded=updated.loadRun().run,loadedMeta=updated.loadMeta();
  assert.equal(loaded.phase,'battle');assert.equal(loaded.seed,run.seed);assert.deepEqual(loaded.battle,run.battle);
  assert.deepEqual(loaded.spellbook,run.spellbook);assert.equal(loadedMeta.stats.runs,3);
  assert.equal(loadedMeta.achievements.first_blood,123);assert.deepEqual(loadedMeta.records,meta.records);
  assert.equal(depthBook(loadedMeta).unlocked,1);assert.equal(loadedMeta.heroes.last,'blank');
  updated.saveMeta(loadedMeta);updated.saveRun(loaded);
  protectLegacySaves(storage);
  assert.equal(storage.getItem(KEYS.run+BACKUP_SUFFIX),rawRun);
  assert.equal(storage.getItem(KEYS.meta+BACKUP_SUFFIX),rawMeta);
});
test('r30 local ranked history is archived, never reinterpreted as r38',()=>{
  const storage=memoryStorage(),prior=oldStore(storage),ranked=oldRanked();
  prior.saveRun(ranked);protectLegacySaves(storage);
  const saved=createStore(storage).loadRun();
  assert.ok(saved.run);assert.equal(saved.run.ranked,undefined);
  assert.equal(saved.run.archivedRanked.revision,30);
  assert.equal(saved.run.seed,ranked.seed);
});
test('save protection fails closed if a backup cannot be written, without deleting primary progress',()=>{
  const storage=memoryStorage();storage.setItem(KEYS.run,'prior run');storage.setItem(KEYS.meta,'prior meta');
  const fail={...storage,setItem(k,v){if(k.endsWith(BACKUP_SUFFIX))throw new Error('quota');storage.setItem(k,v);}};
  assert.throws(()=>protectLegacySaves(fail),/quota/);
  assert.equal(storage.getItem(KEYS.run),'prior run');assert.equal(storage.getItem(KEYS.meta),'prior meta');
  assert.equal(storage.getItem(RELEASE_MARKER),null);
});
test('public shell loads only the new unranked game, with no ranked bridge or score submission code',()=>{
  const html=read('games/graftbound.html'),inner=read('games/graftbound-play/beta/index.html');
  assert.match(html,/class="site-header"/);assert.match(html,/class="site-footer"/);
  assert.match(html,/src="\/games\/graftbound-play\/beta\/"/);
  assert.match(html,/unranked beta/i);assert.doesNotMatch(html,/rankedRun|siteRanked|src="\/games\/graftbound\.js"|name="robots" content="noindex/);
  assert.match(inner,/noindex,nofollow/);assert.doesNotMatch(inner,/site-ranked|document\.write|game-lab\.pages\.dev/);
  for(const path of ['games/graftbound-beta.js','games/graftbound-play/beta/site-beta.js'])
    assert.doesNotMatch(read(path),/\/api\/graftbound|dc-gb-decision|dc-gb-state|sendBeacon|\bfetch\(/);
  assert.match(read('games/graftbound-play/index.html'),/url=\/games\/graftbound/);
});
