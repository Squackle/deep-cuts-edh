// First-visit title screen: new players see the Campaign, a quick battle and the Proving Grounds first, and the other modes
// appear as they level up (presentation only; nothing is locked by this, and veterans at level 3+ see everything).
export const TITLE_REVEAL = {
 // Proving Grounds stays visible from the start: it is the safe place to try towers (and the Lab smoke test's entry).
 playGauntlet: 1, playSandbox: 1,
 playDaily: 2, openCodex: 2, openPerks: 2, resetGameProgress: 2, openTrials: 2,
 playEndless: 3
};
// Trial rules show in tips from level 3, once the player has had a level to find Achievements (where the Trials now live).
export const TRIAL_TIPS_LEVEL = 3;

export function titleRevealState(level) {
 const out = {};
 for (const [id, min] of Object.entries(TITLE_REVEAL)) out[id] = level >= min;
 return out;
}

export function applyTitleReveal(level, byId) {
 const state = titleRevealState(level);
 let hidden = 0;
 for (const [id, shown] of Object.entries(state)) {
  const el = byId(id);
  if (!el) continue;
  el.hidden = !shown;
  if (!shown) hidden++;
 }
 return hidden;
}

const REVEAL_NAMES = {playDaily: 'Daily Challenge', openCodex: 'Codex', openPerks: 'Star Upgrades', openTrials: 'Achievements', playEndless: 'Endless Siege'};
// Names of the title-screen modes that first appear at exactly this level (for the level-up banner).
export function revealedAt(level) {
 return Object.entries(TITLE_REVEAL).filter(([id, min]) => min === level && REVEAL_NAMES[id]).map(([id]) => REVEAL_NAMES[id]);
}
