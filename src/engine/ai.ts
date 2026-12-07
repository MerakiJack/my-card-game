import { getCard } from '../data/cards';
import { applyAction, cloneState, effAttack, legalActions } from './game';
import { Rng } from './rng';
import { solveLethal } from './solver';
import type { Action, GameState, Minion, Side } from './types';

export type AiLevel = 'easy' | 'normal' | 'hard';
const KW: Record<string, number> = { guard: 1.5, ward: 2, venom: 2, leech: 1, veil: 1 };

function minionValue(s: GameState, m: Minion, side: Side): number {
  const a = effAttack(s, m, side);
  let v = a * 1.2 + m.health;
  for (const k of m.keywords) v += k === 'fury' ? a * 0.8 : KW[k] ?? 0;
  const def = getCard(m.card);
  if (def.aura || def.costAura || def.triggers?.some((t) => t.on !== 'deploy')) v += 1.5;
  if (m.stun > 0) v -= a * 0.5;
  return v;
}

export function evaluate(s: GameState, side: Side): number {
  const me = s.sides[side], op = s.sides[side === 0 ? 1 : 0], os = (side === 0 ? 1 : 0) as Side;
  if (s.winner != null) return s.winner === side ? 10000 : -10000;
  let v = me.champion.health - op.champion.health - op.champion.lives.reduce((t, l) => t + l.health, 0);
  if (me.champion.health <= 0) v -= 10000;
  for (const m of me.board) v += minionValue(s, m, side);
  for (const m of op.board) v -= minionValue(s, m, os);
  v += (me.hand.length - op.hand.length) * 1.5;
  v += me.maxAether * 0.6;
  return v;
}

/** A copy with hidden information scrambled: the AI never sees deck order. */
function view(s: GameState): GameState {
  const c = cloneState(s);
  const rng = new Rng((s.rng ^ 0x9e3779b9) + s.turn);
  rng.shuffle(c.sides[0].deck); rng.shuffle(c.sides[1].deck);
  return c;
}
const sim = (s: GameState, a: Action) => applyAction(s, a, { trusted: true }).state;

function greedy(s: GameState, side: Side): Action {
  const v = view(s);
  const base = evaluate(v, side);
  let best: Action = { type: 'endTurn' }, bestV = base + 0.05;
  for (const a of legalActions(v)) {
    if (a.type === 'endTurn') continue;
    const val = evaluate(sim(v, a), side);
    if (val > bestV) { bestV = val; best = a; }
  }
  // The Spare Shard has no immediate value; play it only when it unlocks a clearly better follow-up.
  const shard = v.sides[side].hand.indexOf('spare-shard');
  if (shard >= 0) {
    const v2 = sim(v, { type: 'playCard', handIndex: shard });
    let best2 = -Infinity;
    for (const a of legalActions(v2)) if (a.type !== 'endTurn') best2 = Math.max(best2, evaluate(sim(v2, a), side));
    if (best2 > bestV + 1.5 + 1) return { type: 'playCard', handIndex: shard };
  }
  return best;
}

/** Worst case for `side` if the opponent just attacks with what is on board (cards in hand stay hidden). */
function afterReply(s: GameState, side: Side): number {
  if (s.winner != null) return evaluate(s, side);
  let cur = sim(s, { type: 'endTurn' });
  const opp = (side === 0 ? 1 : 0) as Side;
  for (let i = 0; i < 12 && cur.winner == null && cur.active === opp; i++) {
    let best: Action | null = null, bestV = evaluate(cur, opp) + 0.05;
    for (const a of legalActions(cur)) {
      if (a.type !== 'attack') continue;
      const val = evaluate(sim(cur, a), opp);
      if (val > bestV) { bestV = val; best = a; }
    }
    if (!best) break;
    cur = sim(cur, best);
  }
  return evaluate(cur, side);
}

function planHard(s: GameState, side: Side, budgetMs: number): Action[] {
  const lethal = solveLethal(s, side, 1500);
  if (lethal) return lethal;
  const start = performance.now();
  const v = view(s);
  interface Node { st: GameState; path: Action[]; score: number; done: boolean }
  let beam: Node[] = [{ st: v, path: [], score: afterReply(v, side), done: false }];
  let bestDone: Node = { ...beam[0], done: true };
  for (let depth = 0; depth < 8; depth++) {
    const next: Node[] = [];
    for (const n of beam) {
      if (n.done) continue;
      for (const a of legalActions(n.st)) {
        if (a.type === 'endTurn') continue;
        const st = sim(n.st, a);
        next.push({ st, path: [...n.path, a], score: evaluate(st, side), done: st.winner != null });
      }
    }
    if (!next.length) break;
    next.sort((x, y) => y.score - x.score);
    beam = next.slice(0, 6);
    for (const n of beam.slice(0, 3)) {
      const sc = afterReply(n.st, side);
      if (sc > bestDone.score) bestDone = { ...n, score: sc, done: true };
    }
    if (performance.now() - start > budgetMs) break;
  }
  return bestDone.path;
}

/**
 * Stateful wrapper: Hard plans a whole turn once and follows the plan while it stays valid.
 * `next` always returns a legal action and forces endTurn after 40 actions in one turn.
 */
export class AiController {
  private plan: Action[] = [];
  private planTurn = -1;
  private expectHand = '';
  private count = 0;
  private countTurn = -1;
  constructor(public level: AiLevel, public budgetMs = 400) {}

  next(s: GameState): Action {
    const side = s.active;
    if (s.phase === 'mulligan') {
      const replace = s.sides[side].hand.map((c, i) => (getCard(c).cost >= 4 ? i : -1)).filter((i) => i >= 0);
      return { type: 'mulligan', replace };
    }
    if (this.countTurn !== s.turn) { this.countTurn = s.turn; this.count = 0; }
    if (++this.count > 40) return { type: 'endTurn' };
    if (this.level === 'easy') {
      const rng = new Rng((s.rng ^ 0x51ed27) + this.count * 7919);
      if (rng.next() < 0.3) {
        const opts = legalActions(s).filter((a) => a.type !== 'endTurn');
        if (opts.length) return rng.pick(opts);
      }
      return greedy(s, side);
    }
    if (this.level === 'normal') return greedy(s, side);
    const hand = s.sides[side].hand.join(',');
    if (this.planTurn !== s.turn || hand !== this.expectHand || !this.plan.length) {
      if (this.planTurn === s.turn && hand === this.expectHand && !this.plan.length) return { type: 'endTurn' };
      this.plan = planHard(s, side, this.budgetMs);
      this.planTurn = s.turn;
    }
    const a = this.plan.shift();
    if (!a) return { type: 'endTurn' };
    const legal = legalActions(s).some((l) => JSON.stringify(l) === JSON.stringify(a));
    if (!legal) { this.plan = []; this.expectHand = ''; return greedy(s, side); }
    // Predict the hand after this action; a surprise draw triggers a re-plan.
    const h = s.sides[side].hand.slice();
    if (a.type === 'playCard') h.splice(a.handIndex, 1);
    this.expectHand = h.join(',');
    return a;
  }
}

/** Plays a full game between two controllers. Used by simulations and tests. */
export function playGame(s0: GameState, ais: [AiController, AiController], maxActions = 4000): { state: GameState; actions: number } {
  let s = s0, n = 0;
  while (s.phase !== 'over' && n < maxActions) { s = applyAction(s, ais[s.active].next(s), { trusted: true }).state; n++; }
  return { state: s, actions: n };
}
