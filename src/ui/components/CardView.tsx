import { getCard } from '../../data/cards';
import { FACTION_NAME } from '../../data/champions';
import { describe, KEYWORD_HELP } from '../../engine/describe';
import type { CardDef, CardId } from '../../engine/types';
import { CardArt } from '../art/Icon';
import { getSave } from '../store';

export const RARITY_NAME = { C: 'Common', R: 'Rare', E: 'Epic', L: 'Legendary' } as const;

export function CardView({ id, cost, small, count, dim, onClick, class: cls, back }: {
  id: CardId; cost?: number; small?: boolean; count?: number; dim?: boolean; onClick?: (e: MouseEvent) => void; class?: string; back?: boolean;
}) {
  const c = getCard(id);
  if (back) return <div class={`card back ${getSave().cardBack === 'crownbearer' ? 'crown' : ''} ${small ? 'small' : ''} ${cls ?? ''}`} onClick={onClick} />;
  const cst = cost ?? c.cost;
  return (
    <div class={`card f-${c.faction} r-${c.rarity} ${small ? 'small' : ''} ${dim ? 'dim' : ''} ${cls ?? ''}`} onClick={onClick} data-card={id}>
      <div class="card-art"><CardArt card={c} /></div>
      <div class={`gem cost ${cst < c.cost ? 'good' : cst > c.cost ? 'bad' : ''}`}>{cst}</div>
      <div class="card-name">{c.name}</div>
      {!small && <div class="card-type"><span class={`rar rar-${c.rarity}`} />{c.collectible ? RARITY_NAME[c.rarity] : 'Special'} · {FACTION_NAME[c.faction]} {c.type === 'spell' ? 'Spell' : 'Minion'}</div>}
      {!small && <div class="card-text">{describe(c)}</div>}
      {c.type === 'minion' && <><div class="gem atk">{c.attack}</div><div class="gem hp">{c.health}</div></>}
      {small && c.type === 'spell' && <div class="spell-tag">Spell</div>}
      {count != null && <div class="count">×{count}</div>}
    </div>
  );
}

export function keywordHelp(c: CardDef, extra: string[] = []): string[] {
  const out: string[] = [];
  const text = describe(c);
  for (const k of c.keywords ?? []) out.push(KEYWORD_HELP[k]);
  for (const k of extra) if (!(c.keywords ?? []).includes(k as any) && (KEYWORD_HELP as any)[k]) out.push((KEYWORD_HELP as any)[k]);
  if (/Deploy:/.test(text)) out.push(KEYWORD_HELP.deploy);
  if (/Last Breath:/.test(text)) out.push(KEYWORD_HELP.lastBreath);
  if (/Stun/.test(text) && !extra.includes('stun')) out.push(KEYWORD_HELP.stun);
  for (const k of ['Guard', 'Swift', 'Ward', 'Venom', 'Leech', 'Veil', 'Fury', 'Blitz'] as const) {
    const key = k.toLowerCase() as keyof typeof KEYWORD_HELP;
    if (new RegExp('with ' + k).test(text) && !out.includes(KEYWORD_HELP[key])) out.push(KEYWORD_HELP[key]);
  }
  return out;
}

export function Modal({ onClose, children, class: cls }: { onClose?: () => void; children: any; class?: string }) {
  return (
    <div class="modal-back" onClick={onClose}>
      <div class={'modal ' + (cls ?? '')} onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}
export function CardDetail({ id, onClose, children, extra }: { id: CardId; onClose: () => void; children?: any; extra?: string[] }) {
  const c = getCard(id);
  return (
    <Modal onClose={onClose} class="detail">
      <CardView id={id} />
      <div class="detail-side">
        {keywordHelp(c, extra).map((h) => <p class="kw-help">{h}</p>)}
        {children}
        <button class="btn" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}
