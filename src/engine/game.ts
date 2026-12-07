import { getCard } from '../data/cards';
import { SKILLS } from '../data/champions';
import { Rng } from './rng';
import { cardCost, effAttack } from './auras';
import {
  champId, cloneState, damage, deathPhase, drawCard, findMinion, isChamp, other, queueTrig, settle, snap, summon,
  triggersOf, validTargets, type W,
} from './effects';
import {
  AETHER_MAX, BOARD_MAX,
  type Action, type EntityId, type GameConfig, type GameEvent, type GameState, type Minion, type Side, type SideState,
} from './types';

export { cloneState, findMinion, champId, validTargets } from './effects';
export { effAttack, cardCost } from './auras';

const SPARE = 'spare-shard';
/** Spare Shards given to the side that goes second (tuned by the balance simulation). */
export const SPARE_COUNT = 2;

function mkW(s: GameState, snaps = false): W { return { s, ev: [], q: [], snaps, n: 0 }; }

export function createGame(config: GameConfig): GameState {
  const rng = new Rng(config.seed);
  const mkSide = (i: Side): SideState => {
    const c = config.sides[i];
    const deck = c.deck.slice();
    if (!config.noShuffle) rng.shuffle(deck);
    const hp = c.health ?? 25;
    return {
      champion: {
        name: c.name, faction: c.faction, icon: c.icon ?? '', health: hp, maxHealth: hp, skill: c.skill, skillUsed: false,
        passives: c.passives ?? [], lives: (c.lives ?? []).slice(),
      },
      deck, hand: [], board: [], aether: 0, maxAether: c.extraAether ?? 0, fatigue: 0,
    };
  };
  const sides: [SideState, SideState] = [mkSide(0), mkSide(1)];
  const first: Side = config.firstSide ?? (rng.int(2) as Side);
  const s: GameState = {
    sides, active: 0, first, turn: 0, phase: 'mulligan', mulliganDone: [false, false], winner: null,
    rng: rng.state, nextId: 10, rules: config.rules ?? {},
  };
  const w = mkW(s);
  for (const i of [0, 1] as Side[]) {
    const n = i === first ? 3 : 4;
    for (let k = 0; k < n && sides[i].deck.length; k++) sides[i].hand.push(sides[i].deck.shift()!);
    for (const card of config.sides[i].startBoard ?? []) summon(w, i, card, undefined, false);
  }
  if (config.skipMulligan) beginPlay(w);
  return s;
}

function beginPlay(w: W) {
  const s = w.s;
  s.mulliganDone = [true, true];
  for (let i = 0; i < SPARE_COUNT; i++) s.sides[other(s.first)].hand.push(SPARE);
  s.phase = 'play';
  s.active = s.first;
  startTurn(w);
}

function startTurn(w: W) {
  const s = w.s, side = s.active, sd = s.sides[side];
  s.turn++;
  sd.maxAether = Math.min(AETHER_MAX, sd.maxAether + 1);
  sd.aether = sd.maxAether;
  sd.champion.skillUsed = false;
  for (const m of sd.board) { m.attacksMade = 0; m.fresh = false; }
  w.ev.push({ t: 'turn', side, turn: s.turn });
  if (s.turn >= 80) { // turn cap: guarantees termination
    const dmg = 5 * 2 ** Math.min(20, s.turn - 80);
    damage(w, 1, dmg); damage(w, 2, dmg);
  }
  for (let i = 0; i < 1 + (s.rules.puzzle ? 0 : s.rules.extraDraw ?? 0); i++) drawCard(w, side);
  for (const m of sd.board) queueTrig(w, triggersOf(m, 'turnStart'), { side, source: m.id });
  queueTrig(w, sd.champion.passives.filter((p) => p.on === 'turnStart'), { side });
  snap(w);
  settle(w);
}

function endTurn(w: W) {
  const s = w.s, side = s.active, sd = s.sides[side];
  for (const m of sd.board) queueTrig(w, triggersOf(m, 'turnEnd'), { side, source: m.id });
  queueTrig(w, sd.champion.passives.filter((p) => p.on === 'turnEnd'), { side });
  for (const o of [side, other(side)]) queueTrig(w, s.sides[o].champion.passives.filter((p) => p.on === 'anyTurnEnd'), { side: o });
  settle(w);
  if (s.phase === 'over') return;
  for (const m of sd.board) if (m.stun > 0) m.stun--;
  s.active = other(side);
  startTurn(w);
}

export function canAttack(s: GameState, m: Minion, side: Side): boolean {
  if (m.dead || m.stun > 0 || effAttack(s, m, side) <= 0) return false;
  if (m.attacksMade >= (m.keywords.includes('fury') ? 2 : 1)) return false;
  if (m.fresh && !m.keywords.includes('blitz') && !m.keywords.includes('swift')) return false;
  return true;
}

export function attackTargets(s: GameState, m: Minion, side: Side): EntityId[] {
  const foes = s.sides[other(side)].board.filter((o) => !o.dead && !o.keywords.includes('veil'));
  const guards = foes.filter((o) => o.keywords.includes('guard'));
  if (guards.length) return guards.map((o) => o.id);
  const out = foes.map((o) => o.id);
  if (!(m.fresh && !m.keywords.includes('blitz'))) out.unshift(champId(other(side)));
  return out;
}

export function legalActions(s: GameState): Action[] {
  if (s.phase === 'over') return [];
  if (s.phase === 'mulligan') return [{ type: 'mulligan', replace: [] }];
  const side = s.active, sd = s.sides[side];
  const out: Action[] = [];
  const seen = new Set<string>();
  sd.hand.forEach((card, handIndex) => {
    if (seen.has(card)) return; // identical cards produce identical actions
    const def = getCard(card);
    if (cardCost(s, side, card) > sd.aether) return;
    if (def.type === 'minion') {
      if (sd.board.length >= BOARD_MAX) return;
      const ts = def.target ? validTargets(s, side, def.target) : [];
      if (ts.length) for (const target of ts) out.push({ type: 'playCard', handIndex, target });
      else out.push({ type: 'playCard', handIndex });
    } else if (def.target) {
      for (const target of validTargets(s, side, def.target)) out.push({ type: 'playCard', handIndex, target });
    } else out.push({ type: 'playCard', handIndex });
    seen.add(card);
  });
  for (const m of sd.board) {
    if (canAttack(s, m, side)) for (const target of attackTargets(s, m, side)) out.push({ type: 'attack', attacker: m.id, target });
  }
  const sk = SKILLS[sd.champion.skill];
  if (sk && !sd.champion.skillUsed && sd.aether >= sk.cost) {
    const ok = sk.needs === 'friendlyMinion' ? sd.board.length > 0 : sk.needs === 'enemyMinion' ? s.sides[other(side)].board.length > 0 : true;
    if (ok) {
      if (sk.target) for (const target of validTargets(s, side, sk.target)) out.push({ type: 'skill', target });
      else out.push({ type: 'skill' });
    }
  }
  out.push({ type: 'endTurn' });
  return out;
}

/** True when `a` is legal. Hand cards are compared by card id so any copy of a card may be played. */
export function isLegal(s: GameState, a: Action): boolean {
  if (s.phase === 'over') return false;
  if (s.phase === 'mulligan') {
    if (a.type !== 'mulligan') return false;
    const n = s.sides[s.active].hand.length;
    return a.replace.every((i) => Number.isInteger(i) && i >= 0 && i < n) && new Set(a.replace).size === a.replace.length;
  }
  if (a.type === 'mulligan') return false;
  if (a.type === 'playCard') {
    const card = s.sides[s.active].hand[a.handIndex];
    if (card == null) return false;
    return legalActions(s).some((l) => l.type === 'playCard' && s.sides[s.active].hand[l.handIndex] === card && l.target === a.target);
  }
  return legalActions(s).some((l) => l.type === a.type
    && (l as { target?: EntityId }).target === (a as { target?: EntityId }).target
    && (l as { attacker?: EntityId }).attacker === (a as { attacker?: EntityId }).attacker);
}

export interface ApplyOpts { snapshots?: boolean; trusted?: boolean }

export function applyAction(s0: GameState, a: Action, opts: ApplyOpts = {}): { state: GameState; events: GameEvent[] } {
  if (!opts.trusted && !isLegal(s0, a)) throw new Error('Illegal action: ' + JSON.stringify(a));
  const s = cloneState(s0);
  const w = mkW(s, !!opts.snapshots);
  const side = s.active, sd = s.sides[side];
  switch (a.type) {
    case 'mulligan': {
      const rng = new Rng(s.rng);
      const back: string[] = [];
      for (const i of a.replace.slice().sort((x, y) => x - y)) {
        if (!sd.deck.length) break;
        back.push(sd.hand[i]);
        sd.hand[i] = sd.deck.shift()!;
      }
      sd.deck.push(...back);
      if (back.length) rng.shuffle(sd.deck);
      s.rng = rng.state;
      s.mulliganDone[side] = true;
      w.ev.push({ t: 'mulligan', side, count: back.length });
      if (!s.mulliganDone[other(side)]) { s.active = other(side); snap(w); } else beginPlay(w);
      break;
    }
    case 'playCard': {
      const card = sd.hand[a.handIndex], def = getCard(card);
      sd.aether -= cardCost(s, side, card);
      sd.hand.splice(a.handIndex, 1);
      w.ev.push({ t: 'play', side, card, target: a.target });
      if (def.type === 'minion') {
        const m = summon(w, side, card, a.boardIndex)!;
        queueTrig(w, triggersOf(m, 'deploy'), { side, source: m.id, target: a.target });
      } else {
        queueTrig(w, (def.triggers ?? []).filter((t) => t.on === 'cast'), { side, target: a.target });
        for (const m of sd.board) queueTrig(w, triggersOf(m, 'spellCast'), { side, source: m.id });
      }
      snap(w);
      settle(w);
      break;
    }
    case 'attack': {
      const att = findMinion(s, a.attacker)!;
      w.ev.push({ t: 'attack', attacker: a.attacker, target: a.target });
      const vi = att.m.keywords.indexOf('veil'); if (vi >= 0) att.m.keywords.splice(vi, 1);
      att.m.attacksMade++;
      const dmg = effAttack(s, att.m, side);
      const def = isChamp(a.target) ? null : findMinion(s, a.target);
      const back = def ? effAttack(s, def.m, def.side) : 0;
      damage(w, a.target, dmg, att);
      if (def) damage(w, a.attacker, back, def);
      snap(w);
      settle(w);
      break;
    }
    case 'skill': {
      const sk = SKILLS[sd.champion.skill];
      sd.aether -= sk.cost;
      sd.champion.skillUsed = true;
      w.ev.push({ t: 'skill', side, skill: sk.id, target: a.target });
      w.q.push({ e: sk.effect, c: { side, target: a.target } });
      settle(w);
      break;
    }
    case 'endTurn': endTurn(w); break;
  }
  void deathPhase;
  return { state: s, events: w.ev };
}
