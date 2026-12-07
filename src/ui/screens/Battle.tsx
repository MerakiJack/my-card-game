import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { getCard } from '../../data/cards';
import { SKILLS } from '../../data/champions';
import { encounter } from '../../data/campaign';
import { puzzle, puzzleGoalMet, puzzleState, GOAL_TEXT } from '../../data/puzzles';
import { AiController } from '../../engine/ai';
import { describe, describeSkill, KEYWORD_HELP, KEYWORD_NAME } from '../../engine/describe';
import { applyAction, cardCost, effAttack, legalActions } from '../../engine/game';
import { BOARD_MAX, type Action, type CardId, type EntityId, type GameEvent, type GameState, type Minion, type Side } from '../../engine/types';
import { finishBattle, trackEvents, type BattleStats, type Rewards } from '../../meta/progress';
import type { SavedBattle } from '../../meta/save';
import { CardArt, Icon } from '../art/Icon';
import { sfx } from '../audio';
import { CardDetail, CardView, Modal } from '../components/CardView';
import { nav, setGuard } from '../router';
import { getSave, setSave, today, toast, useSave } from '../store';

type Sel = { k: 'hand'; i: number } | { k: 'att'; id: EntityId } | { k: 'skill' } | null;
interface Fx { key: number; id: EntityId; text: string; cls: string }
let fxKey = 0;

export function Battle() {
  const save = useSave();
  const [frozen] = useState(save.battle);
  useEffect(() => { if (!frozen) nav('home', { force: true, replace: true }); }, []);
  if (!frozen) return null;
  return <BattleInner battle={frozen} />;
}

function BattleInner({ battle }: { battle: SavedBattle }) {
  const ctx = battle.context;
  const pz = ctx.kind === 'trial' ? puzzle(ctx.puzzle) : null;
  const real = useRef<GameState>(battle.state);
  const stats = useRef<BattleStats>(battle.stats as unknown as BattleStats);
  const ai = useRef(new AiController(battle.ai));
  const alive = useRef(true);
  const ended = useRef(false);
  const [display, setDisplay] = useState<GameState>(battle.state);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<Sel>(null);
  const [fx, setFx] = useState<Fx[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const [shown, setShown] = useState<CardId | null>(null);
  const [lunge, setLunge] = useState<EntityId | null>(null);
  const [detail, setDetail] = useState<{ card?: CardId; minion?: Minion; skill?: string; text?: string } | null>(null);
  const [result, setResult] = useState<{ won: boolean; rewards: Rewards | null; fail?: string } | null>(null);
  const [menu, setMenu] = useState(false);
  const [mull, setMull] = useState<number[]>([]);
  const [log, setLog] = useState<string[]>([]);
  const settings = getSave().settings;

  const calm = settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, calm ? Math.min(60, ms * 0.15) : ms / settings.animSpeed));
  const addFx = (id: EntityId, text: string, cls: string) => {
    const key = ++fxKey;
    setFx((f) => [...f, { key, id, text, cls }]);
    setTimeout(() => { if (alive.current) setFx((f) => f.filter((x) => x.key !== key)); }, 900);
  };
  const say = (line: string) => setLog((l) => [...l.slice(-40), line]);

  async function playEvents(events: GameEvent[]) {
    let visible = false;
    const who = (s: Side) => (s === 0 ? 'You' : 'Enemy');
    for (const e of events) {
      if (!alive.current) return;
      switch (e.t) {
        case 'snap': setDisplay(e.state); if (visible) await wait(280); visible = false; break;
        case 'turn': setBanner(e.side === 0 ? 'Your turn' : 'Enemy turn'); if (e.side === 0) sfx('turn'); say(`— ${who(e.side)}: turn ${Math.ceil(e.turn / 2)} —`); await wait(650); setBanner(null); visible = true; break;
        case 'play':
          say(`${who(e.side)} played ${getCard(e.card).name}`); sfx('play');
          if (e.side === 1) { setShown(e.card); await wait(950); setShown(null); }
          visible = true; break;
        case 'skill': say(`${who(e.side)} used ${SKILLS[e.skill].name}`); sfx('play'); if (e.side === 1) { setBanner(SKILLS[e.skill].name); await wait(600); setBanner(null); } visible = true; break;
        case 'attack': setLunge(e.attacker); sfx('hit'); await wait(230); setLunge(null); visible = true; break;
        case 'damage': addFx(e.id, '-' + e.amount, 'dmg'); visible = true; break;
        case 'heal': addFx(e.id, '+' + e.amount, 'heal'); sfx('heal'); visible = true; break;
        case 'ward': addFx(e.id, 'Ward!', 'ward'); sfx('ward'); visible = true; break;
        case 'buff': addFx(e.id, '▲', 'buff'); sfx('buff'); visible = true; break;
        case 'stun': addFx(e.id, 'Stunned', 'ward'); visible = true; break;
        case 'death': say(`${getCard(e.card).name} died`); sfx('death'); visible = true; break;
        case 'summon': visible = true; break;
        case 'bounce': say(`${getCard(e.card).name} returned to hand`); visible = true; break;
        case 'draw':
          if (e.fatigue) { toast(`${who(e.side)} ${e.side === 0 ? 'are' : 'is'} out of cards: ${e.fatigue} fatigue damage`); }
          else if (e.burned && e.side === 0) toast(`Hand full — ${getCard(e.card!).name} was discarded`);
          else if (e.side === 0) sfx('draw');
          visible = true; break;
        case 'phase': setBanner(e.side === 1 ? 'The enemy rises again!' : 'You rise again!'); await wait(1100); setBanner(null); break;
        default: break;
      }
    }
  }

  function finish(won: boolean, final: GameState) {
    if (ended.current) return;
    ended.current = true;
    sfx(won ? 'win' : 'lose');
    const out = finishBattle(getSave(), ctx, won, stats.current, final, today());
    setSave(out.save);
    setResult({ won, rewards: out.rewards });
  }
  function failPuzzle(msg: string) { ended.current = true; sfx('error'); setResult({ won: false, rewards: null, fail: msg }); }
  function resetPuzzle() {
    if (!pz) return;
    const st = puzzleState(pz);
    ended.current = false; real.current = st; setDisplay(st); setSel(null); setResult(null); setBusy(false);
    setSave((s) => (s.battle ? { ...s, battle: { ...s.battle, state: st } } : s));
  }

  async function run(a: Action) {
    if (ended.current) return;
    setBusy(true); setSel(null);
    if (pz && a.type === 'endTurn') {
      if (puzzleGoalMet(pz, real.current, true)) finish(true, real.current);
      else failPuzzle(pz.goal === 'lethal' ? 'The enemy champion still stands.' : pz.goal === 'clear' ? 'Enemy minions remain.' : 'The enemy attack gets through.');
      return;
    }
    let res;
    try { res = applyAction(real.current, a, { snapshots: true }); } catch { setBusy(false); return; }
    real.current = res.state;
    stats.current = trackEvents(stats.current, res.events);
    setSave((s) => (s.battle ? { ...s, battle: { ...s.battle, state: res.state, stats: stats.current as any } } : s));
    await playEvents(res.events);
    if (!alive.current || ended.current) return;
    setDisplay(res.state);
    const s = res.state;
    if (pz) {
      if (puzzleGoalMet(pz, s, false)) return finish(true, s);
      if (s.phase === 'over') return failPuzzle('Your champion fell.');
    } else if (s.phase === 'over') return finish(s.winner === 0, s);
    if (s.active === 1) { await wait(s.phase === 'mulligan' ? 100 : 550); if (alive.current && !ended.current) void run(ai.current.next(real.current)); return; }
    setBusy(false);
  }

  useEffect(() => {
    alive.current = true;
    const s = real.current;
    if (s.phase === 'over') finish(s.winner === 0, s);
    else if (s.active === 1) void run(ai.current.next(s));
    setGuard(() => { setMenu(true); return false; });
    return () => { alive.current = false; setGuard(null); };
  }, []);

  const me = display.sides[0], foe = display.sides[1];
  const myTurn = !busy && !result && real.current.phase === 'play' && real.current.active === 0;
  const legal = useMemo(() => (myTurn ? legalActions(real.current) : []), [myTurn, display]);
  const hand = real.current.sides[0].hand;
  const playable = (i: number) => legal.some((a) => a.type === 'playCard' && hand[a.handIndex] === hand[i]);
  const selCard = sel?.k === 'hand' ? hand[sel.i] : null;
  const targets: (EntityId | undefined)[] = !sel ? []
    : sel.k === 'hand' ? legal.filter((a) => a.type === 'playCard' && hand[a.handIndex] === selCard).map((a: any) => a.target)
    : sel.k === 'att' ? legal.filter((a) => a.type === 'attack' && a.attacker === sel.id).map((a: any) => a.target)
    : legal.filter((a) => a.type === 'skill').map((a: any) => a.target);
  const needsTarget = targets.some((t) => t != null);
  const canSkill = legal.some((a) => a.type === 'skill');
  const onlyEnd = myTurn && legal.length === 1;

  function fire(target?: EntityId) {
    if (!sel) return;
    if (sel.k === 'hand') void run({ type: 'playCard', handIndex: sel.i, target });
    else if (sel.k === 'att') void run({ type: 'attack', attacker: sel.id, target: target! });
    else void run({ type: 'skill', target });
  }
  function tapHand(i: number) {
    if (!myTurn) { setDetail({ card: display.sides[0].hand[i] }); return; }
    sfx('tap');
    if (sel?.k === 'hand' && sel.i === i) { setSel(null); return; }
    setSel({ k: 'hand', i });
  }
  function whyNot(card: CardId): string {
    const c = getCard(card), sd = real.current.sides[0];
    if (cardCost(real.current, 0, card) > sd.aether) return 'Not enough Aether';
    if (c.type === 'minion' && sd.board.length >= BOARD_MAX) return 'Your board is full';
    return 'No valid target';
  }
  function tapEntity(id: EntityId, m?: Minion, side?: Side) {
    if (myTurn && sel && targets.includes(id)) { fire(id); return; }
    if (myTurn && m && side === 0 && legal.some((a) => a.type === 'attack' && a.attacker === id)) { sfx('tap'); setSel(sel?.k === 'att' && sel.id === id ? null : { k: 'att', id }); return; }
    if (m) setDetail({ minion: m, card: m.card });
    else if (id === 2) setDetail({ skill: foe.champion.skill });
  }
  function tapSkill() {
    if (!myTurn || !canSkill) { setDetail({ skill: me.champion.skill }); return; }
    const ts = legal.filter((a) => a.type === 'skill');
    if (ts.length === 1 && (ts[0] as any).target == null) void run({ type: 'skill' });
    else { sfx('tap'); setSel(sel?.k === 'skill' ? null : { k: 'skill' }); }
  }
  function concede() {
    setMenu(false);
    if (pz) { setSave((s) => ({ ...s, battle: null })); leave(); return; }
    finish(false, real.current);
  }
  function leave() {
    setGuard(null);
    const g = getSave();
    if (ctx.kind === 'story') nav(result?.won && g.pendingLegendary ? 'legendary' : 'campaign/' + encounter(ctx.encounter).chapter, { force: true });
    else if (ctx.kind === 'trial') nav('trials', { force: true });
    else if (ctx.kind === 'gauntlet') nav('gauntlet', { force: true });
    else nav('daily', { force: true });
  }

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (result || detail) return;
      if (e.key === 'Escape') setSel(null);
      else if ((e.key === 'e' || e.key === 'E') && myTurn) void run({ type: 'endTurn' });
      else if (/^[1-9]$/.test(e.key) && myTurn && +e.key <= hand.length) tapHand(+e.key - 1);
      else if (e.key === 'Enter' && sel && !needsTarget && targets.length) fire();
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });

  const tip = ctx.kind === 'story' && ctx.encounter === 1 && !ctx.heroic && myTurn ? tutorialTip(real.current, legal, sel, hand.some((_, i) => playable(i))) : null;
  const enc = ctx.kind === 'story' ? encounter(ctx.encounter) : null;

  const minionEl = (m: Minion, side: Side) => {
    const def = getCard(m.card), atk = effAttack(display, m, side);
    const ready = myTurn && side === 0 && legal.some((a) => a.type === 'attack' && a.attacker === m.id);
    const isT = !!sel && targets.includes(m.id);
    return (
      <div key={m.id} data-ent={m.id} onClick={() => tapEntity(m.id, m, side)} onContextMenu={(e) => { e.preventDefault(); setDetail({ minion: m, card: m.card }); }}
        class={`minion f-${def.faction} ${m.keywords.map((k) => 'k-' + k).join(' ')} ${m.stun > 0 ? 'stunned' : ''} ${ready ? 'ready' : ''} ${isT ? 'targetable' : ''} ${sel?.k === 'att' && sel.id === m.id ? 'selected' : ''} ${lunge === m.id ? (side === 0 ? 'lunge-up' : 'lunge-down') : ''}`}>
        <div class="m-art"><CardArt card={def} /></div>
        <div class="m-name">{def.name}</div>
        <div class="m-kw">{m.keywords.map((k) => <span class="chip">{KEYWORD_NAME[k]}</span>)}{m.stun > 0 && <span class="chip stun">Stun</span>}</div>
        <div class={`gem atk ${atk > (def.attack ?? 0) ? 'good' : ''}`}>{atk}</div>
        <div class={`gem hp ${m.health < m.maxHealth ? 'bad' : m.maxHealth > (def.health ?? 0) ? 'good' : ''}`}>{m.health}</div>
        {fx.filter((x) => x.id === m.id).map((x) => <div key={x.key} class={'fx ' + x.cls}>{x.text}</div>)}
      </div>
    );
  };
  const champEl = (side: Side) => {
    const sd = display.sides[side], id = side + 1, isT = !!sel && targets.includes(id);
    const sk = SKILLS[sd.champion.skill];
    return (
      <div class={`champ-bar side-${side}`}>
        <div data-ent={id} class={`champ f-${sd.champion.faction} ${isT ? 'targetable' : ''}`} onClick={() => tapEntity(id)}>
          <div class="champ-art"><CardArt faction={sd.champion.faction} icon={sd.champion.icon || 'crown'} /></div>
          <div class={`gem hp ${sd.champion.health < sd.champion.maxHealth ? 'bad' : ''}`}>{Math.max(0, sd.champion.health)}</div>
          {sd.champion.lives.length > 0 && <div class="lives">{'◆'.repeat(sd.champion.lives.length)}</div>}
          {fx.filter((x) => x.id === id).map((x) => <div key={x.key} class={'fx ' + x.cls}>{x.text}</div>)}
        </div>
        <div class="champ-info">
          <div class="champ-name">{sd.champion.name}</div>
          <div class="champ-stats">
            <span class="aether" title="Aether"><Icon name="crystal-growth" /> {sd.aether}/{sd.maxAether}</span>
            <span title="Cards in hand"><Icon name="card-pickup" /> {sd.hand.length}</span>
            <span title="Cards in deck"><Icon name="card-draw" /> {sd.deck.length}</span>
          </div>
        </div>
        {side === 0
          ? <button data-skill class={`skill ${canSkill ? 'ready' : ''} ${sel?.k === 'skill' ? 'selected' : ''} ${sd.champion.skillUsed ? 'used' : ''}`} onClick={tapSkill} aria-label={'Skill: ' + sk.name}><Icon name={sk.icon} /><span class="gem cost">{sk.cost}</span></button>
          : <button class={`skill enemy ${sd.champion.skillUsed ? 'used' : ''}`} onClick={() => setDetail({ skill: sd.champion.skill })} aria-label={'Enemy skill: ' + sk.name}><Icon name={sk.icon} /></button>}
      </div>
    );
  };

  return (
    <div class={`battle ${sel ? 'has-sel' : ''}`}>
      <div class="b-main">
        <div class="b-head">
          <button class="icon-btn" data-menu onClick={() => setMenu(true)} aria-label="Menu"><Icon name="hamburger-menu" /></button>
          <div class="b-title">{battle.title}</div>
          {battle.note && <button class="note-btn" onClick={() => setDetail({ text: battle.note })}><Icon name="info" /> Rule</button>}
          {pz && <button class="note-btn" data-reset onClick={resetPuzzle}><Icon name="anticlockwise-rotation" /> Reset</button>}
        </div>
        {champEl(1)}
        <div class="board enemy" data-board="1" style={{ '--bn': Math.max(4, foe.board.length) }}>{foe.board.map((m) => minionEl(m, 1))}{!foe.board.length && <div class="empty-row">No enemy minions</div>}</div>
        <div class="midline">
          {pz ? <span class="goal">{GOAL_TEXT[pz.goal]}</span> : <span class="turn-ind">{display.phase === 'play' ? (display.active === 0 ? 'Your turn' : 'Enemy turn') + ' · ' + Math.ceil(display.turn / 2) : ''}</span>}
        </div>
        <div class="board mine" data-board="0" style={{ '--bn': Math.max(4, me.board.length) }} onClick={(e) => { if (e.target === e.currentTarget && sel?.k === 'hand' && !needsTarget && targets.length) fire(); }}>
          {me.board.map((m) => minionEl(m, 0))}{!me.board.length && <div class="empty-row">{sel?.k === 'hand' && !needsTarget && targets.length ? 'Tap Play' : 'Your minions appear here'}</div>}
        </div>
        <div class="p-row">
          {champEl(0)}
          <button data-end class={`end-turn ${onlyEnd ? 'gold' : ''}`} disabled={!myTurn} onClick={() => run({ type: 'endTurn' })}>{pz ? 'Done' : 'End Turn'}</button>
        </div>
        {tip && <div class="tip" data-tip>{tip}</div>}
        {sel && (
          <div class="sel-bar">
            <div class="sel-info">
              {selCard ? <><b>{getCard(selCard).name}</b>{getCard(selCard).type === 'minion' ? <span class="sub"> · {getCard(selCard).attack}/{getCard(selCard).health} minion</span> : <span class="sub"> · spell</span>}<p>{describe(getCard(selCard)) || 'No special text.'}</p></> : null}
              <div class="sel-msg">{sel.k === 'att' ? 'Choose what to attack.' : !targets.length && selCard ? whyNot(selCard) + '.' : needsTarget ? 'Choose a glowing target.' : ''}</div>
            </div>
            <div class="sel-actions">
              {sel.k === 'hand' && targets.length > 0 && !needsTarget && <button class="btn primary" data-play onClick={() => fire()}>{getCard(selCard!).type === 'spell' ? 'Cast' : 'Play'}</button>}
              <button class="btn" data-cancel onClick={() => setSel(null)}>Cancel</button>
            </div>
          </div>
        )}
        <div class="hand" style={{ '--n': me.hand.length }}>
          {me.hand.map((c, i) => (
            <div key={i + c} data-hand={i} class={`hand-slot ${myTurn && playable(i) ? 'playable' : ''} ${sel?.k === 'hand' && sel.i === i ? 'selected' : ''}`}
              onClick={() => tapHand(i)} onContextMenu={(e) => { e.preventDefault(); setDetail({ card: c }); }}>
              <CardView id={c} small cost={cardCost(display, 0, c)} dim={myTurn && !playable(i)} />
            </div>
          ))}
        </div>
      </div>
      <aside class="b-log"><h3>Battle log</h3><div class="log-lines">{log.slice(-18).map((l) => <div>{l}</div>)}</div></aside>

      {banner && <div class="banner">{banner}</div>}
      {shown && <div class="shown"><CardView id={shown} /></div>}
      {display.phase === 'mulligan' && display.active === 0 && !busy && (
        <Modal class="mulligan">
          <h2>Opening hand</h2><p>Tap any cards you want to replace.</p>
          <div class="mull-cards">{me.hand.map((c, i) => <div class={mull.includes(i) ? 'out' : ''} data-mull={i} onClick={() => setMull((m) => (m.includes(i) ? m.filter((x) => x !== i) : [...m, i]))}><CardView id={c} small />{mull.includes(i) && <span class="swap">Replace</span>}</div>)}</div>
          <button class="btn primary" data-keep onClick={() => { const r = mull; setMull([]); void run({ type: 'mulligan', replace: r }); }}>{mull.length ? `Replace ${mull.length}` : 'Keep all'}</button>
        </Modal>
      )}
      {detail && (detail.card
        ? <CardDetail id={detail.card} onClose={() => setDetail(null)} extra={detail.minion ? [...detail.minion.keywords, ...(detail.minion.stun ? ['stun'] : [])] : []}>
            {detail.minion && <p class="kw-help">On board: {detail.minion.attack}/{detail.minion.health}{detail.minion.keywords.length ? ' · ' + detail.minion.keywords.map((k) => KEYWORD_NAME[k]).join(', ') : ''}{detail.minion.stun ? ' · Stunned' : ''}</p>}
          </CardDetail>
        : <Modal onClose={() => setDetail(null)}>
            {detail.skill ? <><h2>{SKILLS[detail.skill].name}</h2><p>Champion skill · {SKILLS[detail.skill].cost} Aether · once per turn</p><p>{describeSkill(SKILLS[detail.skill])}</p></> : <><h2>Special rule</h2><p>{detail.text}</p></>}
            <button class="btn" onClick={() => setDetail(null)}>Close</button>
          </Modal>)}
      {menu && (
        <Modal onClose={() => setMenu(false)}>
          <h2>{battle.title}</h2>
          {pz && <p>{pz.text}</p>}
          {pz && <details><summary>Hint</summary><p>{pz.hint}</p></details>}
          <p class="kw-help">{KEYWORD_HELP.guard}</p>
          <button class="btn" onClick={() => setMenu(false)}>Resume</button>
          <button class="btn danger" data-concede onClick={concede}>{pz ? 'Leave trial' : 'Concede'}</button>
        </Modal>
      )}
      {result && (
        <Modal class="result">
          {result.fail ? <><h2>Not solved</h2><p>{result.fail}</p>{pz && <details><summary>Hint</summary><p>{pz.hint}</p></details>}
            <button class="btn primary" data-retry onClick={resetPuzzle}>Try again</button><button class="btn" onClick={() => { setSave((s) => ({ ...s, battle: null })); leave(); }}>Leave</button></>
          : <>
            <h2 class={result.won ? 'win' : 'lose'} data-result={result.won ? 'win' : 'lose'}>{result.won ? (pz ? 'Solved!' : 'Victory') : 'Defeat'}</h2>
            {enc && (result.won ? enc.win : [enc.lose]).map((l) => <p class="dialogue">{l}</p>)}
            {result.rewards && <RewardList r={result.rewards} />}
            <button class="btn primary" data-continue onClick={leave}>Continue</button>
          </>}
        </Modal>
      )}
    </div>
  );
}

export function RewardList({ r }: { r: Rewards }) {
  return (
    <div class="rewards">
      {r.gold > 0 && <div class="reward"><Icon name="two-coins" /> +{r.gold} gold</div>}
      {r.shards > 0 && <div class="reward"><Icon name="crystal-growth" /> +{r.shards} shards</div>}
      {r.unlocked && <div class="reward"><Icon name="laurel-crown" /> New champion unlocked, with a starter deck!</div>}
      {r.lines.map((l) => <div class="reward">{l}</div>)}
      {r.packs.map((p) => <div class="pack-row">{p.cards.map((c) => <div><CardView id={c.id} small />{c.shards > 0 && <span class="dup">+{c.shards}</span>}</div>)}</div>)}
    </div>
  );
}

function tutorialTip(s: GameState, legal: Action[], sel: Sel, canPlay: boolean): string {
  const me = s.sides[0];
  if (sel?.k === 'hand') return 'Tap Play to put this card on the board. Some cards ask you to pick a target instead.';
  if (sel?.k === 'att') return 'Now tap an enemy to attack it. Both sides deal their Attack as damage.';
  if (canPlay) return s.turn <= 2 ? 'Tap a glowing card in your hand. Cards cost Aether — you gain one more crystal each turn.' : 'You can afford a card. Tap it to play it.';
  if (legal.some((a) => a.type === 'attack')) return s.sides[1].board.some((m) => m.keywords.includes('guard'))
    ? 'Enemy minions with Guard (shield chip) must be attacked first. Tap a glowing minion of yours, then the Guard.'
    : 'Minions can attack from the turn after they arrive. Tap a glowing minion, then tap the enemy champion or a minion.';
  if (legal.some((a) => a.type === 'skill') && me.aether >= 2) return 'Spare Aether? Your champion skill (round button) costs 2 and can be used once a turn.';
  return 'Nothing left to do — tap End Turn.';
}
