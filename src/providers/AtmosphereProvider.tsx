"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  pickRandomAtmosphere,
  pickRandomSeason,
  pickRandomTime,
  UI_THEMES,
  type ResolvedAtmosphere,
  type Season,
  type SeasonSelection,
  type TimeOfDay,
  type TimeSelection,
  type UiTheme,
} from "@/lib/atmosphere";

const THEME_STORAGE_KEY = "triad-website-theme-v1";

function loadStoredUiTheme(): UiTheme {
  if (typeof window === "undefined") return "porcelain";
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return UI_THEMES.includes(raw as UiTheme) ? (raw as UiTheme) : "porcelain";
  } catch {
    return "porcelain";
  }
}

interface AtmosphereContextValue {
  timeSelection: TimeSelection;
  seasonSelection: SeasonSelection;
  timeOfDay: TimeOfDay;
  season: Season;
  uiTheme: UiTheme;
  ready: boolean;
  menuLaunchSeq: number;
  setTimeSelection: (next: TimeSelection) => void;
  setSeasonSelection: (next: SeasonSelection) => void;
  setUiTheme: (next: UiTheme) => void;
  reroll: () => void;
}

const AtmosphereContext = createContext<AtmosphereContextValue | null>(null);

export function AtmosphereProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [timeSelection, setTimeSelectionState] = useState<TimeSelection>("random");
  const [seasonSelection, setSeasonSelectionState] = useState<SeasonSelection>("random");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>("day");
  const [season, setSeason] = useState<Season>("spring");
  const [uiTheme, setUiThemeState] = useState<UiTheme>("porcelain");
  const [ready, setReady] = useState(false);
  const [menuLaunchSeq, setMenuLaunchSeq] = useState(0);
  const initializedRef = useRef(false);
  const prevPathRef = useRef<string | null>(null);
  const currentRef = useRef<ResolvedAtmosphere>({ timeOfDay: "day", season: "spring" });

  useEffect(() => {
    currentRef.current = { timeOfDay, season };
    if (typeof document === "undefined") return;
    document.documentElement.dataset.time = timeOfDay;
    document.documentElement.dataset.season = season;
  }, [timeOfDay, season]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset.uiTheme = uiTheme;
  }, [uiTheme]);

  // Always roll a fresh random Day/Night cycle & Season on initial load and
  // every time the player lands on Main Menu (zero persistence).
  useEffect(() => {
    const enteringMenu = pathname === "/" && prevPathRef.current !== "/";
    prevPathRef.current = pathname;
    if (initializedRef.current && !enteringMenu) return;

    const raf = window.requestAnimationFrame(() => {
      const rolled = pickRandomAtmosphere(
        initializedRef.current ? currentRef.current : undefined
      );
      if (!initializedRef.current) {
        setUiThemeState(loadStoredUiTheme());
      }
      initializedRef.current = true;
      setTimeSelectionState("random");
      setSeasonSelectionState("random");
      setTimeOfDay(rolled.timeOfDay);
      setSeason(rolled.season);
      setReady(true);
      if (pathname === "/") {
        setMenuLaunchSeq((seq) => seq + 1);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [pathname]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted || window.location.pathname !== "/") return;
      const rolled = pickRandomAtmosphere(currentRef.current);
      setTimeSelectionState("random");
      setSeasonSelectionState("random");
      setTimeOfDay(rolled.timeOfDay);
      setSeason(rolled.season);
      setMenuLaunchSeq((seq) => seq + 1);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  const setTimeSelection = useCallback((next: TimeSelection) => {
    setTimeSelectionState(next);
    setTimeOfDay(next === "random" ? pickRandomTime() : next);
  }, []);

  const setSeasonSelection = useCallback((next: SeasonSelection) => {
    setSeasonSelectionState(next);
    setSeason(next === "random" ? pickRandomSeason() : next);
  }, []);

  const setUiTheme = useCallback((next: UiTheme) => {
    setUiThemeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const reroll = useCallback(() => {
    setTimeSelectionState("random");
    setSeasonSelectionState("random");
    const next = pickRandomAtmosphere(currentRef.current);
    setTimeOfDay(next.timeOfDay);
    setSeason(next.season);
  }, []);

  const value = useMemo<AtmosphereContextValue>(
    () => ({
      timeSelection,
      seasonSelection,
      timeOfDay,
      season,
      uiTheme,
      ready,
      menuLaunchSeq,
      setTimeSelection,
      setSeasonSelection,
      setUiTheme,
      reroll,
    }),
    [
      timeSelection,
      seasonSelection,
      timeOfDay,
      season,
      uiTheme,
      ready,
      menuLaunchSeq,
      setTimeSelection,
      setSeasonSelection,
      setUiTheme,
      reroll,
    ]
  );

  return <AtmosphereContext.Provider value={value}>{children}</AtmosphereContext.Provider>;
}

const FALLBACK: AtmosphereContextValue = {
  timeSelection: "random",
  seasonSelection: "random",
  timeOfDay: "day",
  season: "spring",
  uiTheme: "porcelain",
  ready: false,
  menuLaunchSeq: 0,
  setTimeSelection: () => undefined,
  setSeasonSelection: () => undefined,
  setUiTheme: () => undefined,
  reroll: () => undefined,
};

export function useAtmosphere(): AtmosphereContextValue {
  const ctx = useContext(AtmosphereContext);
  return ctx ?? FALLBACK;
}
