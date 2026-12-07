import { COLLECTIBLE, getCard } from '../data/cards';
import { FACTIONS } from '../data/champions';
import { CRAFT, DISENCHANT, PACK_COST, openPack } from './packs';
import { copyLimit } from './decks';
import type { CardId } from '../engine/types';
import type { SaveData } from './save';

export interface PackResult { cards: { id: CardId; isNew: boolean; shards: number }[] }

/** Adds cards; copies beyond the deck limit convert to shards automatically. */
export function addCards(s: SaveData, ids: CardId[]): { save: SaveData; result: PackResult } {
  const collection = { ...s.collection };
  let shards = s.shards;
  const cards = ids.map((id) => {
    const have = collection[id] ?? 0;
    if (have >= copyLimit(id)) { const v = DISENCHANT[getCard(id).rarity]; shards += v; return { id, isNew: false, shards: v }; }
    collection[id] = have + 1;
    return { id, isNew: have === 0, shards: 0 };
  });
  return { save: checkCollection({ ...s, collection, shards }), result: { cards } };
}

/** Opens one pack without charging gold (rewards). */
export function grantPack(s: SaveData): { save: SaveData; result: PackResult } {
  const p = openPack(s.rngCounter, s.stats.packsSinceLegendary);
  const gotL = p.rarities.includes('L');
  const base: SaveData = {
    ...s, rngCounter: s.rngCounter + 1,
    stats: { ...s.stats, packsOpened: s.stats.packsOpened + 1, packsSinceLegendary: gotL ? 0 : s.stats.packsSinceLegendary + 1 },
    achievements: { ...s.achievements, packs20: Math.max(s.achievements.packs20 ?? 0, s.stats.packsOpened + 1) },
  };
  return addCards(base, p.cards);
}
export function buyPack(s: SaveData): { save: SaveData; result: PackResult } | null {
  if (s.gold < PACK_COST) return null;
  return grantPack({ ...s, gold: s.gold - PACK_COST });
}
export function craft(s: SaveData, id: CardId): SaveData | null {
  const c = getCard(id), cost = CRAFT[c.rarity];
  if (!c.collectible || s.shards < cost || (s.collection[id] ?? 0) >= copyLimit(id)) return null;
  return checkCollection({ ...s, shards: s.shards - cost, collection: { ...s.collection, [id]: (s.collection[id] ?? 0) + 1 } });
}
export function disenchant(s: SaveData, id: CardId): SaveData | null {
  const have = s.collection[id] ?? 0;
  if (have <= 0) return null;
  const collection = { ...s.collection, [id]: have - 1 };
  // Remove the card from custom decks that no longer have enough copies.
  const decks = s.decks.map((d) => {
    if (d.starter) return d;
    let n = d.cards.filter((c) => c === id).length;
    if (n <= have - 1) return d;
    const cards = d.cards.filter((c) => (c === id && n > have - 1 ? (n--, false) : true));
    return { ...d, cards };
  });
  return { ...s, shards: s.shards + DISENCHANT[getCard(id).rarity], collection, decks };
}

function checkCollection(s: SaveData): SaveData {
  const a = { ...s.achievements };
  const owns = (id: string) => (s.collection[id] ?? 0) > 0;
  if (COLLECTIBLE.filter((c) => c.rarity === 'C').every((c) => owns(c.id))) a.commons = 1;
  if (FACTIONS.some((f) => COLLECTIBLE.filter((c) => c.faction === f).every((c) => owns(c.id)))) a.fullFaction = 1;
  return { ...s, achievements: a };
}
