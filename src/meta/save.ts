import type { CardId, GameState } from '../engine/types';
import type { AiLevel } from '../engine/ai';
import type { PlayFaction } from '../data/champions';
import { CHAMPIONS, FACTIONS } from '../data/champions';
import { STARTER_DECKS } from '../data/starterDecks';

export interface Deck { id: string; name: string; champion: PlayFaction; cards: CardId[]; starter?: boolean }
export interface QuestState { id: string; progress: number }
export interface GauntletRun { champion: PlayFaction; picks: CardId[]; offers: CardId[][] | null; wins: number; losses: number; seed: number; done: boolean }
export type BattleContext =
  | { kind: 'story'; encounter: number; heroic: boolean }
  | { kind: 'trial'; puzzle: number }
  | { kind: 'gauntlet' }
  | { kind: 'daily'; date: string };
export interface SavedBattle { state: GameState; context: BattleContext; ai: AiLevel; title: string; note: string; stats: Record<string, number | boolean> }
export interface Settings { sound: boolean; volume: number; animSpeed: 1 | 2; reducedMotion: boolean }

export interface SaveData {
  version: 1;
  createdAt: string;
  started: boolean;
  gold: number; shards: number;
  collection: Record<CardId, number>;
  decks: Deck[];
  champions: PlayFaction[];
  campaign: { cleared: number[]; heroicCleared: number[] };
  trials: number[];
  gauntlet: GauntletRun | null;
  daily: { lastWin: string | null; streak: number };
  quests: { active: QuestState[]; lastGranted: string; rerolledOn: string | null };
  achievements: Record<string, number>;
  achievementsClaimed: string[];
  stats: { wins: number; losses: number; packsOpened: number; packsSinceLegendary: number };
  rngCounter: number;
  battle: SavedBattle | null;
  settings: Settings;
  cardBack: 'default' | 'crownbearer';
  pendingLegendary: boolean;
}

export const SAVE_KEY = 'wov.save';
export const CORRUPT_KEY = 'wov.save.corrupt';

export function newSave(now: string): SaveData {
  return {
    version: 1, createdAt: now, started: false, gold: 100, shards: 0, collection: {}, decks: [], champions: [],
    campaign: { cleared: [], heroicCleared: [] }, trials: [], gauntlet: null, daily: { lastWin: null, streak: 0 },
    quests: { active: [], lastGranted: '', rerolledOn: null }, achievements: {}, achievementsClaimed: [],
    stats: { wins: 0, losses: 0, packsOpened: 0, packsSinceLegendary: 0 }, rngCounter: 0, battle: null,
    settings: { sound: true, volume: 0.5, animSpeed: 1, reducedMotion: false }, cardBack: 'default', pendingLegendary: false,
  };
}

export const starterDeck = (f: PlayFaction): Deck => ({ id: 'starter-' + f, name: CHAMPIONS[f].title + ' Starter', champion: f, cards: STARTER_DECKS[f].slice(), starter: true });

/** Adds a champion and the cards of its starter deck (never lowering counts already owned). */
export function unlockChampion(s: SaveData, f: PlayFaction): SaveData {
  if (s.champions.includes(f)) return s;
  const collection = { ...s.collection };
  const need: Record<string, number> = {};
  for (const c of STARTER_DECKS[f]) need[c] = (need[c] ?? 0) + 1;
  for (const [c, n] of Object.entries(need)) collection[c] = Math.max(collection[c] ?? 0, n);
  return { ...s, champions: [...s.champions, f], collection, decks: [...s.decks, starterDeck(f)] };
}

/** Each migration upgrades from its index + 1 to the next version. Only v1 exists so far. */
export const MIGRATIONS: ((d: any) => any)[] = [];

export function validateSave(d: any): d is SaveData {
  return !!d && typeof d === 'object' && d.version === 1 && typeof d.gold === 'number' && typeof d.shards === 'number'
    && d.collection && typeof d.collection === 'object' && Array.isArray(d.decks) && Array.isArray(d.champions)
    && d.champions.every((c: any) => (FACTIONS as readonly string[]).includes(c))
    && d.campaign && Array.isArray(d.campaign.cleared) && Array.isArray(d.trials) && d.stats && d.settings && d.quests && Array.isArray(d.quests.active);
}

export function parseSave(raw: string): SaveData | null {
  try {
    let d = JSON.parse(raw);
    while (d && typeof d.version === 'number' && d.version < 1 + MIGRATIONS.length) d = MIGRATIONS[d.version - 1](d);
    if (!validateSave(d)) return null;
    return { ...newSave(d.createdAt), ...d, settings: { ...newSave('').settings, ...d.settings } };
  } catch { return null; }
}

export interface Storage { getItem(k: string): string | null; setItem(k: string, v: string): void }
export function loadGame(store: Storage, now: string): SaveData {
  const raw = store.getItem(SAVE_KEY);
  if (raw == null) return newSave(now);
  const d = parseSave(raw);
  if (d) return d;
  store.setItem(CORRUPT_KEY, raw);
  return newSave(now);
}
const b64 = (s: string) => btoa(unescape(encodeURIComponent(s)));
const unb64 = (s: string) => decodeURIComponent(escape(atob(s)));
export const exportSave = (s: SaveData): string => b64(JSON.stringify({ ...s, battle: null }));
export function importSave(text: string): SaveData | null {
  try { return parseSave(unb64(text.trim())); } catch { return null; }
}
