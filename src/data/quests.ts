export type Stat = 'wins' | 'spells' | 'minions' | 'faceDamage' | 'kills' | 'skills' | 'storyWins' | 'challengeWins' | 'cardsPlayed' | 'packs' | 'healing' | 'bigMinions';
export interface QuestDef { id: string; text: string; stat: Stat; goal: number; gold: number }
export const QUESTS: QuestDef[] = [
  { id: 'win2', text: 'Win 2 battles', stat: 'wins', goal: 2, gold: 40 },
  { id: 'win4', text: 'Win 4 battles', stat: 'wins', goal: 4, gold: 70 },
  { id: 'spells15', text: 'Play 15 spells', stat: 'spells', goal: 15, gold: 40 },
  { id: 'minions25', text: 'Play 25 minions', stat: 'minions', goal: 25, gold: 40 },
  { id: 'face30', text: 'Deal 30 damage to enemy champions', stat: 'faceDamage', goal: 30, gold: 50 },
  { id: 'kills20', text: 'Destroy 20 enemy minions', stat: 'kills', goal: 20, gold: 50 },
  { id: 'skills8', text: 'Use your champion skill 8 times', stat: 'skills', goal: 8, gold: 40 },
  { id: 'story2', text: 'Win 2 story battles', stat: 'storyWins', goal: 2, gold: 50 },
  { id: 'chal2', text: 'Win 2 challenge battles (Trials, Gauntlet or Daily)', stat: 'challengeWins', goal: 2, gold: 60 },
  { id: 'cards40', text: 'Play 40 cards', stat: 'cardsPlayed', goal: 40, gold: 50 },
  { id: 'heal15', text: 'Restore 15 health to your champion', stat: 'healing', goal: 15, gold: 40 },
  { id: 'big5', text: 'Play 5 minions that cost 5 or more', stat: 'bigMinions', goal: 5, gold: 40 },
];
export const questDef = (id: string) => QUESTS.find((q) => q.id === id)!;
