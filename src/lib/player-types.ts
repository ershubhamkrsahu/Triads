export interface PlayerProfile {
  id: string;
  username: string;
  name: string | null;
  email: string | null;
  image: string | null;
  isGuest: boolean;
  level: number;
  xp: number;
  xpIntoLevel: number;
  xpForLevel: number;
  coins: number;
  elo: number;
  peakElo: number;
  rankTier: string;
  rankLabel: string;
  nextRankLabel: string | null;
  nextTierElo: number;
  region: string;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  winStreak: number;
  bestStreak: number;
  totalHops: number;
  favoritePiece: string;
  equippedBoardSkin: string;
  equippedPieceSkin: string;
  soundEnabled: boolean;
  createdAt: string;
}

export interface RecentMatch {
  id: string;
  mode: string;
  aiDifficulty: string | null;
  result: "WIN" | "LOSS" | "DRAW";
  opponent: string;
  playerSide: string;
  scoreLabel: string;
  movesCount: number;
  durationSec: number;
  eloDelta: number;
  createdAt: string;
}

export interface QuestView {
  id: string;
  key: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  xpReward: number;
  coinReward: number;
  completed: boolean;
  claimed: boolean;
  resetDate: string;
}

export interface MatchRewardSummary {
  xp: number;
  coins: number;
  levelUps: number;
  bonusCoins: number;
  eloDelta: number;
  newLevel: number;
}

export interface PlayerMeResponse {
  player: PlayerProfile | null;
  recentMatches: RecentMatch[];
  quests: QuestView[];
  mockAuth: boolean;
  googleAuthConfigured: boolean;
}

export interface MergeGuestResponse {
  merged: boolean;
  player: PlayerProfile | null;
  migrated?: {
    matches: number;
    quests: number;
    inventory: number;
    xp: number;
    coins: number;
  };
}
