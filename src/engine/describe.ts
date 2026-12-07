import { getCard } from '../data/cards';
import type { CardDef, Effect, Keyword, Selector, SkillDef, TargetRule, Trigger, TriggerDef } from './types';

export const KEYWORD_NAME: Record<Keyword, string> = { guard: 'Guard', swift: 'Swift', blitz: 'Blitz', ward: 'Ward', venom: 'Venom', leech: 'Leech', veil: 'Veil', fury: 'Fury' };
export const KEYWORD_HELP: Record<Keyword | 'stun' | 'deploy' | 'lastBreath', string> = {
  guard: 'Guard — enemies must attack this minion first.',
  swift: 'Swift — may attack enemy minions on the turn it enters play.',
  blitz: 'Blitz — may attack anything on the turn it enters play.',
  ward: 'Ward — the first time this would take damage, prevent it.',
  venom: 'Venom — destroys any minion it damages in combat.',
  leech: 'Leech — combat damage it deals also heals your champion.',
  veil: 'Veil — enemies cannot target it until it attacks.',
  fury: 'Fury — may attack twice each turn.',
  stun: 'Stun — a stunned minion cannot attack through its owner\'s next turn.',
  deploy: 'Deploy — happens when played from your hand.',
  lastBreath: 'Last Breath — happens when this minion dies.',
};
const NUM = ['zero', 'a', 'two', 'three', 'four', 'five', 'six'];
const RULE: Record<TargetRule, string> = {
  any: 'any target', minion: 'a minion', enemyMinion: 'an enemy minion', friendlyMinion: 'a friendly minion',
  otherFriendlyMinion: 'another friendly minion', enemyMinionAttack5Plus: 'an enemy minion with 5 or more Attack',
};
const SEL: Record<Exclude<Selector, 'target'>, string> = {
  self: 'this minion', ownChampion: 'your champion', enemyChampion: 'the enemy champion',
  allEnemyMinions: 'all enemy minions', allFriendlyMinions: 'your minions', otherFriendlyMinions: 'your other minions',
  allMinions: 'all minions', allOtherMinions: 'all other minions', allEnemies: 'all enemies',
  allFriendlyCharacters: 'all friendly characters', randomEnemy: 'a random enemy', randomEnemyMinion: 'a random enemy minion',
  randomFriendlyMinion: 'a random friendly minion', randomOtherFriendlyMinion: 'a random other friendly minion',
  stunnedEnemyMinions: 'all Stunned enemy minions', lowestCostEnemyMinion: 'the lowest-cost enemy minion',
  weakestFriendlyMinion: 'your weakest minion', leftmostEnemyMinion: 'the leftmost enemy minion',
};
interface D { rule?: TargetRule; named: boolean }
const stats = (a?: number, h?: number) => (a && h ? `+${a}/+${h}` : a ? `+${a} Attack` : `+${h} Health`);
function sel(s: Selector, d: D): string {
  if (s !== 'target') return SEL[s];
  if (d.named) return 'it';
  d.named = true;
  return RULE[d.rule ?? 'any'];
}
function tokenDesc(id: string, count: number): string {
  const c = getCard(id);
  const kw = (c.keywords ?? []).map((k) => KEYWORD_NAME[k]).join(', ');
  const plural = count > 1 && !/k$/.test(c.name) ? c.name + 's' : c.name;
  return `${c.attack}/${c.health} ${plural}${kw ? ' with ' + kw : ''}`;
}
function eff(e: Effect, d: D): string {
  switch (e.op) {
    case 'damage': return `Deal ${e.amount} damage to ${sel(e.to, d)}.`;
    case 'heal': return `Restore ${e.amount} health to ${sel(e.to, d)}.`;
    case 'draw': return (e.who === 'both' ? 'Both players draw ' : e.who === 'opponent' ? 'Your opponent draws ' : 'Draw ') + (e.count === 1 ? 'a card.' : `${e.count} cards.`);
    case 'summon': return `Summon ${NUM[e.count ?? 1]} ${tokenDesc(e.card, e.count ?? 1)}${e.side === 'opponent' ? ' for your opponent' : ''}.`;
    case 'fillBoard': return `Fill your board with ${tokenDesc(e.card, 2)}.`;
    case 'buff': return e.to === 'self' ? `Gain ${stats(e.attack, e.health)}.` : `Give ${sel(e.to, d)} ${stats(e.attack, e.health)}.`;
    case 'grant': return `Give ${sel(e.to, d)} ${KEYWORD_NAME[e.keyword]}.`;
    case 'stun': return `Stun ${sel(e.to, d)}.`;
    case 'destroy': return `Destroy ${sel(e.to, d)}.`;
    case 'bounce': return `Return ${sel(e.to, d)} to its owner's hand.`;
    case 'gainAether': return e.kind === 'max' ? 'Gain an empty Aether crystal.' : `Gain ${e.amount} Aether this turn only.`;
    case 'addCard': return e.card === 'randomCollectible' ? `Add ${e.count ?? 1} random collectible cards to your hand.` : `Add ${getCard(e.card).name} to your hand.`;
    case 'sequence': return e.effects.map((x) => eff(x, d)).join(' ');
    case 'ifTargetDied': return 'If it dies, ' + lower(eff(e.then, d));
  }
}
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const PREFIX: Record<Trigger, string> = {
  deploy: 'Deploy: ', cast: '', lastBreath: 'Last Breath: ', turnStart: 'Start of your turn: ', turnEnd: 'End of your turn: ',
  anyTurnEnd: 'End of every turn: ', spellCast: 'Whenever you cast a spell, ', friendlyDeath: 'Whenever another friendly minion dies, ',
  anyDeath: 'Whenever a minion dies, ', survivedDamage: 'Whenever this survives damage, ',
};
export function describeTrigger(t: TriggerDef, rule?: TargetRule): string {
  const body = eff(t.do, { rule, named: false });
  const p = PREFIX[t.on];
  return p + (p.endsWith(', ') ? lower(body) : body);
}
/** Rules text is generated from card data, so text and behaviour cannot drift apart. */
export function describe(c: CardDef): string {
  const parts: string[] = [];
  if (c.keywords?.length) parts.push(c.keywords.map((k) => KEYWORD_NAME[k]).join(', ') + (c.triggers?.length || c.aura || c.costAura ? '.' : ''));
  for (const t of c.triggers ?? []) parts.push(describeTrigger(t, c.target));
  if (c.aura) parts.push(`Your other minions have +${c.aura.attack} Attack.`);
  if (c.costAura) parts.push(`Your spells cost ${-c.costAura.spells} less.`);
  return parts.join(' ');
}
export function describeSkill(s: SkillDef): string { return eff(s.effect, { rule: s.target, named: false }); }
