import { ICONS } from './icons';
import { hashString } from '../../engine/rng';
import type { CardDef, Faction } from '../../engine/types';

export function ICON(name: string) { return name; }
export function Icon({ name, size, class: cls }: { name: string; size?: number | string; class?: string }) {
  return <svg class={'icon ' + (cls ?? '')} viewBox="0 0 512 512" width={size ?? '1em'} height={size ?? '1em'} fill="currentColor" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] ?? '' }} />;
}
export const FACTION_COLOR: Record<Faction, string> = { emberkin: '#d9542b', verdant: '#4c9a52', tideborn: '#3b8fc4', hollow: '#8a5fb5', neutral: '#9a8f7a' };

/** Card art: the card's own icon over a faction gradient with a deterministic backdrop pattern. */
export function CardArt({ card, faction, icon }: { card?: CardDef; faction?: Faction; icon?: string }) {
  const f = card?.faction ?? faction ?? 'neutral', name = card?.icon ?? icon ?? 'crown';
  const h = hashString(card?.id ?? name), col = FACTION_COLOR[f];
  const a = h % 360, r1 = 20 + (h >>> 4) % 30, x = 20 + (h >>> 9) % 60, y = 15 + (h >>> 13) % 50;
  const gid = 'g' + (h % 100000);
  return (
    <svg class="art" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id={gid} cx={x + '%'} cy={y + '%'} r="85%"><stop offset="0" stop-color={col} stop-opacity="0.95" /><stop offset="1" stop-color="#11141b" /></radialGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${gid})`} />
      <g opacity="0.16" fill="none" stroke="#fff" stroke-width="1.2" transform={`rotate(${a} 50 50)`}>
        <circle cx="50" cy="50" r={r1} /><circle cx="50" cy="50" r={r1 + 16} /><path d={`M-20 ${y} L120 ${100 - y} M-20 ${100 - x} L120 ${x}`} />
      </g>
      <g transform="translate(18 18) scale(0.125)" style="color:#000" opacity="0.35" dangerouslySetInnerHTML={{ __html: ICONS[name] ?? '' }} />
      <g transform="translate(16 15) scale(0.133)" style="color:#f6efe0" dangerouslySetInnerHTML={{ __html: ICONS[name] ?? '' }} />
    </svg>
  );
}
