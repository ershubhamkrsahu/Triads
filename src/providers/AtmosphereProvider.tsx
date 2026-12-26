"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  pickRandomAtmosphere,
  pickRandomSeason,
  pickRandomTime,
  type AtmosphereSelection,
  type Season,
  type SeasonSelection,
  type TimeOfDay,
  type TimeSelection,
} from "@/lib/atmosphere";

const STORAGE_KEY = "triad-garden-atmosphere-v1";

interface AtmosphereContextValue {
  timeSelection: TimeSelection;
  seasonSelection: SeasonSelection;
  timeOfDay: TimeOfDay;
  season: Season;
  ready: boolean;
  setTimeSelection: (next: TimeSelection) => void;
  setSeasonSelection: (next: SeasonSelection) => void;
  reroll: () => void;
}

const AtmosphereContext = createContext<AtmosphereContextValue | null>(null);

function loadStoredPrefs(): AtmosphereSelection {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { time: "random", season: "random" };
    const parsed = JSON.parse(raw) as Partial<AtmosphereSelection>;
    const time: TimeSelection =
      parsed.time === "day" || parsed.time === "night" || parsed.time === "random"
        ? parsed.time
        : "random";
    const season: SeasonSelection =
      parsed.season === "spring" ||
      parsed.season === "summer" ||
      parsed.season === "autumn" ||
      parsed.season === "winter" ||
      parsed.season === "random"
        ? parsed.season
        : "random";
    return { time, season };
  } catch {
    return { time: "random", season: "random" };
  }
}

function savePrefs(prefs: AtmosphereSelection) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function AtmosphereProvider({ children }: { children: ReactNode }) {
  const [timeSelection, setTimeSelectionState] = useState<TimeSelection>("random");
  const [seasonSelection, setSeasonSelectionState] = useState<SeasonSelection>("random");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>("day");
  const [season, setSeason] = useState<Season>("spring");
  const [ready, setReady] = useState(false);

  // Initialize once on client mount via RAF to avoid SSR hydration mismatches
  // and avoid synchronous setState in effect while rolling random Day/Night + Season.
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      const prefs = loadStoredPrefs();
      const rolled = pickRandomAtmosphere();
      setTimeSelectionState(prefs.time);
      setSeasonSelectionState(prefs.season);
      setTimeOfDay(prefs.time === "random" ? rolled.timeOfDay : prefs.time);
      setSeason(prefs.season === "random" ? rolled.season : prefs.season);
      setReady(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset.time = timeOfDay;
    document.documentElement.dataset.season = season;
  }, [timeOfDay, season]);

  const setTimeSelection = useCallback(
    (next: TimeSelection) => {
      setTimeSelectionState(next);
      savePrefs({ time: next, season: seasonSelection });
      setTimeOfDay(next === "random" ? pickRandomTime() : next);
    },
    [seasonSelection]
  );

  const setSeasonSelection = useCallback(
    (next: SeasonSelection) => {
      setSeasonSelectionState(next);
      savePrefs({ time: timeSelection, season: next });
      setSeason(next === "random" ? pickRandomSeason() : next);
    },
    [timeSelection]
  );

  const reroll = useCallback(() => {
    setTimeSelectionState("random");
    setSeasonSelectionState("random");
    savePrefs({ time: "random", season: "random" });
    const next = pickRandomAtmosphere();
    setTimeOfDay(next.timeOfDay);
    setSeason(next.season);
  }, []);

  const value = useMemo<AtmosphereContextValue>(
    () => ({
      timeSelection,
      seasonSelection,
      timeOfDay,
      season,
      ready,
      setTimeSelection,
      setSeasonSelection,
      reroll,
    }),
    [timeSelection, seasonSelection, timeOfDay, season, ready, setTimeSelection, setSeasonSelection, reroll]
  );

  return <AtmosphereContext.Provider value={value}>{children}</AtmosphereContext.Provider>;
}

const FALLBACK: AtmosphereContextValue = {
  timeSelection: "random",
  seasonSelection: "random",
  timeOfDay: "day",
  season: "spring",
  ready: false,
  setTimeSelection: () => undefined,
  setSeasonSelection: () => undefined,
  reroll: () => undefined,
};

export function useAtmosphere(): AtmosphereContextValue {
  const ctx = useContext(AtmosphereContext);
  return ctx ?? FALLBACK;
}
