import { applyAction } from '../src/engine/game';
import { getCard } from '../src/data/cards';
import { AETHER_MAX, BOARD_MAX, HAND_MAX, type Action, type GameState } from '../src/engine/types';

export const act = (s: GameState, a: Action) => applyAction(s, a).state;
export const play = (s: GameState, card: string, target?: number) =>
  act(s, { type: 'playCard', handIndex: s.sides[s.active].hand.indexOf(card), target });

export function checkInvariants(s: GameState) {
  for (const sd of s.sides) {
    if (sd.board.length > BOARD_MAX) throw new Error('board overflow');
    if (sd.hand.length > HAND_MAX) throw new Error('hand overflow');
    if (sd.aether < 0 || sd.aether > AETHER_MAX || sd.maxAether > AETHER_MAX) throw new Error('aether out of range');
    if (sd.champion.health > sd.champion.maxHealth) throw new Error('champion overhealed');
    for (const m of sd.board) {
      if (m.health <= 0 || m.dead) throw new Error('dead minion on board: ' + m.card);
      if (m.health > m.maxHealth) throw new Error('minion overhealed');
      if (m.attack < 0) throw new Error('negative attack');
      getCard(m.card);
    }
    for (const c of [...sd.hand, ...sd.deck]) getCard(c);
  }
}
