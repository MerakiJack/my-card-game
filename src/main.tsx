import { render } from 'preact';
import './styles/main.css';
import { useEffect } from 'preact/hooks';
import { nav, useRoute } from './ui/router';
import { useSave, useToasts } from './ui/store';
import { Battle } from './ui/screens/Battle';
import { Campaign, EncounterScreen, Home, Start } from './ui/screens/Main';
import { Collection, DeckBuilder, Decks, Legendary, Shop } from './ui/screens/Collection';
import { Challenges, Daily, Gauntlet, Quests, Settings, Trials } from './ui/screens/Modes';

function App() {
  const r = useRoute(), s = useSave(), toasts = useToasts();
  const page = !s.started ? 'start' : r[0] ?? 'home';
  useEffect(() => { if (s.started && (r[0] === 'start' || !r[0])) nav('home', { replace: true, force: true }); }, [s.started, r[0]]);
  let el;
  switch (page) {
    case 'start': el = <Start />; break;
    case 'campaign': el = <Campaign chapter={+(r[1] ?? 1)} />; break;
    case 'encounter': el = <EncounterScreen key={r[1]} id={+r[1]} heroic={r[2] === 'h'} />; break;
    case 'battle': el = <Battle />; break;
    case 'collection': el = <Collection />; break;
    case 'decks': el = <Decks />; break;
    case 'deck': el = <DeckBuilder id={r[1]} />; break;
    case 'shop': el = <Shop />; break;
    case 'legendary': el = <Legendary />; break;
    case 'challenges': el = <Challenges />; break;
    case 'trials': el = <Trials />; break;
    case 'gauntlet': el = <Gauntlet />; break;
    case 'daily': el = <Daily />; break;
    case 'quests': el = <Quests />; break;
    case 'settings': el = <Settings />; break;
    default: el = <Home />;
  }
  return <>{el}<div class="toasts">{toasts.map((t) => <div class="toast" key={t.id}>{t.text}</div>)}</div></>;
}
render(<App />, document.getElementById('app')!);
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => { void navigator.serviceWorker.register('./sw.js').catch(() => {}); });
