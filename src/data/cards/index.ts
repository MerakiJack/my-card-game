import type { CardDef, CardId } from '../../engine/types';
import { NEUTRAL } from './neutral';
import { EMBERKIN } from './emberkin';
import { VERDANT } from './verdant';
import { TIDEBORN } from './tideborn';
import { HOLLOW } from './hollow';
import { TOKENS } from './tokens';
import { BOSS } from './boss';

export const ALL_CARDS: CardDef[] = [...NEUTRAL, ...EMBERKIN, ...VERDANT, ...TIDEBORN, ...HOLLOW, ...TOKENS, ...BOSS];
export const CARDS: Record<CardId, CardDef> = Object.fromEntries(ALL_CARDS.map((c) => [c.id, c]));
export const COLLECTIBLE: CardDef[] = ALL_CARDS.filter((c) => c.collectible);
export function getCard(id: CardId): CardDef {
  const c = CARDS[id];
  if (!c) throw new Error('Unknown card: ' + id);
  return c;
}
