import { applyAction, legalActions } from './game';
import type { Action, GameState, Side } from './types';

const key = (s: GameState) => JSON.stringify([s.sides, s.rng]);

/** Depth-first search over every action sequence within the current turn. Returns the first sequence reaching `goal`. */
export function solveTurn(s: GameState, goal: (s: GameState, endedTurn: boolean) => boolean, maxNodes = 200000): Action[] | null {
  const side = s.active;
  const seen = new Set<string>();
  let nodes = 0;
  const dfs = (st: GameState, path: Action[]): Action[] | null => {
    if (goal(st, false)) return path;
    if (st.phase === 'over' || st.active !== side) return null;
    const k = key(st);
    if (seen.has(k) || ++nodes > maxNodes) return null;
    seen.add(k);
    for (const a of legalActions(st)) {
      if (a.type === 'endTurn') { if (goal(st, true)) return [...path, a]; continue; }
      const r = dfs(applyAction(st, a, { trusted: true }).state, [...path, a]);
      if (r) return r;
    }
    return null;
  };
  return dfs(s, []);
}

export function solveLethal(s: GameState, side: Side, maxNodes = 4000): Action[] | null {
  // Cheap bound: skip the search when even perfect damage could not be lethal.
  const op = s.sides[side === 0 ? 1 : 0];
  if (op.champion.lives.length) return null;
  const me = s.sides[side];
  const potential = me.board.reduce((t, m) => t + (m.attack + 3) * 2, 0) + me.aether * 3 + 2;
  if (potential < op.champion.health) return null;
  return solveTurn(s, (st) => st.winner === side, maxNodes);
}
