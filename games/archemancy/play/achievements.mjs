// Achievements: one list for everything a player can earn across runs, shown in the Achievements menu.
// It folds in the older Trials badges (progress.mjs badges) and Feats (feats.mjs), and adds lifetime and campaign goals.
// Every achievement is worked out from the saved profile (plus profile.life, the lifetime record kept here), so old saves
// back-fill whatever their data already proves, and every locked tile can show real progress ("12 / 25").
//
// Rewards: Treasure (◆, paid into the campaign), a relic opened in campaign shops and packs (pool.mjs entries whose `feat`
// names the achievement), an Omen (feats only), or a title the player can wear under their level on the title screen.
import { CHAPTERS, CHALLENGES, COMMANDER_TRIALS } from "./missions.mjs";
import { FEATS, BY_FEAT, OMEN_CARDS } from "./feats.mjs";
import * as progress from "./progress.mjs";

export const CATEGORIES = [
 { id: "campaign", name: "Campaign", blurb: "Regions, missions and stars on the world map." },
 { id: "battle", name: "Towers & Spells", blurb: "Building, casting and fighting, counted across every battle." },
 { id: "commanders", name: "Commanders", blurb: "Collect legends and lead them to victory." },
 { id: "challenges", name: "Challenges", blurb: "Trials and Feats: win the hard way." },
 { id: "modes", name: "Daily & Endless", blurb: "Daily Challenges, Endless Siege, the Frontier and your campaign deck." },
 { id: "secrets", name: "Secrets", blurb: "Hidden until you earn them. Each has a hint." }
];
export const TIERS = { bronze: "Bronze", silver: "Silver", gold: "Gold" };

// ---- Lifetime record (profile.life) --------------------------------------------------------------------------------
// sum: added up across battles. best: the most in any one battle. sets: things seen at least once. flags: secret moments.
export const SUMS = ["kills", "casts", "built", "waves", "wins", "battles", "bosses", "fliers", "cmdKills", "mana", "upgrades"];
export const BESTS = ["casts", "kills", "mana", "farm", "early", "cmdKills", "tokens", "storm", "troops", "sold", "vet", "dailyDays", "dailyWins", "streak", "endless"];
export const SETS = { kinds: /^[a-z]{2,20}$/, branches: /^[a-z]{2,20}:[A-Za-z0-9 '-]{1,40}$/, spells: /^[a-z]{2,20}$/, cmdWins: /^[a-z]{2,20}$/, seasons: /^(summer|autumn|winter)$/, flags: /^[a-z]{2,20}$/ };
export function newLife() { const l = { best: {} }; for (const k of SUMS) l[k] = 0; for (const k of Object.keys(SETS)) l[k] = []; return l; }
export function sanitizeLife(raw) {
 const l = newLife();
 if (!raw || typeof raw !== "object") return l;
 const num = v => Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), 1e9) : 0;
 for (const k of SUMS) l[k] = num(raw[k]);
 for (const k of BESTS) { const v = num(raw.best?.[k]); if (v) l.best[k] = v; }
 for (const [k, re] of Object.entries(SETS)) if (Array.isArray(raw[k])) l[k] = [...new Set(raw[k].filter(x => typeof x === "string" && re.test(x)))].slice(0, 120);
 return l;
}

// ---- What a battle adds ----------------------------------------------------------------------------------------------
// The UI calls bank() after each cleared wave and at the end of a battle with a snapshot of the live run (see runFacts in
// main.mjs). `seen` is the part of this battle already banked, so sums only add what is new; returns the new `seen`.
// facts = {mode, won, over, gauntlet, mission, kills, casts, built, waves, mana, farm, early, bosses, fliers, cmdKills,
//          tokens, storm, troops, sold, vet, upgrades, kinds[], branches[], spells[], commander, season, health,
//          difficulty, omens, colors, commanderFell, pending, hour}
export function bank(life, facts, seen = {}) {
 if (!facts || facts.mode === "sandbox") return seen;
 const next = { ...seen };
 for (const k of ["kills", "casts", "built", "waves", "bosses", "fliers", "cmdKills", "mana", "upgrades"]) {
  const v = Math.max(0, Math.floor(facts[k] || 0)), d = v - (seen[k] || 0);
  if (d > 0) { life[k] = Math.min(1e9, (life[k] || 0) + d); next[k] = v; }
 }
 const best = (k, v) => { v = Math.floor(v || 0); if (v > (life.best[k] || 0)) life.best[k] = Math.min(v, 1e9); };
 for (const k of ["casts", "kills", "mana", "farm", "early", "cmdKills", "tokens", "storm", "troops", "sold", "vet"]) best(k, facts[k]);
 if (facts.mode === "endless") best("endless", facts.wave);
 const add = (k, ids) => { for (const id of ids || []) if (SETS[k].test(id) && !life[k].includes(id) && life[k].length < 120) life[k].push(id); };
 add("kinds", facts.kinds); add("branches", facts.branches); add("spells", facts.spells);
 const flag = (id, ok) => { if (ok) add("flags", [id]); };
 const hour = facts.hour ?? -1;
 flag("night", hour >= 0 && hour < 4 && (facts.waves || 0) >= 1);
 flag("horde", (facts.troops || 0) >= 40);
 flag("rush", (facts.pending || 0) >= 3);
 flag("rainbow", (facts.colors || 0) >= 5);
 if (facts.over && !seen.over) {
  next.over = true;
  life.battles++;
  if (facts.won) {
   life.wins++;
   add("seasons", [facts.season]);
   if (facts.commander) add("cmdWins", [facts.commander]);
   flag("closecall", facts.health === 1);
   flag("unbroken", !!(facts.gauntlet && facts.commander && !facts.commanderFell));
   flag("omens", !!(facts.gauntlet && (facts.omens || 0) >= 3));
   flag("thrifty", !!(facts.gauntlet && (facts.built || 0) > 0 && (facts.built || 0) <= 8));
   flag("hardmono", !!(facts.gauntlet && facts.difficulty === "hard" && facts.colors === 1));
  }
 }
 return next;
}

// ---- The list ---------------------------------------------------------------------------------------------------------
// value(ctx) is how far along the player is; the achievement is earned at goal. ctx = context() below.
const storyOf = map => (CHAPTERS[map] || []).filter(m => !m.category);
const won = (ctx, list) => list.filter(m => progress.missionStars(ctx.p, m) > 0).length;
const allStory = () => Object.keys(CHAPTERS).flatMap(storyOf);
const starsOn = (ctx, list, n) => list.filter(m => progress.missionStars(ctx.p, m) >= n).length;
const A = (cat, id, name, text, goal, value, reward, icon, tier = "bronze", extra = {}) => ({ cat, id, name, text, goal, value, reward, icon, tier, ...extra });
const REGION_NAMES = { hollow: ["Warden of the Lowlands", "The Verdant Lowlands"], confluence: ["Riverlands Ranger", "The Riverlands"], frostfen: ["Frostfen Pathfinder", "the Frostfen Marches"], pass: ["Greyhorn Climber", "the Greyhorn Mountains"], caldera: ["Ember Wastes Conqueror", "the Ember Wastes"] };
const COLOR_NAMES = { W: "White", U: "Blue", B: "Black", R: "Red", G: "Green" };
const MAP_NAMES = { hollow: "The Hollow Road", confluence: "The Confluence", frostfen: "Frostfen Crossing", pass: "Greyhorn Pass", caldera: "Ember Caldera" };
const FEAT_ICONS = { devotee: "sun", spellslinger: "bolt", graveyard: "skull", untouched: "shield", arsenal: "chest", frontier: "flag", stampede: "hoof", hardroad: "mountain", laststand: "heart" };

export const ACHIEVEMENTS = [
 // Campaign
 A("campaign", "firstwin", "First Victory", "Win any battle: a mission, a Gauntlet or a Daily Challenge.", 1, c => c.life.wins || (progress.totalStars(c.p) + Object.keys(c.p.missionStars).length > 0 ? 1 : 0), { gold: 2 }, "flag"),
 ...Object.entries(REGION_NAMES).map(([map, [name, region]], i) => A("campaign", "region-" + map, name, "Win every story battle in " + region + ", finale included.", storyOf(map).length, c => won(c, storyOf(map)), { gold: 3 + i }, ["leaf", "wave", "snow", "mountain", "flame"][i], i < 2 ? "bronze" : "silver")),
 A("campaign", "realm", "Warden of Five Realms", "Win every story battle in all five regions.", allStory().length, c => won(c, allStory()), { gold: 8, title: "Realm Warden" }, "crown", "gold"),
 A("campaign", "stars30", "Star Collector", "Earn 30 stars across story battles.", 30, c => allStory().reduce((a, m) => a + progress.missionStars(c.p, m), 0), { gold: 3 }, "star"),
 A("campaign", "stars3x10", "Three-Star General", "Earn three stars on 10 story battles.", 10, c => starsOn(c, allStory(), 3), { gold: 4 }, "star", "silver"),
 A("campaign", "stars3all", "Flawless Campaign", "Earn three stars on every story battle.", allStory().length, c => starsOn(c, allStory(), 3), { gold: 10, title: "the Flawless" }, "star", "gold"),
 A("campaign", "challenges6", "Challenger", "Win 6 challenge battles on the campaign map.", 6, c => won(c, CHALLENGES), { gold: 3 }, "dice"),
 A("campaign", "challengesall", "Challenge Master", "Win all " + CHALLENGES.length + " challenge battles.", CHALLENGES.length, c => won(c, CHALLENGES), { relic: "marshal", gold: 4 }, "dice", "gold"),
 A("campaign", "hard3", "Iron Will", "Win the 25-wave Gauntlet on Hard on 3 different battlefields.", 3, c => Object.keys(c.p.stars).filter(k => k.endsWith("hard")).length, { gold: 5 }, "shield", "silver"),
 A("campaign", "seasons", "For All Seasons", "Win battles in summer, autumn and winter.", 3, c => c.life.seasons.length, { gold: 3 }, "sun"),
 A("campaign", "level6", "Archmage", "Reach player level 6.", 6, c => progress.level(c.p), { gold: 3 }, "book"),
 A("campaign", "level10", "Seasoned Caster", "Reach player level 10.", 10, c => progress.level(c.p), { gold: 3 }, "book"),
 A("campaign", "level25", "Battlemage", "Reach player level 25.", 25, c => progress.level(c.p), { gold: 5, title: progress.LEVEL_TITLES[25] }, "book", "silver"),
 A("campaign", "level50", "Archmancer", "Reach the top player level, 50.", progress.MAX_LEVEL, c => progress.level(c.p), { gold: 10, title: progress.LEVEL_TITLES[50] }, "crown", "gold"),
 A("campaign", "perks", "Star Scholar", "Spend 15 stars on star upgrades.", 15, c => progress.spentStars(c.p), { gold: 2 }, "star"),
 // Towers & Spells
 A("battle", "built100", "Architect", "Build 100 towers.", 100, c => c.life.built, { gold: 2 }, "tower"),
 A("battle", "built1000", "Master Builder", "Build 1,000 towers.", 1000, c => c.life.built, { gold: 5 }, "tower", "silver"),
 A("battle", "kinds", "Tower Collector", "Build every kind of tower at least once.", c => c.cat.towers, c => c.life.kinds.length, { gold: 3 }, "tower"),
 A("battle", "ultimate", "Ultimate Power", "Upgrade a tower all the way to its named fourth tier.", 1, c => c.life.branches.length ? 1 : 0, { gold: 2 }, "gem"),
 A("battle", "branches", "Grand Architect", "Build every tier-four tower: both branches of every kind.", c => c.cat.branches, c => c.life.branches.length, { relic: "warpeace", title: "Grand Architect" }, "gem", "gold"),
 A("battle", "vet", "Living Legend", "Raise one tower to Legend rank with 150 kills.", 150, c => c.life.best.vet || 0, { gold: 3 }, "sword", "silver"),
 A("battle", "casts500", "Spellbook", "Cast 500 spells.", 500, c => c.life.casts, { gold: 3 }, "scroll"),
 A("battle", "spells", "Archmage's Library", "Cast every one of the 30 battle spells at least once.", c => c.cat.spells, c => c.life.spells.length, { relic: "leng" }, "book", "silver"),
 A("battle", "storm", "Storm Caller", "Cast 6 spells in a single wave.", 6, c => c.life.best.storm || 0, { gold: 3 }, "bolt"),
 A("battle", "mana", "Mana Baron", "Earn 10,000 mana in one battle.", 10000, c => c.life.best.mana || 0, { gold: 2 }, "coin"),
 A("battle", "farm", "Grove Keeper", "Harvest 2,000 mana from Mana Groves in one battle.", 2000, c => c.life.best.farm || 0, { gold: 2 }, "leaf"),
 A("battle", "early", "Early Bird", "Call 10 waves early in one battle.", 10, c => c.life.best.early || 0, { gold: 2 }, "hourglass"),
 A("battle", "kills1k", "Slayer", "Defeat 1,000 enemies.", 1000, c => c.life.kills, { gold: 2 }, "sword"),
 A("battle", "kills25k", "Exterminator", "Defeat 25,000 enemies.", 25000, c => c.life.kills, { relic: "wurm", title: "the Exterminator" }, "skull", "gold"),
 A("battle", "bosses", "Boss Hunter", "Defeat 25 bosses.", 25, c => c.life.bosses, { gold: 4 }, "crown", "silver"),
 A("battle", "fliers", "Skyguard", "Shoot down 500 fliers.", 500, c => c.life.fliers, { gold: 2 }, "wing"),
 A("battle", "bestiary", "Bestiary", "Meet every kind of enemy (see the Codex).", c => c.cat.enemies, c => c.p.seen.e.length, { gold: 3 }, "eye"),
 A("battle", "codex", "Loremaster", "Fill the whole Codex: every enemy, tower and spell.", c => c.cat.codex, c => c.p.seen.e.length + c.p.seen.t.length + c.p.seen.c.length, { gold: 5, title: "Loremaster" }, "book", "gold"),
 // Commanders
 ...[[4, "Gathering Banners", 2, "bronze"], [8, "War Council", 3, "bronze"], [12, "Hall of Legends", 4, "silver"]].map(([n, name, gold, tier]) => A("commanders", "cmd" + n, name, "Unlock " + n + " commanders.", n, c => c.p.unlocked.length, { gold }, "banner", tier)),
 A("commanders", "cmdall", "Legend Keeper", "Unlock every commander.", c => c.cat.commanders, c => c.p.unlocked.length, { gold: 6, title: "Legend Keeper" }, "banner", "gold"),
 A("commanders", "cmdwins5", "Many Banners", "Win battles with 5 different commanders.", 5, c => c.life.cmdWins.length, { gold: 3 }, "flag"),
 A("commanders", "cmdwinsall", "Commander's Commander", "Win a battle with every commander.", c => c.cat.commanders, c => c.life.cmdWins.length, { relic: "plate", title: "Warlord" }, "crown", "gold"),
 A("commanders", "trials6", "Trial by Fire", "Win 6 commander trials on the campaign map.", 6, c => won(c, COMMANDER_TRIALS), { gold: 3 }, "sword"),
 A("commanders", "trialsall", "Proven Legends", "Win all " + COMMANDER_TRIALS.length + " commander trials.", COMMANDER_TRIALS.length, c => won(c, COMMANDER_TRIALS), { gold: 6 }, "sword", "gold"),
 A("commanders", "cmdkills", "Champion", "Have your commander defeat 100 enemies in one battle.", 100, c => c.life.best.cmdKills || 0, { gold: 3 }, "sword", "silver"),
 A("commanders", "cmdkills2k", "Hero of the Realm", "Commanders defeat 2,000 enemies in total.", 2000, c => c.life.cmdKills, { gold: 3 }, "shield"),
 A("commanders", "tokens", "Token Army", "Have your commander create 60 tokens in one battle.", 60, c => c.life.best.tokens || 0, { gold: 2 }, "banner"),
 A("commanders", "unbroken", "Unbroken", "Win a 25-wave Gauntlet without your commander ever falling.", 1, c => c.life.flags.includes("unbroken") ? 1 : 0, { gold: 4 }, "shield", "silver"),
 // Challenges: the five one-color Trials, the Onslaught Trials per battlefield, then the Feats.
 ...Object.entries(COLOR_NAMES).map(([k, n]) => A("challenges", "mono-" + k, "Mono-" + n, "Win a 25-wave Gauntlet building only " + n.toLowerCase() + " towers.", 1, c => c.p.badges["mono:" + k] ? 1 : 0, { gold: 3 }, "gem", "silver", { color: k, badge: "mono:" + k })),
 ...Object.entries(MAP_NAMES).map(([m, n], i) => A("challenges", "onslaught-" + m, "Onslaught: " + n, "Win an Onslaught Gauntlet on " + n + ".", 1, c => c.p.badges["onslaught:" + m] ? 1 : 0, { gold: 3 + (i > 1 ? 1 : 0) }, "hoof", "silver", { badge: "onslaught:" + m })),
 ...FEATS.map(f => A("challenges", "feat-" + f.id, f.name, f.text, 1, c => (c.p.feats || []).includes(f.id) ? 1 : 0, f.relic ? { relic: f.relic } : { omen: f.omen }, FEAT_ICONS[f.id] || "star", f.omen ? "gold" : "silver", { feat: f.id })),
 A("challenges", "omens3", "Doom Bringer", "Win a 25-wave Gauntlet with all three Omens on.", 1, c => c.life.flags.includes("omens") ? 1 : 0, { gold: 8, title: "Omen-Touched" }, "eye", "gold"),
 A("challenges", "hardmono", "Purist", "Win a 25-wave Gauntlet on Hard building only one color of tower.", 1, c => c.life.flags.includes("hardmono") ? 1 : 0, { relic: "lightshadow" }, "gem", "gold"),
 // Daily & Endless
 A("modes", "daily1", "Daily Ritual", "Finish a Daily Challenge.", 1, c => c.daily.days, { gold: 1 }, "sun"),
 A("modes", "daily7", "Devoted", "Finish Daily Challenges on 7 different days.", 7, c => c.daily.days, { gold: 3 }, "sun", "silver"),
 A("modes", "dailywins", "Daily Champion", "Win 10 Daily Challenges.", 10, c => c.daily.wins, { gold: 4 }, "crown", "silver"),
 A("modes", "streak", "On a Roll", "Finish the Daily Challenge 5 days in a row.", 5, c => c.daily.streak, { gold: 4 }, "hourglass", "silver"),
 A("modes", "endless40", "Siege Breaker", "Reach wave 40 in Endless Siege.", 40, c => c.life.best.endless || 0, { gold: 4 }, "tower", "silver"),
 A("modes", "frontier50", "Edge of the World", "Reach wave 50 in Endless Frontier.", 50, c => Math.max(0, ...Object.values(c.p.frontier || {})), { gold: 6, title: "Frontier Lord" }, "flag", "gold"),
 A("modes", "frontiermaps", "Frontier Scout", "Reach wave 10 in Endless Frontier on 3 battlefields.", 3, c => Object.values(c.p.frontier || {}).filter(w => w >= 10).length, { gold: 3 }, "map"),
 A("modes", "deckwins", "Campaigner", "Win 15 battles with your campaign deck.", 15, c => c.camp?.wins || 0, { gold: 4 }, "scroll", "silver"),
 A("modes", "relics5", "Relic Hoarder", "Hold 5 relics in your campaign at once.", 5, c => (c.camp?.relics || []).length, { gold: 2 }, "chest"),
 // Secrets: names and rules stay hidden until earned; the hint is all the menu shows.
 A("secrets", "closecall", "By a Thread", "Win a battle with exactly 1 fortress left.", 1, c => c.life.flags.includes("closecall") ? 1 : 0, { gold: 3 }, "heart", "silver", { secret: true, hint: "Cut it as close as you possibly can." }),
 A("secrets", "night", "Night Watch", "Clear a wave between midnight and 4 AM.", 1, c => c.life.flags.includes("night") ? 1 : 0, { gold: 2 }, "moon", "bronze", { secret: true, hint: "Some sentries only stand watch after midnight." }),
 A("secrets", "horde", "Overrun", "Have 40 troops on the field at once.", 1, c => c.life.flags.includes("horde") ? 1 : 0, { gold: 3 }, "banner", "silver", { secret: true, hint: "The road can hold more soldiers than you think." }),
 A("secrets", "rush", "Bring Them All", "Have 3 waves on the road at the same time.", 1, c => c.life.flags.includes("rush") ? 1 : 0, { gold: 2 }, "hourglass", "bronze", { secret: true, hint: "Why wait for them to come to you?" }),
 A("secrets", "rainbow", "Five-Color Fortress", "Build a tower of every color in one battle.", 1, c => c.life.flags.includes("rainbow") ? 1 : 0, { gold: 2 }, "gem", "bronze", { secret: true, hint: "All five, side by side." }),
 A("secrets", "thrifty", "Bare Bones", "Win a 25-wave Gauntlet building 8 towers or fewer.", 1, c => c.life.flags.includes("thrifty") ? 1 : 0, { gold: 5 }, "coin", "gold", { secret: true, hint: "Less can be more. Much more." }),
 A("secrets", "sold", "Buyer's Remorse", "Sell 10 towers in one battle.", 1, c => (c.life.best.sold || 0) >= 10 ? 1 : 0, { gold: 1 }, "coin", "bronze", { secret: true, hint: "Changed your mind? Again?" }),
 A("secrets", "hoard", "Dragon's Hoard", "Save up 40 Treasure in your campaign.", 1, c => (c.camp?.treasure || 0) >= 40 ? 1 : 0, { gold: 3 }, "chest", "silver", { secret: true, hint: "Spend nothing. Keep everything." })
];
export const BY_ID = Object.fromEntries(ACHIEVEMENTS.map(a => [a.id, a]));
export const TOTAL = ACHIEVEMENTS.length;
// Achievements whose reward is a relic (pool.mjs `feat` names the achievement id) and the titles they can grant.
export const relicOf = a => a.reward.relic || null;
export const TITLES = ACHIEVEMENTS.filter(a => a.reward.title).map(a => a.reward.title);

// ---- Context, progress and earning ------------------------------------------------------------------------------------
// cat: catalogue sizes from the live engine {towers, branches, spells, enemies, codex, commanders}.
// dailyBook: daily.mjs book ({days: {date: {tries, best}}}).
export function dailyStats(book, life) {
 const days = Object.entries(book?.days || {}).filter(([, d]) => d && d.tries > 0).map(([k]) => k).sort();
 let streak = 0, run = 0, prev = null;
 for (const k of days) { const t = Date.parse(k + "T12:00:00Z"); run = prev !== null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; prev = t; streak = Math.max(streak, run); }
 const wins = days.filter(k => book.days[k].best?.won).length;
 // The book keeps 60 days, so the lifetime best lives in profile.life.best too.
 if (life) { const b = life.best; b.dailyDays = Math.max(b.dailyDays || 0, days.length); b.dailyWins = Math.max(b.dailyWins || 0, wins); b.streak = Math.max(b.streak || 0, streak); return { days: b.dailyDays, wins: b.dailyWins, streak: b.streak }; }
 return { days: days.length, wins, streak };
}
export function context(p, { camp = null, dailyBook = null, cat = {} } = {}) {
 p.life = p.life && Array.isArray(p.life.flags) ? p.life : sanitizeLife(p.life);
 return { p, life: p.life, camp, daily: dailyStats(dailyBook, p.life), cat: { towers: 15, branches: 30, spells: 30, enemies: 19, codex: 64, commanders: 16, ...cat } };
}
export const goalOf = (a, ctx) => typeof a.goal === "function" ? a.goal(ctx) : a.goal;
export function status(a, ctx) {
 const goal = Math.max(1, goalOf(a, ctx)), earned = !!ctx.p.ach?.[a.id], raw = Math.max(0, Math.floor(a.value(ctx) || 0));
 const have = earned ? goal : Math.min(raw, goal);
 return { earned, have, goal, pct: have / goal, date: ctx.p.ach?.[a.id] || null, fresh: (ctx.p.achNew || []).includes(a.id) };
}
// Marks every achievement the profile now meets as earned (dated today) and new; returns the fresh ones.
export function check(p, ctx, today = new Date().toISOString().slice(0, 10)) {
 p.ach ||= {}; p.achNew ||= [];
 const fresh = ACHIEVEMENTS.filter(a => !p.ach[a.id] && a.value(ctx) >= Math.max(1, goalOf(a, ctx)));
 for (const a of fresh) { p.ach[a.id] = today; if (!p.achNew.includes(a.id)) p.achNew.push(a.id); }
 return fresh;
}
export const earnedCount = p => ACHIEVEMENTS.filter(a => p.ach?.[a.id]).length;
export const titlesFor = p => ACHIEVEMENTS.filter(a => a.reward.title && p.ach?.[a.id]).map(a => a.reward.title);
export const wornTitle = p => titlesFor(p).includes(p.title) ? p.title : null;
// Treasure the profile has been paid by achievements so far (shown in the menu header).
export const treasureEarned = p => ACHIEVEMENTS.filter(a => p.ach?.[a.id]).reduce((n, a) => n + (a.reward.gold || 0), 0);
export function seen(p, ids) { const before = (p.achNew || []).length; p.achNew = (p.achNew || []).filter(id => !ids.includes(id)); return p.achNew.length !== before; }
// Plain words for a reward, used on tiles and toasts.
export function rewardParts(a, relicName = id => id) {
 const r = a.reward, out = [];
 if (r.relic) out.push({ kind: "relic", text: "Relic: " + relicName(r.relic) });
 if (r.omen) out.push({ kind: "omen", text: "Omen: " + (OMEN_CARDS[r.omen]?.name || r.omen) });
 if (r.title) out.push({ kind: "title", text: "Title: " + r.title });
 if (r.gold) out.push({ kind: "gold", text: "◆ " + r.gold + " Treasure" });
 return out;
}
export function sanitize(p, raw) {
 p.ach = {}; p.achNew = []; p.title = null;
 if (raw?.ach && typeof raw.ach === "object") for (const [k, v] of Object.entries(raw.ach)) if (Object.hasOwn(BY_ID, k) && typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) p.ach[k] = v;
 if (Array.isArray(raw?.achNew)) p.achNew = [...new Set(raw.achNew.filter(k => typeof k === "string" && p.ach[k]))];
 if (typeof raw?.title === "string" && TITLES.includes(raw.title)) p.title = raw.title;
 p.life = sanitizeLife(raw?.life);
 return p;
}
export { BY_FEAT };
