import { useEffect, useState } from 'preact/hooks';

const parse = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
let guard: (() => boolean) | null = null;
/** A guard returns true to allow leaving the current screen. Used by the battle screen for "Concede?". */
export function setGuard(g: (() => boolean) | null) { guard = g; }
export function nav(path: string, opts: { force?: boolean; replace?: boolean } = {}) {
  if (!opts.force && guard && !guard()) return;
  if (opts.replace) location.replace('#/' + path); else location.hash = '#/' + path;
}
export function useRoute(): string[] {
  const [r, set] = useState(parse());
  useEffect(() => { const f = () => set(parse()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}
