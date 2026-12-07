import type { CardId } from '../engine/types';
import type { PlayFaction } from './champions';

const x2 = (...ids: CardId[]) => ids.flatMap((i) => [i, i]);
export const STARTER_DECKS: Record<PlayFaction, CardId[]> = {
  emberkin: [
    ...x2('cinder-imp', 'spark', 'flamewhip-adept', 'kiln-hound', 'firebolt', 'magma-brute'),
    ...x2('tinker-apprentice', 'road-warden', 'pit-fighter', 'storm-rider', 'gravel-golem'), 'caravan-guard', 'lorekeeper',
  ],
  verdant: [
    ...x2('seedcaller', 'nurture', 'moss-tender', 'snare', 'thornback-boar', 'vine-lasher'),
    ...x2('shield-novice', 'road-warden', 'caravan-guard', 'lorekeeper'), 'ironbark-sentinel', 'market-alchemist', 'gravel-golem', 'hill-giant',
  ],
  tideborn: [
    ...x2('chill-touch', 'frostscale-minnow', 'brine-scholar', 'shell-guardian', 'foresight', 'glacier-turtle'),
    ...x2('lantern-sprite', 'tinker-apprentice', 'road-warden', 'caravan-guard', 'gravel-golem'), 'pit-fighter', 'lorekeeper',
  ],
  hollow: [
    ...x2('bone-rattler', 'crypt-bat', 'dark-bargain', 'pallid-acolyte', 'wither'), 'sepulcher-knight', 'siphon-life',
    ...x2('gutter-rat', 'road-warden', 'tinker-apprentice', 'alley-stalker'), 'pit-fighter', 'caravan-guard', 'storm-rider', 'gravel-golem',
  ],
};
