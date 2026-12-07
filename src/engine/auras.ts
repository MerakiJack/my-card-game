import { getCard } from '../data/cards';
import type { CardId, GameState, Minion, Side } from './types';

// Derived values are never stored: they are recomputed from the board every time they are read.
export function effAttack(s: GameState, m: Minion, side: Side): number {
  let a = m.attack;
  for (const o of s.sides[side].board) {
    if (o.id !== m.id && !o.dead && o.health > 0) { const au = getCard(o.card).aura; if (au) a += au.attack; }
  }
  return Math.max(0, a);
}

export function cardCost(s: GameState, side: Side, card: CardId): number {
  const def = getCard(card);
  let c = def.cost;
  if (def.type === 'spell') {
    for (const o of s.sides[side].board) { const ca = getCard(o.card).costAura; if (ca && !o.dead && o.health > 0) c += ca.spells; }
  }
  return Math.max(0, c);
}
