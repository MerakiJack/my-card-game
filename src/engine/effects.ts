import { getCard, COLLECTIBLE } from '../data/cards';
import { nextRng } from './rng';
import { effAttack } from './auras';
import {
  AETHER_MAX, BOARD_MAX, EFFECT_CAP, HAND_MAX,
  type CardId, type Effect, type EntityId, type GameEvent, type GameState, type Minion, type Selector, type Side,
  type TargetRule, type Trigger, type TriggerDef,
} from './types';

export interface Ctx { side: Side; source?: EntityId; target?: EntityId }
interface QItem { e: Effect; c: Ctx }
export interface W { s: GameState; ev: GameEvent[]; q: QItem[]; snaps: boolean; n: number }

export const champId = (side: Side): EntityId => side + 1;
export const isChamp = (id: EntityId) => id === 1 || id === 2;
export const other = (side: Side): Side => (side === 0 ? 1 : 0);

export function cloneState(s: GameState): GameState {
  const cs = (sd: GameState['sides'][0]) => ({
    ...sd,
    champion: { ...sd.champion, lives: sd.champion.lives.slice() },
    deck: sd.deck.slice(), hand: sd.hand.slice(),
    board: sd.board.map((m) => ({ ...m, keywords: m.keywords.slice() })),
  });
  return { ...s, sides: [cs(s.sides[0]), cs(s.sides[1])], mulliganDone: [s.mulliganDone[0], s.mulliganDone[1]] };
}

export function snap(w: W) { if (w.snaps) w.ev.push({ t: 'snap', state: cloneState(w.s) }); }

export function findMinion(s: GameState, id: EntityId): { m: Minion; side: Side; idx: number } | null {
  for (const side of [0, 1] as Side[]) {
    const b = s.sides[side].board;
    for (let i = 0; i < b.length; i++) if (b[i].id === id) return { m: b[i], side, idx: i };
  }
  return null;
}

export function rand(w: W, n: number): number {
  const [v, st] = nextRng(w.s.rng); w.s.rng = st; return Math.floor(v * n);
}

const alive = (s: GameState, side: Side) => s.sides[side].board.filter((m) => !m.dead && m.health > 0);

export function validTargets(s: GameState, side: Side, rule: TargetRule): EntityId[] {
  const mine = alive(s, side);
  const theirs = alive(s, other(side)).filter((m) => !m.keywords.includes('veil'));
  switch (rule) {
    case 'any': return [champId(other(side)), ...theirs.map((m) => m.id), champId(side), ...mine.map((m) => m.id)];
    case 'minion': return [...theirs.map((m) => m.id), ...mine.map((m) => m.id)];
    case 'enemyMinion': return theirs.map((m) => m.id);
    case 'friendlyMinion': case 'otherFriendlyMinion': return mine.map((m) => m.id);
    case 'enemyMinionAttack5Plus': return theirs.filter((m) => effAttack(s, m, other(side)) >= 5).map((m) => m.id);
  }
}

function resolveSel(w: W, sel: Selector, c: Ctx): EntityId[] {
  const s = w.s, me = c.side, op = other(me);
  const mine = alive(s, me), theirs = alive(s, op);
  const ids = (ms: Minion[]) => ms.map((m) => m.id);
  const pick = (arr: EntityId[]) => (arr.length ? [arr[rand(w, arr.length)]] : []);
  switch (sel) {
    case 'target': {
      if (c.target == null) return [];
      if (isChamp(c.target)) return [c.target];
      const f = findMinion(s, c.target); return f && !f.m.dead && f.m.health > 0 ? [c.target] : [];
    }
    case 'self': { const f = c.source != null ? findMinion(s, c.source) : null; return f && !f.m.dead ? [f.m.id] : []; }
    case 'ownChampion': return [champId(me)];
    case 'enemyChampion': return [champId(op)];
    case 'allEnemyMinions': return ids(theirs);
    case 'allFriendlyMinions': return ids(mine);
    case 'otherFriendlyMinions': return ids(mine.filter((m) => m.id !== c.source));
    case 'allMinions': return [...ids(mine), ...ids(theirs)];
    case 'allOtherMinions': return [...ids(mine), ...ids(theirs)].filter((id) => id !== c.source);
    case 'allEnemies': return [champId(op), ...ids(theirs)];
    case 'allFriendlyCharacters': return [champId(me), ...ids(mine)];
    case 'randomEnemy': return pick([champId(op), ...ids(theirs)]);
    case 'randomEnemyMinion': return pick(ids(theirs));
    case 'randomFriendlyMinion': return pick(ids(mine));
    case 'randomOtherFriendlyMinion': return pick(ids(mine.filter((m) => m.id !== c.source)));
    case 'stunnedEnemyMinions': return ids(theirs.filter((m) => m.stun > 0));
    case 'leftmostEnemyMinion': return ids(theirs.slice(0, 1));
    case 'lowestCostEnemyMinion': {
      let best: Minion | null = null;
      for (const m of theirs) if (!best || getCard(m.card).cost < getCard(best.card).cost) best = m;
      return best ? [best.id] : [];
    }
    case 'weakestFriendlyMinion': {
      let best: Minion | null = null;
      for (const m of mine) if (!best || m.attack < best.attack || (m.attack === best.attack && m.health < best.health)) best = m;
      return best ? [best.id] : [];
    }
  }
}

export function triggersOf(m: Minion, on: Trigger): TriggerDef[] {
  const out: TriggerDef[] = [];
  for (const t of getCard(m.card).triggers ?? []) if (t.on === on) out.push(t);
  for (const t of m.extra ?? []) if (t.on === on) out.push(t);
  return out;
}

export function queueTrig(w: W, defs: TriggerDef[], c: Ctx) { for (const t of defs) w.q.push({ e: t.do, c }); }

export function healChamp(w: W, side: Side, amount: number) {
  const ch = w.s.sides[side].champion;
  const h = Math.min(amount, ch.maxHealth - ch.health);
  if (h > 0) { ch.health += h; w.ev.push({ t: 'heal', id: champId(side), amount: h }); }
}

/** Deals damage. `src` is set only for combat damage (Venom and Leech apply). Returns damage dealt. */
export function damage(w: W, id: EntityId, amount: number, src?: { m: Minion; side: Side }): number {
  if (amount <= 0) return 0;
  if (isChamp(id)) {
    w.s.sides[(id - 1) as Side].champion.health -= amount;
    w.ev.push({ t: 'damage', id, amount });
  } else {
    const f = findMinion(w.s, id);
    if (!f || f.m.dead) return 0;
    const wi = f.m.keywords.indexOf('ward');
    if (wi >= 0) { f.m.keywords.splice(wi, 1); w.ev.push({ t: 'ward', id }); return 0; }
    f.m.health -= amount;
    w.ev.push({ t: 'damage', id, amount });
    if (src && src.m.keywords.includes('venom')) f.m.dead = true;
    if (f.m.health > 0 && !f.m.dead) queueTrig(w, triggersOf(f.m, 'survivedDamage'), { side: f.side, source: id });
  }
  if (src && src.m.keywords.includes('leech')) healChamp(w, src.side, amount);
  return amount;
}

export function summon(w: W, side: Side, card: CardId, index?: number, fresh = true): Minion | null {
  const sd = w.s.sides[side];
  if (sd.board.length >= BOARD_MAX) return null;
  const def = getCard(card);
  const m: Minion = {
    id: w.s.nextId++, card, attack: def.attack ?? 0, health: def.health ?? 1, maxHealth: def.health ?? 1,
    keywords: (def.keywords ?? []).slice(), stun: 0, attacksMade: 0, fresh,
  };
  const eb = w.s.rules.enterBuff?.[side];
  if (eb) {
    m.attack += eb.attack ?? 0; m.health += eb.health ?? 0; m.maxHealth += eb.health ?? 0;
    if (eb.extra) m.extra = eb.extra;
  }
  const at = index == null ? sd.board.length : Math.max(0, Math.min(index, sd.board.length));
  sd.board.splice(at, 0, m);
  w.ev.push({ t: 'summon', id: m.id, card, side });
  return m;
}

export function drawCard(w: W, side: Side) {
  const sd = w.s.sides[side];
  if (!sd.deck.length) {
    if (w.s.rules.puzzle) return;
    sd.fatigue++;
    w.ev.push({ t: 'draw', side, fatigue: sd.fatigue });
    damage(w, champId(side), sd.fatigue);
    return;
  }
  const card = sd.deck.shift()!;
  if (sd.hand.length >= HAND_MAX) { w.ev.push({ t: 'draw', side, card, burned: true }); return; }
  sd.hand.push(card);
  w.ev.push({ t: 'draw', side, card });
}

function exec(w: W, it: QItem) {
  const { e, c } = it, s = w.s;
  switch (e.op) {
    case 'damage': for (const id of resolveSel(w, e.to, c)) damage(w, id, e.amount); break;
    case 'heal':
      for (const id of resolveSel(w, e.to, c)) {
        if (isChamp(id)) healChamp(w, (id - 1) as Side, e.amount);
        else {
          const f = findMinion(s, id)!; const h = Math.min(e.amount, f.m.maxHealth - f.m.health);
          if (h > 0) { f.m.health += h; w.ev.push({ t: 'heal', id, amount: h }); }
        }
      }
      break;
    case 'draw': {
      const sides: Side[] = e.who === 'both' ? [c.side, other(c.side)] : e.who === 'opponent' ? [other(c.side)] : [c.side];
      for (const sd of sides) for (let i = 0; i < e.count; i++) drawCard(w, sd);
      break;
    }
    case 'summon': {
      const side = e.side === 'opponent' ? other(c.side) : c.side;
      for (let i = 0; i < (e.count ?? 1); i++) summon(w, side, e.card);
      break;
    }
    case 'fillBoard': while (summon(w, c.side, e.card)) { /* until full */ } break;
    case 'buff':
      for (const id of resolveSel(w, e.to, c)) {
        const f = findMinion(s, id); if (!f) continue;
        f.m.attack = Math.max(0, f.m.attack + (e.attack ?? 0));
        f.m.health += e.health ?? 0; f.m.maxHealth += e.health ?? 0;
        w.ev.push({ t: 'buff', id });
      }
      break;
    case 'grant':
      for (const id of resolveSel(w, e.to, c)) {
        const f = findMinion(s, id); if (f && !f.m.keywords.includes(e.keyword)) { f.m.keywords.push(e.keyword); w.ev.push({ t: 'buff', id }); }
      }
      break;
    case 'stun':
      for (const id of resolveSel(w, e.to, c)) {
        const f = findMinion(s, id); if (!f) continue;
        f.m.stun = Math.max(f.m.stun, s.active === f.side ? 2 : 1);
        w.ev.push({ t: 'stun', id });
      }
      break;
    case 'destroy':
      for (const id of resolveSel(w, e.to, c)) { const f = findMinion(s, id); if (f) f.m.dead = true; }
      break;
    case 'bounce':
      for (const id of resolveSel(w, e.to, c)) {
        const f = findMinion(s, id); if (!f) continue;
        const sd = s.sides[f.side];
        sd.board.splice(f.idx, 1);
        w.ev.push({ t: 'bounce', id, card: f.m.card });
        if (sd.hand.length < HAND_MAX) sd.hand.push(f.m.card); // a fresh copy; a full hand destroys it
      }
      break;
    case 'gainAether': {
      const sd = s.sides[c.side];
      if (e.kind === 'max') sd.maxAether = Math.min(AETHER_MAX, sd.maxAether + e.amount);
      else sd.aether = Math.min(AETHER_MAX, sd.aether + e.amount);
      break;
    }
    case 'addCard': {
      const sd = s.sides[c.side];
      for (let i = 0; i < (e.count ?? 1); i++) {
        const card = e.card === 'randomCollectible' ? COLLECTIBLE[rand(w, COLLECTIBLE.length)].id : e.card;
        if (sd.hand.length < HAND_MAX) { sd.hand.push(card); w.ev.push({ t: 'addCard', side: c.side, card }); }
      }
      break;
    }
    case 'sequence': w.q.unshift(...e.effects.map((x) => ({ e: x, c }))); break;
    case 'ifTargetDied': {
      if (c.target == null || isChamp(c.target)) break;
      const f = findMinion(s, c.target);
      if (!f || f.m.dead || f.m.health <= 0) w.q.unshift({ e: e.then, c });
      break;
    }
  }
}

/** Removes every dying minion at once, then queues Last Breath and death triggers (active side first, left to right). */
export function deathPhase(w: W): boolean {
  const s = w.s;
  const dying: { m: Minion; side: Side }[] = [];
  for (const side of [s.active, other(s.active)]) {
    for (const m of s.sides[side].board) if (m.dead || m.health <= 0) dying.push({ m, side });
  }
  if (!dying.length) return false;
  for (const side of [0, 1] as Side[]) s.sides[side].board = s.sides[side].board.filter((m) => !(m.dead || m.health <= 0));
  for (const d of dying) {
    w.ev.push({ t: 'death', id: d.m.id, card: d.m.card, side: d.side });
    queueTrig(w, triggersOf(d.m, 'lastBreath'), { side: d.side, source: d.m.id });
  }
  for (const d of dying) {
    for (const o of s.sides[d.side].board) queueTrig(w, triggersOf(o, 'friendlyDeath'), { side: d.side, source: o.id });
    for (const side of [0, 1] as Side[]) {
      queueTrig(w, s.sides[side].champion.passives.filter((p) => p.on === 'anyDeath'), { side: d.side });
    }
  }
  snap(w);
  return true;
}

function checkEnd(w: W) {
  const s = w.s;
  for (const side of [0, 1] as Side[]) {
    const ch = s.sides[side].champion;
    if (ch.health <= 0 && ch.lives.length && !(side === 1 && s.sides[0].champion.health <= 0)) {
      const life = ch.lives.shift()!;
      ch.health = ch.maxHealth = life.health;
      if (life.skill) ch.skill = life.skill;
      w.ev.push({ t: 'phase', side });
      if (life.healOpponent) healChamp(w, other(side), life.healOpponent);
    }
  }
  const dead0 = s.sides[0].champion.health <= 0, dead1 = s.sides[1].champion.health <= 0;
  if (dead0 || dead1) {
    s.winner = dead0 ? 1 : 0; // if both fall, the player loses
    s.phase = 'over';
    w.q.length = 0;
    w.ev.push({ t: 'end', winner: s.winner });
    snap(w);
  }
}

/** Runs the death phase, drains the effect queue (death phase after every effect), then checks for game end. */
export function settle(w: W) {
  deathPhase(w);
  while (w.q.length) {
    if (++w.n > EFFECT_CAP) throw new Error('Effect cap exceeded (possible infinite loop)');
    exec(w, w.q.shift()!);
    snap(w);
    deathPhase(w);
  }
  checkEnd(w);
}
