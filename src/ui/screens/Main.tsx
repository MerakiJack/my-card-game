import { useState } from 'preact/hooks';
import { CHAMPIONS, FACTIONS, FACTION_NAME, SKILLS, type PlayFaction } from '../../data/champions';
import { CHAPTERS, chapterEncounters, encounter, encounterAi, encounterConfig } from '../../data/campaign';
import { describeSkill } from '../../engine/describe';
import { validateDeck } from '../../meta/decks';
import { grantDailyQuests, heroicUnlocked, isUnlocked } from '../../meta/progress';
import { unlockChampion, type Deck, type SaveData } from '../../meta/save';
import { CardArt, Icon, ICON } from '../art/Icon';
import { startBattle } from '../battleStart';
import { nav } from '../router';
import { setSave, today, useSave } from '../store';

export function TopBar({ title, back }: { title: string; back?: string }) {
  const s = useSave();
  return (
    <header class="topbar">
      {back != null ? <button class="icon-btn" data-back onClick={() => nav(back)} aria-label="Back"><Icon name="return-arrow" /></button> : <span class="logo"><Icon name="crown" /></span>}
      <h1>{title}</h1>
      <span class="cur" data-gold title="Gold"><Icon name="two-coins" /> {s.gold}</span>
      <span class="cur" data-shards title="Shards"><Icon name="crystal-growth" /> {s.shards}</span>
    </header>
  );
}
export const Screen = ({ title, back, children, class: cls }: { title: string; back?: string; children: any; class?: string }) => (
  <div class={'screen ' + (cls ?? '')}><TopBar title={title} back={back} /><main>{children}</main></div>
);

export function ChampionCard({ f, onClick, selected, locked }: { f: PlayFaction; onClick?: () => void; selected?: boolean; locked?: boolean }) {
  const c = CHAMPIONS[f], sk = SKILLS[c.skill];
  return (
    <button class={`champ-card f-${f} ${selected ? 'selected' : ''} ${locked ? 'locked' : ''}`} data-champion={f} onClick={onClick}>
      <div class="champ-card-art"><CardArt faction={f} icon={c.icon} /></div>
      <div class="champ-card-body">
        <strong>{c.name}</strong><span class="sub">{c.title}</span>
        <span class="desc">{c.style}</span>
        <span class="desc"><b>{sk.name}</b> ({sk.cost}): {describeSkill(sk)}</span>
      </div>
    </button>
  );
}

export function Start() {
  const [pick, setPick] = useState<PlayFaction | null>(null);
  const begin = () => {
    if (!pick) return;
    setSave((s) => grantDailyQuests({ ...unlockChampion(s, pick), started: true }, today()));
    nav('home', { replace: true });
  };
  return (
    <div class="screen start"><main>
      <div class="title-block"><Icon name="crown" class="big-logo" /><h1>Wardens of Vael</h1>
        <p>The Crown of Seasons has shattered. Four shards, four realms coming apart. You are a newly sworn Warden.</p>
        <p><b>Choose your first champion.</b> You will unlock the others in the story.</p></div>
      <div class="champ-grid">{FACTIONS.map((f) => <ChampionCard f={f} selected={pick === f} onClick={() => setPick(f)} />)}</div>
      <button class="btn primary big" data-begin disabled={!pick} onClick={begin}>Begin</button>
    </main></div>
  );
}

export function Home() {
  const s = useSave();
  const questsReady = s.quests.active.length;
  const tiles: [string, string, string, string][] = [
    ['campaign/' + currentChapter(s), 'Story', ICON('crossed-swords'), `${s.campaign.cleared.length}/21 cleared`],
    ['challenges', 'Challenges', ICON('trophy'), 'Trials · Gauntlet · Daily'],
    ['collection', 'Collection', ICON('card-random'), `${Object.values(s.collection).filter((n) => n > 0).length}/96 cards`],
    ['decks', 'Decks', ICON('card-pickup'), `${s.decks.length} deck${s.decks.length === 1 ? '' : 's'}`],
    ['shop', 'Shop', ICON('two-coins'), 'Card packs'],
    ['quests', 'Quests', ICON('scroll-unfurled'), `${questsReady} active`],
    ['settings', 'Settings', ICON('cog'), 'Sound, save, credits'],
  ];
  return (
    <Screen title="Wardens of Vael">
      {s.battle && <button class="btn primary big" data-resume onClick={() => nav('battle')}>Resume battle: {s.battle.title}</button>}
      {s.pendingLegendary && <button class="btn primary big" onClick={() => nav('legendary')}>Choose your Legendary reward</button>}
      <div class="tiles">{tiles.map(([to, name, icon, sub]) => (
        <button class="tile" data-tile={name} onClick={() => nav(to)}><Icon name={icon} /><strong>{name}</strong><span>{sub}</span></button>
      ))}</div>
    </Screen>
  );
}
function currentChapter(s: SaveData) { const next = Math.min(21, s.campaign.cleared.length + 1); return encounter(next).chapter; }

export function Campaign({ chapter }: { chapter: number }) {
  const s = useSave();
  const ch = CHAPTERS.find((c) => c.id === chapter) ?? CHAPTERS[0];
  const [heroic, setHeroic] = useState(false);
  const canHeroic = heroicUnlocked(s, ch.id);
  const h = heroic && canHeroic;
  return (
    <Screen title="The Shattered Crown" back="home">
      <div class="tabs">{CHAPTERS.map((c) => <button class={c.id === ch.id ? 'on' : ''} disabled={!isUnlocked(s, chapterEncounters(c.id)[0].id)} onClick={() => nav('campaign/' + c.id)}>{c.id === 5 ? 'Finale' : 'Ch. ' + c.id}</button>)}</div>
      <h2 class={`f-text-${ch.faction}`}>{ch.name}</h2><p class="blurb">{ch.blurb}</p>
      {canHeroic && <label class="toggle"><input type="checkbox" checked={heroic} onChange={(e) => setHeroic((e.target as HTMLInputElement).checked)} /> Heroic mode (enemy +10 health, extra Aether, sharper AI)</label>}
      <div class="nodes">{chapterEncounters(ch.id).map((e) => {
        const open = isUnlocked(s, e.id), done = (h ? s.campaign.heroicCleared : s.campaign.cleared).includes(e.id);
        return (
          <button class={`node ${e.kind} ${done ? 'done' : ''}`} data-node={e.id} disabled={!open} onClick={() => nav(`encounter/${e.id}${h ? '/h' : ''}`)}>
            <span class="node-art"><Icon name={open ? e.icon : 'padlock'} /></span>
            <span class="node-body"><strong>{e.name}</strong><span>{e.kind === 'fight' ? 'Battle' : e.kind === 'elite' ? 'Elite' : e.kind === 'boss' ? 'Chapter boss' : 'Final battle'} · {e.health}{h ? '+10' : ''} health</span></span>
            {done && <Icon name="check-mark" class="tick" />}
          </button>
        );
      })}</div>
    </Screen>
  );
}

export function DeckPicker({ value, onChange, only }: { value: string | null; onChange: (id: string) => void; only?: PlayFaction }) {
  const s = useSave();
  const decks = s.decks.filter((d) => (!only || d.champion === only) && validateDeck(d.champion, d.cards, s.collection).length === 0);
  return (
    <div class="deck-pick">{decks.map((d) => (
      <button class={`deck-chip f-${d.champion} ${value === d.id ? 'selected' : ''}`} data-deck={d.id} onClick={() => onChange(d.id)}>
        <Icon name={CHAMPIONS[d.champion].icon} /> <span><strong>{d.name}</strong><small>{FACTION_NAME[d.champion]}</small></span>
      </button>
    ))}{!decks.length && <p>No legal decks. Build one in Decks.</p>}</div>
  );
}
export const deckSide = (d: Deck) => ({ name: CHAMPIONS[d.champion].name, faction: d.champion, icon: CHAMPIONS[d.champion].icon, skill: CHAMPIONS[d.champion].skill, deck: d.cards });

export function EncounterScreen({ id, heroic }: { id: number; heroic: boolean }) {
  const s = useSave();
  const enc = encounter(id);
  const [line, setLine] = useState(0);
  const [deckId, setDeckId] = useState<string | null>(s.decks[0]?.id ?? null);
  if (!enc || !isUnlocked(s, id)) { nav('home', { replace: true }); return null; }
  const deck = s.decks.find((d) => d.id === deckId);
  const sk = SKILLS[enc.mirror ? 'cinder-flick' : enc.skill ?? CHAMPIONS[enc.faction].skill];
  const fight = () => {
    if (!deck) return;
    const seed = (Date.now() ^ (s.rngCounter * 7919)) >>> 0;
    startBattle({ kind: 'story', encounter: id, heroic }, encounterConfig(enc, deckSide(deck), seed, heroic), encounterAi(enc, heroic), enc.name + (heroic ? ' (Heroic)' : ''), enc.twist && !enc.tutorial ? enc.twist : '');
  };
  return (
    <Screen title={enc.name} back={'campaign/' + enc.chapter}>
      <div class={`enc-head f-${enc.faction}`}>
        <div class="enc-art"><CardArt faction={enc.faction} icon={enc.icon} /></div>
        <div><strong>{enc.name}</strong><div>{enc.health + (heroic ? 10 : 0)} health{heroic ? ' · Heroic' : ''}</div>
          {!enc.mirror && <div class="sub"><b>{sk.name}</b>: {describeSkill(sk)}</div>}
          {enc.twist && <div class="twist"><Icon name="info" /> {enc.twist}</div>}</div>
      </div>
      <div class="dialogue-box" data-dialogue onClick={() => setLine((l) => Math.min(enc.intro.length, l + 1))}>
        {enc.intro.slice(0, line + 1).map((l) => <p class="dialogue">{l}</p>)}
        {line < enc.intro.length - 1 && <span class="more">Tap to continue ▸</span>}
      </div>
      <h3>Choose a deck</h3>
      <DeckPicker value={deckId} onChange={setDeckId} />
      <button class="btn primary big" data-fight disabled={!deck} onClick={fight}>Fight</button>
    </Screen>
  );
}
