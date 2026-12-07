import { getCard } from '../data/cards';
import type { CardId, Faction } from '../engine/types';

export const DECK_SIZE = 24;
export const copyLimit = (id: CardId) => (getCard(id).rarity === 'L' ? 1 : 2);

/** Returns a list of problems; empty means the deck is legal. `owned` is optional collection counts. */
export function validateDeck(faction: Faction, cards: CardId[], owned?: Record<CardId, number>): string[] {
  const errs: string[] = [];
  if (cards.length !== DECK_SIZE) errs.push(`Deck needs exactly ${DECK_SIZE} cards (has ${cards.length}).`);
  const counts: Record<string, number> = {};
  for (const id of cards) counts[id] = (counts[id] ?? 0) + 1;
  for (const [id, n] of Object.entries(counts)) {
    const c = getCard(id);
    if (!c.collectible) errs.push(`${c.name} is not collectible.`);
    if (c.faction !== 'neutral' && c.faction !== faction) errs.push(`${c.name} belongs to another faction.`);
    if (n > copyLimit(id)) errs.push(`Too many copies of ${c.name}.`);
    if (owned && n > (owned[id] ?? 0)) errs.push(`You do not own enough copies of ${c.name}.`);
  }
  return errs;
}
