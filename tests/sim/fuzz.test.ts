import { describe, it, expect } from 'vitest';
import { applyAction, createGame, legalActions } from '../../src/engine/game';
import { COLLECTIBLE } from '../../src/data/cards';
import { CHAMPIONS, FACTIONS } from '../../src/data/champions';
import { STARTER_DECKS } from '../../src/data/starterDecks';
import { AiController, playGame } from '../../src/engine/ai';
import { Rng } from '../../src/engine/rng';
import { checkInvariants } from '../helpers';
import type { GameConfig } from '../../src/engine/types';

function randomConfig(rng: Rng): GameConfig {
  const side = () => {
    const f = rng.pick(FACTIONS);
    const pool = COLLECTIBLE.filter((c) => c.faction === f || c.faction === 'neutral');
    return { name: f, faction: f, skill: rng.pick(['cinder-flick', 'tend', 'undertow-gaze', 'raise-husk', 'eruption', 'regrowth', 'redact', 'tithe']), deck: Array.from({ length: 24 }, () => rng.pick(pool).id) };
  };
  return { seed: rng.int(1e9), sides: [side(), side()] };
}

describe('fuzz', () => {
  it('2000 random games never throw, always end, and keep invariants', () => {
    const rng = new Rng(12345);
    for (let g = 0; g < 2000; g++) {
      let s = createGame(randomConfig(rng));
      let n = 0;
      while (s.phase !== 'over') {
        const acts = legalActions(s);
        // bias away from endTurn so turns contain real play
        const pool = acts.length > 1 && rng.next() < 0.85 ? acts.filter((a) => a.type !== 'endTurn') : acts;
        const a = s.phase === 'mulligan' ? { type: 'mulligan' as const, replace: s.sides[s.active].hand.map((_, i) => i).filter(() => rng.next() < 0.4) } : rng.pick(pool);
        s = applyAction(s, a).state;
        if (g % 20 === 0) checkInvariants(s);
        if (++n > 6000) throw new Error('game did not end');
      }
      checkInvariants(s);
      expect(s.winner).not.toBeNull();
    }
  });
  it('same seed and actions give identical games; JSON round trip continues identically', () => {
    const cfg = (seed: number): GameConfig => ({ seed, sides: [
      { name: 'a', faction: 'tideborn', skill: CHAMPIONS.tideborn.skill, deck: STARTER_DECKS.tideborn },
      { name: 'b', faction: 'hollow', skill: CHAMPIONS.hollow.skill, deck: STARTER_DECKS.hollow }] });
    for (let seed = 1; seed <= 20; seed++) {
      const a = playGame(createGame(cfg(seed)), [new AiController('normal'), new AiController('normal')]);
      const b = playGame(JSON.parse(JSON.stringify(createGame(cfg(seed)))), [new AiController('normal'), new AiController('normal')]);
      expect(a.state).toEqual(b.state);
      expect(a.state.phase).toBe('over');
    }
  });
  it('AI of every level finishes 300 games without stalling', () => {
    const rng = new Rng(99);
    const levels = ['easy', 'normal', 'hard'] as const;
    for (let g = 0; g < 300; g++) {
      const r = playGame(createGame(randomConfig(rng)), [new AiController(levels[g % 3], 50), new AiController(levels[(g + 1) % 3], 50)]);
      expect(r.state.phase).toBe('over');
    }
  });
});
