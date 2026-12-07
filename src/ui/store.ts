import { useEffect, useState } from 'preact/hooks';
import { loadGame, newSave, SAVE_KEY, type SaveData } from '../meta/save';
import { grantDailyQuests } from '../meta/progress';

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

let state: SaveData;
try { state = loadGame(localStorage, new Date().toISOString()); } catch { state = newSave(new Date().toISOString()); }
if (state.started) state = grantDailyQuests(state, today());
const subs = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

export function flushSave() {
  if (timer) { clearTimeout(timer); timer = null; }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* storage full or unavailable */ }
}
/** The one place saves are written: debounced, flushed when the page is hidden. */
function saveGame() { if (!timer) timer = setTimeout(flushSave, 250); }
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
addEventListener('pagehide', flushSave);

export const getSave = () => state;
export function setSave(next: SaveData | ((s: SaveData) => SaveData)) {
  state = typeof next === 'function' ? next(state) : next;
  saveGame();
  subs.forEach((f) => f());
}
export function useSave(): SaveData {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return state;
}

// ---- toasts ----
let toasts: { id: number; text: string }[] = [];
const tsubs = new Set<() => void>();
let tid = 0;
export function toast(text: string) {
  const id = ++tid;
  toasts = [...toasts.slice(-2), { id, text }];
  tsubs.forEach((f) => f());
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); tsubs.forEach((f) => f()); }, 2600);
}
export function useToasts() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set((n) => n + 1); tsubs.add(f); return () => { tsubs.delete(f); }; }, []);
  return toasts;
}
