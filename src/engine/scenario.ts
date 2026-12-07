import { getCard } from '../data/cards';
import { CHAMPIONS } from '../data/champions';
import type { CardId, Faction, GameState, Keyword, Minion, Rules, SideState } from './types';

export interface ScenarioMinion { card: CardId; attack?: number; health?: number; keywords?: Keyword[]; fresh?: boolean; stun?: number }
export interface ScenarioSide {
  name?: string; faction?: Exclude<Faction, 'neutral'>; skill?: string; health?: number; maxHealth?: number; aether?: number;
  hand?: CardId[]; deck?: CardId[]; board?: (CardId | ScenarioMinion)[];
}

/** Builds a mid-game state directly: player to act, no mulligan. Used by puzzles and tests. */
export function buildScenario(p: ScenarioSide, e: ScenarioSide, opts: { puzzle?: boolean; seed?: number; rules?: Rules } = {}): GameState {
  let nextId = 10;
  const side = (c: ScenarioSide): SideState => {
    const faction = c.faction ?? 'emberkin';
    const ch = CHAMPIONS[faction];
    const board: Minion[] = (c.board ?? []).map((b) => {
      const sm = typeof b === 'string' ? { card: b } : b;
      const def = getCard(sm.card);
      const health = sm.health ?? def.health ?? 1;
      return {
        id: nextId++, card: sm.card, attack: sm.attack ?? def.attack ?? 0, health, maxHealth: Math.max(health, def.health ?? 1),
        keywords: (sm.keywords ?? def.keywords ?? []).slice(), stun: sm.stun ?? 0, attacksMade: 0, fresh: sm.fresh ?? false,
      };
    });
    const hp = c.health ?? 25;
    return {
      champion: { name: c.name ?? ch.name, faction, icon: ch.icon, health: hp, maxHealth: c.maxHealth ?? Math.max(hp, 25), skill: c.skill ?? ch.skill, skillUsed: false, passives: [], lives: [] },
      deck: (c.deck ?? []).slice(), hand: (c.hand ?? []).slice(), board, aether: c.aether ?? 10, maxAether: c.aether ?? 10, fatigue: 0,
    };
  };
  const sides: [SideState, SideState] = [side(p), side(e)];
  return {
    sides, active: 0, first: 0, turn: 1, phase: 'play', mulliganDone: [true, true], winner: null,
    rng: opts.seed ?? 1, nextId, rules: { ...(opts.rules ?? {}), ...(opts.puzzle ? { puzzle: true } : {}) },
  };
}
