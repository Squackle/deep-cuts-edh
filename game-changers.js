// Official Commander Game Changers, from Wizards' Commander Brackets Beta Update of December 14, 2026:
// https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026
// Added that day: Griselbrand, Sylvan Primordial, Entomb, Demonic Consultation, Tainted Pact,
// Displacer Kitten, Mana Drain, Mox Opal, Mox Amber, Gemstone Caverns.
// Removed that day: Biorhythm, Coalition Victory, Consecrated Sphinx, Panoptic Mirror.
// "fastMana" is Wizards' Permanent Fast Mana category, which Brackets 3 and 4 limit separately.
export const GAME_CHANGERS_AS_OF="2026-12-14";
export const GAME_CHANGERS_SOURCE="https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026";
export const GAME_CHANGER_CATEGORIES={
 disruption:["Aura Shards","Braids, Cabal Minion","Cyclonic Rift","Drannith Magistrate","Farewell","Fierce Guardianship","Force of Will","Glacial Chasm","Grand Arbiter Augustin IV","Humility","Narset, Parter of Veils","Notion Thief","Opposition Agent","Orcish Bowmasters","Teferi's Protection","Tergrid, God of Fright","The Tabernacle at Pendrell Vale"],
 tutors:["Crop Rotation","Demonic Consultation","Demonic Tutor","Enlightened Tutor","Entomb","Gamble","Gifts Ungiven","Imperial Seal","Intuition","Mystical Tutor","Natural Order","Survival of the Fittest","Tainted Pact","Vampiric Tutor","Worldly Tutor"],
 resources:["Bolas's Citadel","Field of the Dead","Griselbrand","Jeska's Will","Mana Drain","Necropotence","Rhystic Study","Seedborn Muse","Smothering Tithe","Sylvan Primordial","The One Ring"],
 fastMana:["Ancient Tomb","Chrome Mox","Gaea's Cradle","Gemstone Caverns","Grim Monolith","Lion's Eye Diamond","Mana Vault","Mishra's Workshop","Mox Amber","Mox Diamond","Mox Opal","Serra's Sanctum"],
 combo:["Ad Nauseam","Displacer Kitten","Thassa's Oracle","Underworld Breach"]
};
export const GAME_CHANGER_NAMES=Object.values(GAME_CHANGER_CATEGORIES).flat();
const key=s=>String(s||"").toLowerCase().normalize("NFKC").replace(/[^a-z0-9]/g,"");
const byKey=new Map(Object.entries(GAME_CHANGER_CATEGORIES).flatMap(([category,names])=>names.map(name=>[key(name),{name,category}])));
// Matches the front face of a double-faced card too ("Name // Back").
export function gameChangerInfo(name){return byKey.get(key(String(name||"").split(" // ")[0]))||null}
