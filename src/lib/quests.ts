export interface DailyQuestDef {
  key: string;
  title: string;
  description: string;
  target: number;
  xpReward: number;
  coinReward: number;
}

/** Three daily quests are generated per user, per UTC day. */
export const DAILY_QUESTS: DailyQuestDef[] = [
  {
    key: "WIN_ONLINE_1",
    title: "Win 1 match online",
    description: "Win a ranked or private online match in the garden.",
    target: 1,
    xpReward: 100,
    coinReward: 50,
  },
  {
    key: "HOP_5_PIECES",
    title: "Hop 5 pieces in one game",
    description: "Lift and relocate pieces across your matches today.",
    target: 5,
    xpReward: 40,
    coinReward: 20,
  },
  {
    key: "PLAY_3_MATCHES",
    title: "Play 3 matches",
    description: "Finish three games in any mode.",
    target: 3,
    xpReward: 60,
    coinReward: 30,
  },
];

export const QUEST_BY_KEY: Record<string, DailyQuestDef> = Object.fromEntries(
  DAILY_QUESTS.map((q) => [q.key, q])
);

export const LEVEL_STEP_XP = 250;

export function levelFromXp(xp: number): number {
  return Math.floor(Math.max(0, xp) / LEVEL_STEP_XP) + 1;
}

export function xpProgress(xp: number) {
  const into = Math.max(0, xp) % LEVEL_STEP_XP;
  return { into, needed: LEVEL_STEP_XP, percent: Math.round((into / LEVEL_STEP_XP) * 100) };
}
