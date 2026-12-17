// Plain rules text for every creature: what it does in a fight, with the real
// numbers for its star level. Built from the same data simulate() reads, so the
// text can't drift from the rules. Pure: no DOM.
import { BALANCE, TRAIT_TABLE } from './roster.mjs';
import { synergiesOf } from './commanders.mjs';
import { reachOf, stepTicks } from './simulate.mjs';
import { ARCHETYPES, archetypesOf, comboLine, comboPartners } from './combos.mjs';

const KEYWORDS = {
  flying: { name: 'Flying', text: 'Moves fast and goes for the enemy back row. Only fliers can block it.' },
  unblockable: { name: "Can't be blocked", text: 'Goes straight for the enemy back row.' },
  lifelink: { name: 'Lifelink', text: 'Heals itself for the damage it deals.' },
  deathtouch: { name: 'Deathtouch', text: 'An enemy it damages that drops to ' + Math.round(BALANCE.deathtouchThreshold * 100) + '% life or less is destroyed.' },
  haste: { name: 'Haste', text: 'Walks faster and attacks sooner.' },
  first_strike: { name: 'First strike', text: 'Its first attack comes right away.' },
  vigilance: { name: 'Vigilance', text: null },
  protection: { name: 'Protection', text: 'Takes half damage from Dragons and Demons.' },
};
const ORDER = ['flying', 'unblockable', 'first_strike', 'haste', 'vigilance', 'deathtouch', 'lifelink', 'protection'];

const beats = n => n + (n === 1 ? ' beat' : ' beats');
const who = target => target === 'all' ? 'each enemy' : target === 'weakest' ? 'the enemy with the least life' : target === 'strongest' ? 'the enemy with the most attack' : 'the nearest enemy';
// Persist: Kitchen Finks and Murderous Redcap come back once and use their ability again.
const persist = ability => ability.persist ? ' The first time it would die, it returns with ' + Math.round(ability.persist * 100) + '% of its life and uses this again.' : '';

// How often a repeating ability fires (its cooldown, before any speed-ups).
function every(ability) {
  return ability.cooldown ? ', then again every ' + beats(ability.cooldown) : '';
}

// The ability as one sentence, or null for creatures with only keywords.
function abilityLine(card, star) {
  const ability = card.ability || {};
  const n = (ability.amount || 0) * star;
  switch (ability.kind) {
    case 'enter_ping': return { short: ability.target === 'all' ? n + ' to all enemies' : n + ' dmg to ' + (ability.target === 'strongest' ? 'strongest' : 'weakest'), text: 'At the start of the fight' + every(ability) + ': deals ' + n + ' damage to ' + who(ability.target) + '.' + persist(ability) };
    case 'enter_stun': {
      const length = ability.ticks + star - 1;
      return { short: 'Stops an enemy', text: 'At the start of the fight' + every(ability) + ': takes ' + who(ability.target) + ' out of the fight for ' + beats(length) + '.' };
    }
    case 'enter_shield':
      if (ability.target === 'escort') return {
        short: 'Escort +' + n + ' shield',
        text: 'At the start of combat' + every(ability) + ', Ornithopter gives ' + n +
          ' shield to your other creature with the most attack. Alone, it shields itself. With Niv-Mizzet, each cast triggers Spark.',
      };
      return ability.target === 'self'
      ? { short: 'Shield ' + n, text: 'At the start of the fight: gets a shield that blocks ' + n + ' damage.' }
      : { short: 'Shields an ally', text: 'At the start of the fight' + every(ability) + ': gives your creature with the least life a shield that blocks ' + n + ' damage.' };
    case 'enter_heal': {
      const leave = ability.onLeave ? ' When it dies: heals each of your creatures ' + ability.onLeave * star + ' more.' : '';
      return { short: '+' + n + ' life to allies', text: 'At the start of the fight: each of your creatures gets +' + n + ' life.' + leave + persist(ability) };
    }
    case 'enter_drain': {
      const target = ability.target === 'all' ? 'each enemy' : 'the enemy with the least life';
      if (ability.mode === 'devotion') {
        return { short: 'Drains all enemies', text: 'At the start of the fight: drains ' + target + ' for ' + n + ' damage, plus ' + (ability.perBlack || 1) * star + ' for each black creature you field, and heals itself that much.' };
      }
      return { short: 'Drains all enemies', text: 'At the start of the fight: drains ' + n + ' life from ' + target + ' and heals itself that much.' };
    }
    case 'enter_buff': return ability.target === 'all'
      ? { short: 'Stampede', text: 'At the start of the fight: each of your creatures gets +' + n + ' attack for each creature you field.' }
      : { short: '+' + n + ' attack to ally', text: 'At the start of the fight: another random creature of yours gets +' + n + ' attack.' };
    case 'enter_slay': {
      const percent = ability.percent[star - 1];
      return { short: 'Hunts the strongest', text: 'At the start of the fight: the enemy with the most attack takes damage equal to ' + percent + '% of its own life.' };
    }
    case 'grow': return { short: '+' + n + ' per attack', text: 'Each time it attacks: gets +' + n + ' attack, up to ' + ability.max + ' times a fight.' };
    case 'tax': return { short: 'Delays enemy spell', text: 'At the start of the fight: the enemy commander\'s next spell comes ' + beats(n) + ' later.' };
    case 'counter': {
      const count = ability.amount + (star === 3 ? 1 : 0);
      return { short: 'Counters a spell', text: 'Counters the enemy commander\'s first ' + (count === 1 ? 'spell' : count + ' spells') + ' each fight.' };
    }
    case 'artifact_buff': return { short: 'Grows artifacts', text: 'At the start of the fight' + every(ability) + ': each of your artifact creatures and equipped creatures gets +' + n + ' attack and +' + ability.life * star + ' life.' };
    case 'gear_shield': return { short: 'Shields equipped', text: 'At the start of the fight: each of your equipped creatures gets a shield that blocks ' + n + ' damage. With no equipment, your creature with the least life gets it.' };
    case 'treasure_death': return { short: '+' + ability.amount + ' mana on death', text: 'When it dies: you get ' + ability.amount + ' more mana next round.' };
    case 'regrowth': return { short: 'Returns an ally', text: 'The first time another of your creatures dies, it returns to the fight with ' + Math.round(ability.restore * 100) + '% of its life.' };
    case 'spawn_on_cast': return { short: '1/1 per spell', text: 'Each time your commander casts a spell: makes a 1/1 Elemental, up to ' + (ability.max + star) + ' a fight.' };
    case 'foe_death_token': return { short: 'Zombies from kills', text: 'Each time an enemy creature dies: makes a 2/2 Zombie, up to ' + (ability.max + star) + ' a fight.' };
    case 'death_split': return { short: 'Splits on death', text: 'When it dies: leaves two 3/3 Wurms, one with deathtouch and one with lifelink.' };
    case 'enter_haste': return { short: 'Allies attack faster', text: 'At the start of the fight: each of your creatures attacks ' + beats(n) + ' faster for the whole fight.' };
    case 'exalted': return { short: 'Breaks shields', text: 'At the start of the fight: destroys the biggest enemy shield. If it is your only creature, it also gets +' + n + ' attack.' };
    case 'stun_fliers': return { short: 'Grounds fliers', text: 'At the start of the fight: deals ' + n + ' damage to each enemy flier and stops them for ' + beats(ability.ticks) + '.' };
    case 'on_death_ping': return { short: n + ' dmg per death', text: 'Whenever any creature dies: deals ' + n + ' damage to a random enemy.' };
    case 'attack_ping': return { short: '+' + n + ' per ally hit', text: 'Whenever one of your creatures attacks: deals ' + n + ' extra damage to the same enemy.' };
    case 'draw_attack': return { short: 'Punishes spells', text: 'Whenever the enemy uses an ability or spell: this creature\'s next attack comes ' + beats(ability.amount) + ' sooner.' };
    case 'survive_once': return { short: 'Survives once', text: 'The first time it would die, it survives with 1 life instead.' };
    default: return null;
  }
}

// { role, short, lines: [{ name, text }] } for a card at a star level.
// `short` fits on a shop card: the ability, else the most important keyword.
export function describeCard(card, star = 1, others = []) {
  const reach = reachOf(card);
  const flier = card.keywords.includes('flying');
  const role = card.ability?.target === 'escort' ? 'Flying support · Equipment and buffs can raise its zero attack' : reach > 1 ? (flier ? 'Ranged flier' : 'Ranged') + ': attacks from ' + reach + ' tiles away' : flier ? 'Melee flier' : 'Melee: walks up to fight';
  const lines = [];
  const ability = abilityLine(card, star);
  if (ability) lines.push({ name: 'Ability', text: ability.text });
  if (card.counters) lines.push({ name: 'Counters', text: 'Printed 0/0: enters with ' + card.counters + ' +1/+1 counter' + (card.counters === 1 ? '' : 's') + ', so it fights as a ' + (card.power + card.counters) + '/' + (card.toughness + card.counters) + '.' });
  for (const word of ORDER) {
    if (!card.keywords.includes(word)) continue;
    const info = KEYWORDS[word];
    const text = word === 'vigilance' ? 'Starts each fight with a shield that blocks ' + BALANCE.vigilanceShield * star + ' damage.' : info.text;
    lines.push({ name: info.name, text });
  }
  if (!lines.length) lines.push({ name: 'Vanilla', text: 'No special ability: a plain fighter. Good value for its cost.' });
  const combo = comboText(card, star);
  if (combo) lines.push({ name: 'Combo', text: combo });
  // Connections with the creatures a player already has (board and bench).
  if (others.length) {
    const partners = comboPartners(card, others);
    if (partners.length) lines.push({ name: 'Connects', text: 'Combos with your ' + listNames(partners.map(entry => entry.name)) + '.' });
  }
  lines.push({ name: 'Synergy', text: synergyText(card) });
  const firstWord = ORDER.find(word => card.keywords.includes(word));
  const short = ability ? ability.short : firstWord ? KEYWORDS[firstWord].name : 'Plain fighter';
  const pace = stepTicks(card);
  return { role, short, pace, lines };
}

// The combo archetypes a creature belongs to, then what its combo does.
export function comboText(card, star = 1) {
  const line = comboLine(card, star);
  if (!line) return null;
  const names = archetypesOf(card).map(id => ARCHETYPES[id].name);
  return names.join(' · ') + '. ' + line;
}
function listNames(names) {
  const unique = [...new Set(names)].slice(0, 4);
  return unique.length > 1 ? unique.slice(0, -1).join(', ') + ' and ' + unique.at(-1) : unique[0];
}

// The extras a creature brings beyond its own job: the commanders whose plan it
// feeds and the color tiers it counts toward.
export function synergyText(card) {
  const short = name => name.replace(/^The /, '').split(',')[0];
  const parts = synergiesOf(card).map(row => short(row.name) + ': ' + row.text);
  const colors = card.colors.map(color => TRAIT_TABLE[color].name);
  parts.push(colors.length ? 'Counts toward ' + colors.join(' and ') + ' for color tiers and bonds.' : 'Colorless: fits any board without changing its bond.');
  return parts.join(' ');
}

// The same rules as one paragraph, for screen readers and tooltips.
export function cardSentence(card, star = 1) {
  const info = describeCard(card, star);
  return info.role + '. ' + info.lines.map(line => (line.name === 'Ability' || line.name === 'Vanilla' ? '' : line.name + ': ') + line.text).join(' ');
}
