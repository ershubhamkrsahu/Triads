export type TimeOfDay = "day" | "night";
export type Season = "spring" | "summer" | "autumn" | "winter";
export type UiTheme = "porcelain" | "dusk" | "matcha" | "sakura";

export type TimeSelection = "random" | TimeOfDay;
export type SeasonSelection = "random" | Season;

export const UI_THEMES: readonly UiTheme[] = ["porcelain", "dusk", "matcha", "sakura"];

export const UI_THEME_META: Record<
  UiTheme,
  { label: string; bg: string; accent: string; dark?: boolean }
> = {
  porcelain: { label: "Ivory", bg: "#FAF8F3", accent: "#6B9E78" },
  dusk: { label: "Dusk", bg: "#171F36", accent: "#7FC496", dark: true },
  matcha: { label: "Matcha", bg: "#EAF3E6", accent: "#4E8D65" },
  sakura: { label: "Sakura", bg: "#FDF1F4", accent: "#DF5F7E" },
};

export interface AtmosphereSelection {
  time: TimeSelection;
  season: SeasonSelection;
}

export interface ResolvedAtmosphere {
  timeOfDay: TimeOfDay;
  season: Season;
}

export const TIMES_OF_DAY: readonly TimeOfDay[] = ["day", "night"];
export const SEASONS: readonly Season[] = ["spring", "summer", "autumn", "winter"];

export const TIME_META: Record<TimeOfDay, { label: string; short: string }> = {
  day: { label: "Sunlit Day", short: "Day" },
  night: { label: "Lantern Night", short: "Night" },
};

export const SEASON_META: Record<Season, { label: string; tagline: string }> = {
  spring: { label: "Spring", tagline: "Sakura blooms" },
  summer: { label: "Summer", tagline: "Sunlit meadow" },
  autumn: { label: "Autumn", tagline: "Amber leaves" },
  winter: { label: "Winter", tagline: "Snowy pines" },
};

export function pickRandomTime(): TimeOfDay {
  return TIMES_OF_DAY[Math.floor(Math.random() * TIMES_OF_DAY.length)];
}

export function pickRandomSeason(): Season {
  return SEASONS[Math.floor(Math.random() * SEASONS.length)];
}

export function pickRandomAtmosphere(exclude?: ResolvedAtmosphere): ResolvedAtmosphere {
  if (!exclude) {
    return {
      timeOfDay: pickRandomTime(),
      season: pickRandomSeason(),
    };
  }
  const choices: ResolvedAtmosphere[] = [];
  for (const timeOfDay of TIMES_OF_DAY) {
    for (const season of SEASONS) {
      if (timeOfDay !== exclude.timeOfDay || season !== exclude.season) {
        choices.push({ timeOfDay, season });
      }
    }
  }
  return choices[Math.floor(Math.random() * choices.length)];
}
