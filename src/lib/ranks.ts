export const RANK_TIERS = [
  { name: "Seedling", min: 0, floor: 0 },
  { name: "Gardener", min: 800, floor: 0 },
  { name: "Bronze", min: 1100, floor: 0 },
  { name: "Silver", min: 1400, floor: 0 },
  { name: "Gold", min: 1700, floor: 0 },
  { name: "Platinum", min: 2600, floor: 0 },
  { name: "Master", min: 3000, floor: 0 },
] as const;

export type RankTier = (typeof RANK_TIERS)[number]["name"];

export const ELO_K = 32;
export const STARTING_ELO = 1000;
export const SEASON_ID = "season-1";
export const SEASON_NAME = "Season 1: Garden Bloom";
export const SEASON_ENDS_AT = "2027-01-09T23:59:59.000Z";

export function tierForElo(elo: number): RankTier {
  let current: RankTier = "Seedling";
  for (const tier of RANK_TIERS) {
    if (elo >= tier.min) current = tier.name;
  }
  return current;
}

export function tierInfo(tier: RankTier) {
  return RANK_TIERS.find((t) => t.name === tier) ?? RANK_TIERS[0];
}

export function nextTierForElo(elo: number) {
  for (const tier of RANK_TIERS) {
    if (tier.min > elo) return tier;
  }
  return null;
}

/** Human friendly rank with divisions, e.g. "Gold Rank II" at 2,450 Elo. */
export function rankDisplay(elo: number): string {
  const tier = tierForElo(elo);
  if (tier === "Master") return "Master";
  if (tier === "Gold") {
    if (elo < 2100) return "Gold Rank III";
    if (elo < 2500) return "Gold Rank II";
    return "Gold Rank I";
  }
  const info = tierInfo(tier);
  const next = nextTierForElo(elo);
  const upper = next ? next.min : info.min + 400;
  const span = Math.max(1, upper - info.min);
  const pos = (elo - info.min) / span;
  const division = pos < 1 / 3 ? "III" : pos < 2 / 3 ? "II" : "I";
  return `${tier} Rank ${division}`;
}

/** The next promotion target, e.g. "Platinum Rank I" at 2,600 Elo. */
export function nextRankDisplay(elo: number): string | null {
  const next = nextTierForElo(elo);
  if (!next) return null;
  return `${next.name} Rank I`;
}

export function nextRankProgress(elo: number) {
  const tier = tierInfo(tierForElo(elo));
  const next = nextTierForElo(elo);
  const threshold = next ? next.min : tier.min;
  const from = next ? tier.min : elo;
  const span = Math.max(1, threshold - from);
  const fraction = next ? Math.max(0, Math.min(1, (elo - from) / span)) : 1;
  return {
    tier: tier.name,
    currentLabel: rankDisplay(elo),
    nextLabel: nextRankDisplay(elo),
    nextTier: next?.name ?? null,
    floor: from,
    threshold,
    elo,
    remaining: next ? Math.max(0, threshold - elo) : 0,
    fraction,
  };
}

export function eloDeltas(eloX: number, eloO: number, outcome: "X" | "O" | "DRAW") {
  const expectedX = 1 / (1 + 10 ** ((eloO - eloX) / 400));
  const expectedO = 1 - expectedX;
  const scoreX = outcome === "X" ? 1 : outcome === "O" ? 0 : 0.5;
  const scoreO = 1 - scoreX;
  const deltaX = Math.round(ELO_K * (scoreX - expectedX));
  const deltaO = Math.round(ELO_K * (scoreO - expectedO));
  return {
    deltaX,
    deltaO,
    newX: Math.max(100, eloX + deltaX),
    newO: Math.max(100, eloO + deltaO),
  };
}

export function daysUntilSeasonEnd(now: Date = new Date()): number {
  const diff = new Date(SEASON_ENDS_AT).getTime() - now.getTime();
  return Math.max(0, Math.floor(diff / (24 * 60 * 60 * 1000)));
}

export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}
