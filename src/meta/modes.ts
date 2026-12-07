import { COLLECTIBLE, getCard } from '../data/cards';
import { CHAMPIONS, FACTIONS, type PlayFaction } from '../data/champions';
import { STARTER_DECKS } from '../data/starterDecks';
import { Rng, hashString } from '../engine/rng';
import type { AiLevel } from '../engine/ai';
import type { CardId, GameConfig, Rules, SideConfig, TriggerDef } from '../engine/types';
import { copyLimit, DECK_SIZE } from './decks';
import { rollRarity } from './packs';
import type { GauntletRun, SaveData } from './save';

const pool = (f: PlayFaction) => COLLECTIBLE.filter((c) => c.faction === f || c.faction === 'neutral');
const countOf = (cards: CardId[], id: CardId) => cards.filter((c) => c === id).length;

function rollCard(rng: Rng, f: PlayFaction, have: CardId[]): CardId {
  for (let i = 0; i < 50; i++) {
    const r = rollRarity(rng);
    const opts = pool(f).filter((c) => c.rarity === r && countOf(have, c.id) < copyLimit(c.id));
    if (opts.length) return rng.pick(opts).id;
  }
  return 'road-warden';
}

// ---------- Gauntlet ----------
export const GAUNTLET_PICKS = 12;
function makeOffers(run: Omit<GauntletRun, 'offers'>): CardId[][] {
  const rng = new Rng(run.seed + run.picks.length * 7919);
  return [0, 1, 2].map(() => { const a = rollCard(rng, run.champion, run.picks); return [a, rollCard(rng, run.champion, [...run.picks, a])]; });
}
export function startGauntlet(s: SaveData, champion: PlayFaction): SaveData {
  const base = { champion, picks: [], wins: 0, losses: 0, seed: hashString('gauntlet' + s.rngCounter + s.createdAt), done: false };
  return { ...s, rngCounter: s.rngCounter + 1, gauntlet: { ...base, offers: makeOffers(base) } };
}
export function gauntletPick(s: SaveData, index: number): SaveData {
  const g = s.gauntlet;
  if (!g || !g.offers || !g.offers[index]) return s;
  const next = { ...g, picks: [...g.picks, ...g.offers[index]] };
  return { ...s, gauntlet: { ...next, offers: next.picks.length >= DECK_SIZE ? null : makeOffers(next) } };
}
export const gauntletAi = (wins: number): AiLevel => (wins <= 1 ? 'easy' : wins <= 4 ? 'normal' : 'hard');
export function gauntletOpponent(g: GauntletRun): { side: SideConfig; ai: AiLevel } {
  const fight = g.wins + g.losses;
  const rng = new Rng(g.seed ^ Math.imul(fight + 1, 40503));
  const f = rng.pick(FACTIONS);
  const deck = STARTER_DECKS[f].slice();
  for (let i = 0; i < Math.min(10, g.wins * 2); i++) {
    const opts = pool(f).filter((c) => (c.rarity === 'R' || c.rarity === 'E') && countOf(deck, c.id) < 2);
    deck[rng.int(deck.length)] = rng.pick(opts).id;
  }
  const names = ['Wandering Duelist', 'Rival Warden', 'Sellsword Captain', 'Masked Challenger', 'Arena Veteran', 'Shard Hunter', 'Champion of the Ring'];
  return { side: { name: names[Math.min(fight, names.length - 1)], faction: f, icon: CHAMPIONS[f].icon, skill: CHAMPIONS[f].skill, deck, health: 25 }, ai: gauntletAi(g.wins) };
}
export function gauntletConfig(g: GauntletRun): { config: GameConfig; ai: AiLevel } {
  const opp = gauntletOpponent(g);
  const me: SideConfig = { name: CHAMPIONS[g.champion].name, faction: g.champion, icon: CHAMPIONS[g.champion].icon, skill: CHAMPIONS[g.champion].skill, deck: g.picks };
  return { config: { seed: g.seed + (g.wins + g.losses) * 104729 + 17, sides: [me, opp.side] }, ai: opp.ai };
}

// ---------- Daily ----------
const husk: TriggerDef = { on: 'lastBreath', do: { op: 'summon', card: 'husk' } };
export const TWISTS: { name: string; text: string; passives?: TriggerDef[]; rules?: Rules; extraAether?: number }[] = [
  { name: 'Molten Ground', text: 'At the end of every turn, all minions take 1 damage.', passives: [{ on: 'anyTurnEnd', do: { op: 'damage', amount: 1, to: 'allMinions' } }] },
  { name: 'Thick Hides', text: 'Enemy minions have +1 Health.', rules: { enterBuff: [null, { health: 1 }] } },
  { name: 'Head Start', text: 'The enemy starts with an extra Aether crystal.', extraAether: 1 },
  { name: 'Overgrowth', text: 'At the start of its turn, the enemy summons a 1/1 Sapling.', passives: [{ on: 'turnStart', do: { op: 'summon', card: 'sapling' } }] },
  { name: 'Flooded Stacks', text: 'Both sides draw an extra card each turn.', rules: { extraDraw: 1 } },
  { name: 'Banquet of Ash', text: 'Whenever a minion dies, its owner\'s champion takes 1 damage.', passives: [{ on: 'anyDeath', do: { op: 'damage', amount: 1, to: 'ownChampion' } }] },
  { name: 'Ossuary', text: 'Enemy minions have "Last Breath: Summon a 1/1 Husk."', rules: { enterBuff: [null, { extra: [husk] }] } },
  { name: 'Cold Depths', text: 'At the start of its turn, the enemy Stuns one of your minions at random.', passives: [{ on: 'turnStart', do: { op: 'stun', to: 'randomEnemyMinion' } }] },
];
export interface Daily { date: string; faction: PlayFaction; deck: CardId[]; enemy: PlayFaction; twist: (typeof TWISTS)[number]; config: GameConfig }
export function dailyChallenge(date: string): Daily {
  const rng = new Rng(hashString('daily:' + date));
  const faction = rng.pick(FACTIONS), enemy = rng.pick(FACTIONS), twist = rng.pick(TWISTS);
  const deck = STARTER_DECKS[faction].slice();
  for (let i = 0; i < 4; i++) {
    const idx = rng.int(deck.length);
    deck.splice(idx, 1);
    deck.push(rollCard(rng, faction, deck));
  }
  deck.sort((a, b) => getCard(a).cost - getCard(b).cost);
  const config: GameConfig = { seed: hashString('dailyseed:' + date), rules: twist.rules, sides: [
    { name: CHAMPIONS[faction].name, faction, icon: CHAMPIONS[faction].icon, skill: CHAMPIONS[faction].skill, deck },
    { name: 'Daily Rival', faction: enemy, icon: CHAMPIONS[enemy].icon, skill: CHAMPIONS[enemy].skill, deck: STARTER_DECKS[enemy], passives: twist.passives, extraAether: twist.extraAether },
  ] };
  return { date, faction, deck, enemy, twist, config };
}
