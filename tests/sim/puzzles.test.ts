import { describe, it, expect } from 'vitest';
import { PUZZLES, puzzleGoalMet, puzzleState } from '../../src/data/puzzles';
import { solveTurn } from '../../src/engine/solver';
import { AiController } from '../../src/engine/ai';
import { applyAction } from '../../src/engine/game';

describe('trials', () => {
  it('has 12 puzzles', () => expect(PUZZLES.map((p) => p.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]));
  for (const p of PUZZLES) {
    it(`#${p.id} ${p.name} is solvable`, () => {
      const sol = solveTurn(puzzleState(p), (s, ended) => puzzleGoalMet(p, s, ended));
      expect(sol, 'no solution').not.toBeNull();
      // replay the solution through validated actions
      let s = puzzleState(p), ok = false;
      for (const a of sol!) {
        if (a.type === 'endTurn') { ok = puzzleGoalMet(p, s, true); break; }
        s = applyAction(s, a).state;
        if (puzzleGoalMet(p, s, false)) { ok = true; break; }
      }
      expect(ok).toBe(true);
    });
    if (p.tricky) it(`#${p.id} ${p.name} is not solved by the greedy line`, () => {
      let s = puzzleState(p); const ai = new AiController('normal'); let solved = false;
      for (let i = 0; i < 40; i++) {
        const a = ai.next(s);
        if (a.type === 'endTurn') { solved = puzzleGoalMet(p, s, true); break; }
        s = applyAction(s, a).state;
        if (puzzleGoalMet(p, s, false)) { solved = true; break; }
      }
      expect(solved).toBe(false);
    });
  }
});
