import { useState } from 'preact/hooks';
import { ACHIEVEMENTS } from '../../data/achievements';
import { CHAMPIONS, FACTIONS, FACTION_NAME, type PlayFaction } from '../../data/champions';
import { PUZZLES, puzzleState, GOAL_TEXT } from '../../data/puzzles';
import { questDef } from '../../data/quests';
import { getCard } from '../../data/cards';
import { DECK_SIZE } from '../../meta/decks';
import { dailyChallenge, gauntletConfig, gauntletOpponent, gauntletPick, startGauntlet, GAUNTLET_PICKS } from '../../meta/modes';
import { claimAchievement, claimQuest, GAUNTLET_REWARDS, rerollQuest } from '../../meta/progress';
import { exportSave, importSave, newSave } from '../../meta/save';
import { Icon } from '../art/Icon';
import { sfx } from '../audio';
import { startBattle } from '../battleStart';
import { CardDetail, CardView, Modal } from '../components/CardView';
import { nav } from '../router';
import { flushSave, getSave, setSave, today, toast, useSave } from '../store';
import { ChampionCard, Screen } from './Main';

export function Challenges() {
  const s = useSave();
  const d = today();
  return (
    <Screen title="Challenges" back="home">
      <div class="tiles">
        <button class="tile" data-tile="Trials" onClick={() => nav('trials')}><Icon name="puzzle" /><strong>Trials</strong><span>{s.trials.length}/12 solved</span></button>
        <button class="tile" data-tile="Gauntlet" onClick={() => nav('gauntlet')}><Icon name="trophy" /><strong>Gauntlet</strong><span>{s.gauntlet && !s.gauntlet.done ? `Run in progress: ${s.gauntlet.wins}–${s.gauntlet.losses}` : 'Draft a deck, win up to 7'}</span></button>
        <button class="tile" data-tile="Daily" onClick={() => nav('daily')}><Icon name="calendar" /><strong>Daily</strong><span>{s.daily.lastWin === d ? 'Done today' : 'New challenge'} · streak {s.daily.streak}</span></button>
      </div>
    </Screen>
  );
}

export function Trials() {
  const s = useSave();
  return (
    <Screen title="Trials" back="challenges">
      <p class="blurb">One turn, one fixed board, one goal. No luck involved. 30 gold for each first solve; a pack for all twelve.</p>
      <div class="nodes">{PUZZLES.map((p) => (
        <button class={`node ${s.trials.includes(p.id) ? 'done' : ''}`} data-trial={p.id} onClick={() => startBattle({ kind: 'trial', puzzle: p.id }, puzzleState(p), 'normal', `Trial ${p.id}: ${p.name}`, p.text + ' ' + GOAL_TEXT[p.goal])}>
          <span class="node-art"><Icon name="puzzle" /></span>
          <span class="node-body"><strong>{p.id}. {p.name}</strong><span>{p.goal === 'lethal' ? 'Lethal' : p.goal === 'clear' ? 'Clear the board' : 'Survive'} · {p.text}</span></span>
          {s.trials.includes(p.id) && <Icon name="check-mark" class="tick" />}
        </button>
      ))}</div>
    </Screen>
  );
}

export function Gauntlet() {
  const s = useSave();
  const g = s.gauntlet;
  const [open, setOpen] = useState<string | null>(null);
  if (!g || g.done) {
    return (
      <Screen title="Gauntlet" back="challenges">
        {g?.done && <p class="blurb">Last run: {g.wins} win{g.wins === 1 ? '' : 's'} with {FACTION_NAME[g.champion]}.</p>}
        <p class="blurb">Pick any champion, draft a 24-card deck two cards at a time, then fight up to seven opponents. The run ends at 7 wins or 2 losses. Entry is free.</p>
        <table class="rewards-table"><tr><th>Wins</th>{GAUNTLET_REWARDS.map((_, i) => <td>{i}</td>)}</tr><tr><th>Gold</th>{GAUNTLET_REWARDS.map((r) => <td>{r.gold}</td>)}</tr><tr><th>Packs</th>{GAUNTLET_REWARDS.map((r) => <td>{r.packs || '–'}</td>)}</tr></table>
        <h3>Choose a champion</h3>
        <div class="champ-grid">{FACTIONS.map((f: PlayFaction) => <ChampionCard f={f} onClick={() => setSave(startGauntlet(getSave(), f))} />)}</div>
      </Screen>
    );
  }
  if (g.offers) {
    return (
      <Screen title={`Draft ${g.picks.length / 2 + 1}/${GAUNTLET_PICKS}`} back="challenges">
        <p class="blurb">Take one pair. Press and hold a card for details.</p>
        <div class="offers">{g.offers.map((o, i) => (
          <div class="offer">
            <div class="offer-cards">{o.map((c) => <div onContextMenu={(e) => { e.preventDefault(); setOpen(c); }}><CardView id={c} /></div>)}</div>
            <button class="btn primary" data-offer={i} onClick={() => { sfx('tap'); setSave(gauntletPick(getSave(), i)); }}>Take these</button>
          </div>
        ))}</div>
        <p class="sub">Drafted so far: {g.picks.length}/{DECK_SIZE}{g.picks.length ? ' — ' + g.picks.map((c) => getCard(c).name).join(', ') : ''}</p>
        {open && <CardDetail id={open} onClose={() => setOpen(null)} />}
      </Screen>
    );
  }
  const opp = gauntletOpponent(g);
  return (
    <Screen title="Gauntlet" back="challenges">
      <div class="run-status"><strong data-run>{g.wins} wins · {g.losses} losses</strong><span>Next reward tier at this result: {GAUNTLET_REWARDS[g.wins].gold} gold</span></div>
      <p class="blurb">Next opponent: <b>{opp.side.name}</b> ({FACTION_NAME[opp.side.faction]}).</p>
      <button class="btn primary big" data-fight onClick={() => { const c = gauntletConfig(g); startBattle({ kind: 'gauntlet' }, c.config, c.ai, `Gauntlet fight ${g.wins + g.losses + 1}`); }}>Fight</button>
      <h3>Your deck</h3>
      <div class="card-grid">{g.picks.slice().sort((a, b) => getCard(a).cost - getCard(b).cost).map((c) => <CardView id={c} small onClick={() => setOpen(c)} />)}</div>
      {open && <CardDetail id={open} onClose={() => setOpen(null)} />}
    </Screen>
  );
}

export function Daily() {
  const s = useSave();
  const date = today(), d = dailyChallenge(date);
  const [open, setOpen] = useState<string | null>(null);
  const done = s.daily.lastWin === date;
  return (
    <Screen title="Daily challenge" back="challenges">
      <p class="blurb">{date} · streak {s.daily.streak}. Everyone gets the same deck, enemy and rule today. First win pays 50 gold.</p>
      <div class="enc-head"><div><strong>You play {CHAMPIONS[d.faction].name}</strong><div>against a {FACTION_NAME[d.enemy]} rival</div><div class="twist"><Icon name="info" /> {d.twist.name}: {d.twist.text}</div></div></div>
      <button class="btn primary big" data-fight onClick={() => startBattle({ kind: 'daily', date }, d.config, 'normal', 'Daily challenge', `${d.twist.name}: ${d.twist.text}`)}>{done ? 'Play again (no reward)' : 'Play'}</button>
      <h3>Today's deck</h3>
      <div class="card-grid">{d.deck.map((c) => <CardView id={c} small onClick={() => setOpen(c)} />)}</div>
      {open && <CardDetail id={open} onClose={() => setOpen(null)} />}
    </Screen>
  );
}

export function Quests() {
  const s = useSave();
  const d = today();
  return (
    <Screen title="Quests" back="home">
      <h3>Daily quests</h3>
      <div class="quest-list">{s.quests.active.map((q, i) => {
        const def = questDef(q.id), ready = q.progress >= def.goal;
        return (
          <div class={`quest ${ready ? 'ready' : ''}`}>
            <span class="grow"><strong>{def.text}</strong><small>{q.progress}/{def.goal} · {def.gold} gold</small><i class="bar"><b style={{ width: (100 * q.progress) / def.goal + '%' }} /></i></span>
            {ready ? <button class="btn primary" data-claim onClick={() => { sfx('rare'); setSave(claimQuest(getSave(), i)); }}>Claim</button>
              : <button class="btn" disabled={s.quests.rerolledOn === d} onClick={() => setSave(rerollQuest(getSave(), i, d))}>Reroll</button>}
          </div>
        );
      })}{!s.quests.active.length && <p>All done. A new quest arrives tomorrow.</p>}</div>
      <h3>Achievements</h3>
      <div class="quest-list">{ACHIEVEMENTS.map((a) => {
        const p = Math.min(a.goal, s.achievements[a.id] ?? 0), claimed = s.achievementsClaimed.includes(a.id), ready = p >= a.goal && !claimed;
        return (
          <div class={`quest ${ready ? 'ready' : ''} ${claimed ? 'claimed' : ''}`}>
            <span class="grow"><strong>{a.name}</strong><small>{a.text} · {a.shards} shards{a.goal > 1 ? ` · ${p}/${a.goal}` : ''}</small></span>
            {claimed ? <Icon name="check-mark" class="tick" /> : ready ? <button class="btn primary" onClick={() => { sfx('rare'); setSave(claimAchievement(getSave(), a.id)); }}>Claim</button> : null}
          </div>
        );
      })}</div>
    </Screen>
  );
}

export function Settings() {
  const s = useSave();
  const [modal, setModal] = useState<'export' | 'import' | 'reset' | 'credits' | null>(null);
  const [text, setText] = useState('');
  const set = (p: Partial<typeof s.settings>) => setSave((x) => ({ ...x, settings: { ...x.settings, ...p } }));
  const doImport = () => { const d = importSave(text); if (!d) { toast('That save text is not valid'); return; } setSave(d); flushSave(); setModal(null); toast('Save imported'); nav('home'); };
  return (
    <Screen title="Settings" back="home">
      <div class="settings">
        <label class="toggle"><input type="checkbox" checked={s.settings.sound} onChange={(e) => set({ sound: (e.target as HTMLInputElement).checked })} /> Sound</label>
        <label>Volume <input type="range" min="0" max="1" step="0.05" value={s.settings.volume} onInput={(e) => set({ volume: +(e.target as HTMLInputElement).value })} /></label>
        <label class="toggle"><input type="checkbox" checked={s.settings.animSpeed === 2} onChange={(e) => set({ animSpeed: (e.target as HTMLInputElement).checked ? 2 : 1 })} /> Fast animations (2×)</label>
        <label class="toggle"><input type="checkbox" checked={s.settings.reducedMotion} onChange={(e) => set({ reducedMotion: (e.target as HTMLInputElement).checked })} /> Reduced motion</label>
        <button class="btn" data-export onClick={() => { setText(exportSave(getSave())); setModal('export'); }}>Export save</button>
        <button class="btn" data-import onClick={() => { setText(''); setModal('import'); }}>Import save</button>
        <button class="btn" onClick={() => setModal('credits')}>Credits</button>
        <button class="btn danger" data-reset onClick={() => { setText(''); setModal('reset'); }}>Reset progress</button>
        <p class="sub">Wins {s.stats.wins} · Losses {s.stats.losses} · Packs opened {s.stats.packsOpened}</p>
      </div>
      {modal === 'export' && <Modal onClose={() => setModal(null)}><h2>Export save</h2><p>Copy this text and keep it somewhere safe.</p><textarea readOnly value={text} onFocus={(e) => (e.target as HTMLTextAreaElement).select()} />
        <button class="btn primary" onClick={() => { void navigator.clipboard?.writeText(text).then(() => toast('Copied')); }}>Copy</button>
        <a class="btn" download="wardens-of-vael-save.txt" href={'data:text/plain;charset=utf-8,' + encodeURIComponent(text)}>Download</a><button class="btn" onClick={() => setModal(null)}>Close</button></Modal>}
      {modal === 'import' && <Modal onClose={() => setModal(null)}><h2>Import save</h2><p>Paste exported save text. This replaces your current progress.</p><textarea value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
        <button class="btn danger" data-import-go disabled={!text.trim()} onClick={doImport}>Replace my progress</button><button class="btn" onClick={() => setModal(null)}>Cancel</button></Modal>}
      {modal === 'reset' && <Modal onClose={() => setModal(null)}><h2>Reset progress</h2><p>This deletes your collection, decks and story progress. Type <b>RESET</b> to confirm.</p><input value={text} onInput={(e) => setText((e.target as HTMLInputElement).value)} aria-label="Type RESET" />
        <button class="btn danger" data-reset-go disabled={text !== 'RESET'} onClick={() => { setSave(newSave(new Date().toISOString())); flushSave(); setModal(null); nav('start'); }}>Delete everything</button><button class="btn" onClick={() => setModal(null)}>Cancel</button></Modal>}
      {modal === 'credits' && <Modal onClose={() => setModal(null)}><h2>Credits</h2><p>Wardens of Vael — an original single-player card battler.</p>
        <p>Icons from <a href="https://game-icons.net" target="_blank" rel="noreferrer">game-icons.net</a> by Lorc, Delapouite and contributors, licensed <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>.</p>
        <button class="btn" onClick={() => setModal(null)}>Close</button></Modal>}
    </Screen>
  );
}
