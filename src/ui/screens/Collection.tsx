import { useState } from 'preact/hooks';
import { COLLECTIBLE, getCard } from '../../data/cards';
import { CHAMPIONS, FACTIONS, FACTION_NAME, type PlayFaction } from '../../data/champions';
import type { CardDef, CardId, Faction } from '../../engine/types';
import { copyLimit, DECK_SIZE, validateDeck } from '../../meta/decks';
import { addCards, buyPack, craft, disenchant, type PackResult } from '../../meta/economy';
import { CRAFT, DISENCHANT, PACK_COST } from '../../meta/packs';
import type { Deck } from '../../meta/save';
import { Icon } from '../art/Icon';
import { sfx } from '../audio';
import { CardDetail, CardView, Modal } from '../components/CardView';
import { nav } from '../router';
import { getSave, setSave, toast, useSave } from '../store';
import { ChampionCard, Screen } from './Main';

const sorted = (cs: CardDef[]) => cs.slice().sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
const TABS: Faction[] = ['neutral', ...FACTIONS];

export function Collection() {
  const s = useSave();
  const [tab, setTab] = useState<Faction>('neutral');
  const [open, setOpen] = useState<CardId | null>(null);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const cards = sorted(COLLECTIBLE.filter((c) => c.faction === tab && (!ownedOnly || (s.collection[c.id] ?? 0) > 0)));
  const c = open ? getCard(open) : null, have = open ? s.collection[open] ?? 0 : 0;
  return (
    <Screen title="Collection" back="home">
      <div class="tabs">{TABS.map((f) => <button class={`${tab === f ? 'on' : ''} f-text-${f}`} onClick={() => setTab(f)}>{FACTION_NAME[f].split(' ')[0]}</button>)}</div>
      <label class="toggle"><input type="checkbox" checked={ownedOnly} onChange={(e) => setOwnedOnly((e.target as HTMLInputElement).checked)} /> Owned only</label>
      <div class="card-grid">{cards.map((cd) => <CardView id={cd.id} count={s.collection[cd.id] ?? 0} dim={!s.collection[cd.id]} onClick={() => setOpen(cd.id)} />)}</div>
      {c && (
        <CardDetail id={c.id} onClose={() => setOpen(null)}>
          <p>Owned: {have} / {copyLimit(c.id)}</p>
          <button class="btn primary" data-craft disabled={s.shards < CRAFT[c.rarity] || have >= copyLimit(c.id)} onClick={() => { const n = craft(getSave(), c.id); if (n) { setSave(n); sfx('rare'); } }}>Craft ({CRAFT[c.rarity]} shards)</button>
          <button class="btn" data-disenchant disabled={have <= 0} onClick={() => { const n = disenchant(getSave(), c.id); if (n) { setSave(n); sfx('death'); } }}>Disenchant (+{DISENCHANT[c.rarity]})</button>
        </CardDetail>
      )}
    </Screen>
  );
}

export function PackReveal({ result, onClose }: { result: PackResult; onClose: () => void }) {
  const [shown, setShown] = useState<number[]>([]);
  const all = shown.length === result.cards.length;
  const flip = (i: number) => { if (shown.includes(i)) return; const r = getCard(result.cards[i].id).rarity; sfx(r === 'C' ? 'draw' : 'rare'); setShown((x) => [...x, i]); };
  return (
    <Modal class="pack-modal">
      <h2>{all ? 'Your cards' : 'Tap to reveal'}</h2>
      <div class="pack-cards">{result.cards.map((c, i) => (
        <div class={`pack-card ${shown.includes(i) ? 'up r-' + getCard(c.id).rarity : ''}`} data-pack-card={i} onClick={() => flip(i)}>
          {shown.includes(i) ? <><CardView id={c.id} />{c.isNew && <span class="new">New!</span>}{c.shards > 0 && <span class="dup">Extra copy → +{c.shards} shards</span>}</> : <CardView id={c.id} back />}
        </div>
      ))}</div>
      {all ? <button class="btn primary" data-pack-done onClick={onClose}>Done</button> : <button class="btn" data-reveal-all onClick={() => { sfx('rare'); setShown(result.cards.map((_, i) => i)); }}>Reveal all</button>}
    </Modal>
  );
}

export function Shop() {
  const s = useSave();
  const [res, setRes] = useState<PackResult | null>(null);
  const buy = () => { const r = buyPack(getSave()); if (!r) { toast('Not enough gold'); return; } setSave(r.save); sfx('pack'); setRes(r.result); };
  return (
    <Screen title="Shop" back="home">
      <div class="shop">
        <div class="pack-art"><Icon name="card-random" /></div>
        <h2>Card pack</h2>
        <p>5 cards from every faction. At least one is Rare or better. A Legendary is guaranteed at least once every 20 packs ({20 - s.stats.packsSinceLegendary} to go).</p>
        <button class="btn primary big" data-buy disabled={s.gold < PACK_COST} onClick={buy}><Icon name="two-coins" /> {PACK_COST} — Buy pack</button>
        <p class="sub">Extra copies beyond the deck limit turn into shards. Spend shards in the Collection to craft any card.</p>
      </div>
      {res && <PackReveal result={res} onClose={() => setRes(null)} />}
    </Screen>
  );
}

export function Legendary() {
  const s = useSave();
  if (!s.pendingLegendary) { nav('home', { replace: true }); return null; }
  return (
    <Screen title="Choose a Legendary" back="home">
      <p class="blurb">The Crown is whole. Take one Legendary card as your reward.</p>
      <div class="card-grid">{sorted(COLLECTIBLE.filter((c) => c.rarity === 'L')).map((c) => (
        <CardView id={c.id} count={s.collection[c.id] ?? 0} onClick={() => { setSave({ ...addCards(getSave(), [c.id]).save, pendingLegendary: false }); sfx('rare'); toast(c.name + ' added to your collection'); nav('home', { replace: true }); }} />
      ))}</div>
    </Screen>
  );
}

export function Decks() {
  const s = useSave();
  const [picking, setPicking] = useState(false);
  const create = (f: PlayFaction) => {
    const id = 'deck-' + Date.now().toString(36);
    setSave((x) => ({ ...x, decks: [...x.decks, { id, name: 'New ' + CHAMPIONS[f].title + ' deck', champion: f, cards: [] }] }));
    nav('deck/' + id);
  };
  const copy = (d: Deck) => {
    if (s.decks.length >= 12) { toast('Deck limit reached (12)'); return; }
    const id = 'deck-' + Date.now().toString(36);
    setSave((x) => ({ ...x, decks: [...x.decks, { ...d, id, name: d.name.replace(' Starter', '') + ' (copy)', starter: false, cards: d.cards.slice() }] }));
    nav('deck/' + id);
  };
  return (
    <Screen title="Decks" back="home">
      <div class="deck-list">{s.decks.map((d) => {
        const ok = validateDeck(d.champion, d.cards, s.collection).length === 0;
        return (
          <div class={`deck-row f-${d.champion}`}>
            <Icon name={CHAMPIONS[d.champion].icon} />
            <span class="grow"><strong>{d.name}</strong><small>{FACTION_NAME[d.champion]} · {d.cards.length}/{DECK_SIZE}{ok ? '' : ' · incomplete'}{d.starter ? ' · starter (read-only)' : ''}</small></span>
            {d.starter ? <button class="btn" data-copy={d.id} onClick={() => copy(d)}>Copy</button> : <button class="btn" data-edit={d.id} onClick={() => nav('deck/' + d.id)}>Edit</button>}
          </div>
        );
      })}</div>
      {s.decks.length < 12 && <button class="btn primary" data-new-deck onClick={() => setPicking(true)}>New deck</button>}
      {picking && <Modal onClose={() => setPicking(false)}><h2>Choose a champion</h2><div class="champ-grid">{s.champions.map((f) => <ChampionCard f={f} onClick={() => create(f)} />)}</div></Modal>}
    </Screen>
  );
}

export function DeckBuilder({ id }: { id: string }) {
  const s = useSave();
  const deck = s.decks.find((d) => d.id === id);
  const [tab, setTab] = useState<'faction' | 'neutral'>('faction');
  const [open, setOpen] = useState<CardId | null>(null);
  const [showList, setShowList] = useState(false);
  if (!deck || deck.starter) { nav('decks', { replace: true }); return null; }
  const upd = (f: (d: Deck) => Deck) => setSave((x) => ({ ...x, decks: x.decks.map((d) => (d.id === id ? f(d) : d)) }));
  const count = (c: CardId) => deck.cards.filter((x) => x === c).length;
  const add = (c: CardId) => {
    if (deck.cards.length >= DECK_SIZE) { toast('Deck is full'); return; }
    if (count(c) >= Math.min(copyLimit(c), s.collection[c] ?? 0)) { toast(count(c) >= copyLimit(c) ? 'Copy limit reached' : 'You own no more copies'); return; }
    sfx('tap'); upd((d) => ({ ...d, cards: [...d.cards, c] }));
  };
  const remove = (c: CardId) => { sfx('tap'); upd((d) => { const i = d.cards.indexOf(c); return { ...d, cards: d.cards.filter((_, j) => j !== i) }; }); };
  const pool = sorted(COLLECTIBLE.filter((c) => c.faction === (tab === 'faction' ? deck.champion : 'neutral') && (s.collection[c.id] ?? 0) > 0));
  const errs = validateDeck(deck.champion, deck.cards, s.collection);
  const uniq = [...new Set(deck.cards)].map(getCard).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
  const curve = [0, 1, 2, 3, 4, 5, 6].map((n) => deck.cards.filter((c) => (n === 6 ? getCard(c).cost >= 6 : getCard(c).cost === n)).length);
  return (
    <Screen title="Deck builder" back="decks" class="builder">
      <div class="builder-head">
        <input class="deck-name" value={deck.name} maxLength={30} onInput={(e) => upd((d) => ({ ...d, name: (e.target as HTMLInputElement).value }))} aria-label="Deck name" />
        <span class={`deck-count ${errs.length ? 'bad' : 'good'}`} data-deck-count>{deck.cards.length}/{DECK_SIZE}</span>
        <button class="btn" onClick={() => setShowList((v) => !v)}>{showList ? 'Cards' : 'Deck list'}</button>
      </div>
      <div class="curve">{curve.map((n, i) => <div><i style={{ height: Math.min(100, n * 12) + '%' }} /><span>{i === 6 ? '6+' : i}</span></div>)}</div>
      {!showList ? <>
        <div class="tabs"><button class={tab === 'faction' ? 'on' : ''} onClick={() => setTab('faction')}>{FACTION_NAME[deck.champion]}</button><button class={tab === 'neutral' ? 'on' : ''} onClick={() => setTab('neutral')}>Neutral</button></div>
        <p class="sub">Tap a card to add it. Press and hold (or right-click) for details.</p>
        <div class="card-grid">{pool.map((c) => (
          <div class="pool-card" onContextMenu={(e) => { e.preventDefault(); setOpen(c.id); }}>
            <CardView id={c.id} small dim={count(c.id) >= Math.min(copyLimit(c.id), s.collection[c.id] ?? 0)} onClick={() => add(c.id)} />
            <span class="in-deck">{count(c.id)}/{Math.min(copyLimit(c.id), s.collection[c.id] ?? 0)}</span>
          </div>
        ))}</div>
      </> : <div class="deck-cards">{uniq.map((c) => (
        <button class={`deck-line f-${c.faction}`} onClick={() => remove(c.id)}><span class="gem cost">{c.cost}</span><span class="grow">{c.name}</span><span>×{count(c.id)}</span><Icon name="cancel" /></button>
      ))}{!uniq.length && <p>Empty. Switch to Cards and tap to add.</p>}</div>}
      <div class="builder-foot">
        <span class={errs.length ? 'bad' : 'good'}>{errs[0] ?? 'Deck is ready to play.'}</span>
        <button class="btn danger" data-delete-deck onClick={() => { setSave((x) => ({ ...x, decks: x.decks.filter((d) => d.id !== id) })); nav('decks', { replace: true }); }}>Delete</button>
        <button class="btn primary" data-deck-done onClick={() => nav('decks')}>Done</button>
      </div>
      {open && <CardDetail id={open} onClose={() => setOpen(null)} />}
    </Screen>
  );
}
