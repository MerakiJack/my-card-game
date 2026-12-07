import { COLLECTIBLE } from '../data/cards';
import { Rng } from '../engine/rng';
import type { CardId, Rarity } from '../engine/types';

export const PACK_COST = 100;
export const PACK_SIZE = 5;
export const ODDS: [Rarity, number][] = [['L', 0.015], ['E', 0.065], ['R', 0.22], ['C', 0.7]];
export const PITY = 20; // a Legendary is guaranteed if none appeared in the previous 19 packs
export const DISENCHANT: Record<Rarity, number> = { C: 5, R: 20, E: 100, L: 400 };
export const CRAFT: Record<Rarity, number> = { C: 30, R: 80, E: 300, L: 1200 };

const BY_RARITY: Record<Rarity, CardId[]> = { C: [], R: [], E: [], L: [] };
for (const c of COLLECTIBLE) BY_RARITY[c.rarity].push(c.id);

export function rollRarity(rng: Rng): Rarity {
  let r = rng.next();
  for (const [rar, p] of ODDS) { if (r < p) return rar; r -= p; }
  return 'C';
}
const pickOf = (rng: Rng, r: Rarity): CardId => rng.pick(BY_RARITY[r]);

/** Deterministic pack: the same counter always opens the same pack. */
export function openPack(counter: number, packsSinceLegendary: number): { cards: CardId[]; rarities: Rarity[] } {
  const rng = new Rng(0x5eed1234 ^ Math.imul(counter + 1, 2654435761));
  const rar: Rarity[] = Array.from({ length: PACK_SIZE }, () => rollRarity(rng));
  if (!rar.some((r) => r !== 'C')) rar[rng.int(PACK_SIZE)] = 'R';
  if (packsSinceLegendary >= PITY - 1 && !rar.includes('L')) rar[rng.int(PACK_SIZE)] = 'L';
  return { cards: rar.map((r) => pickOf(rng, r)), rarities: rar };
}
