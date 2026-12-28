"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Flower2, Leaf, Moon, Shuffle, Snowflake, Sun } from "lucide-react";
import { useAtmosphere } from "@/providers/AtmosphereProvider";
import { useAudio } from "@/providers/AudioProvider";
import {
  SEASON_META,
  SEASONS,
  TIME_META,
  UI_THEME_META,
  UI_THEMES,
  type SeasonSelection,
  type TimeSelection,
} from "@/lib/atmosphere";
import { panelReveal, SPRING_TACTILE } from "@/lib/motion";

const SEASON_ICONS = {
  spring: Flower2,
  summer: Sun,
  autumn: Leaf,
  winter: Snowflake,
} as const;

const TIME_OPTIONS: Array<{ id: TimeSelection; label: string }> = [
  { id: "random", label: "Random" },
  { id: "day", label: "Day" },
  { id: "night", label: "Night" },
];

const SEASON_OPTIONS: Array<{ id: SeasonSelection; label: string }> = [
  { id: "random", label: "Auto" },
  ...SEASONS.map((s) => ({ id: s, label: SEASON_META[s].label })),
];

export default function AtmospherePill() {
  const {
    timeSelection,
    seasonSelection,
    timeOfDay,
    season,
    uiTheme,
    setTimeSelection,
    setSeasonSelection,
    setUiTheme,
    reroll,
  } = useAtmosphere();
  const { playChime } = useAudio();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [rollCount, setRollCount] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const reveal = panelReveal(reduced);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const SeasonIcon = SEASON_ICONS[season];
  const TimeIcon = timeOfDay === "night" ? Moon : Sun;
  const isRandom = timeSelection === "random" && seasonSelection === "random";

  const hover = reduced ? undefined : { y: -1 };
  const tap = reduced ? undefined : { y: 1, scale: 0.96 };

  return (
    <div className={`atmosphere-pill-wrap${open ? " is-open" : ""}`} ref={rootRef}>
      <motion.button
        type="button"
        className={`atmosphere-circle-pill atmosphere-circle-pill--${timeOfDay}`}
        aria-label={`Theme: ${TIME_META[timeOfDay].short} (${SEASON_META[season].label}), open theme menu`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="atmosphere-popover-menu"
        title={`Theme: ${TIME_META[timeOfDay].short} (${SEASON_META[season].label})`}
        onClick={() => {
          playChime(open ? "click" : "whoosh");
          setOpen((v) => !v);
        }}
        whileHover={hover}
        whileTap={tap}
        transition={SPRING_TACTILE}
      >
        <TimeIcon size={15} className="atmosphere-pill__time-icon" aria-hidden="true" />
        <SeasonIcon size={14} className="atmosphere-pill__season-icon" aria-hidden="true" />
        <span className="atmosphere-circle-pill__label">
          Theme: {TIME_META[timeOfDay].short} ({SEASON_META[season].label})
        </span>
        <ChevronDown
          size={13}
          className={`atmosphere-pill__chev${open ? " is-open" : ""}`}
          aria-hidden="true"
        />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            id="atmosphere-popover-menu"
            className="music-popover atmosphere-popover"
            role="dialog"
            aria-label="Garden sky and season"
            initial={reveal.initial}
            animate={reveal.animate}
            exit={reveal.exit}
            transition={reveal.transition}
          >
            <div className="atmosphere-popover__head">
              <div>
                <span className="music-popover__eyebrow">Garden World</span>
                <strong className="music-popover__now">
                  {TIME_META[timeOfDay].label} · {SEASON_META[season].label}
                </strong>
                <span className="atmosphere-popover__sub">
                  {SEASON_META[season].tagline}
                  {isRandom ? " · Random roll" : ""}
                </span>
              </div>
              <motion.button
                type="button"
                className="atmosphere-reroll-btn"
                aria-label="Roll random time and season"
                title="Surprise me"
                onClick={() => {
                  playChime("pop");
                  setRollCount((c) => c + 1);
                  reroll();
                }}
                whileHover={hover}
                whileTap={tap}
                transition={SPRING_TACTILE}
              >
                <motion.span
                  className="inline-flex"
                  animate={reduced ? undefined : { rotate: rollCount * 180 }}
                  transition={SPRING_TACTILE}
                >
                  <Shuffle size={13} aria-hidden="true" />
                </motion.span>
                <span>Random</span>
              </motion.button>
            </div>

            <div className="atmosphere-section">
              <span className="music-slider__head">Website Theme</span>
              <div className="theme-grid" role="group" aria-label="Website theme">
                {UI_THEMES.map((id) => {
                  const meta = UI_THEME_META[id];
                  const selected = uiTheme === id;
                  return (
                    <motion.button
                      key={id}
                      type="button"
                      className={`theme-swatch${selected ? " is-active" : ""}`}
                      aria-pressed={selected}
                      onClick={() => {
                        playChime("pop");
                        setUiTheme(id);
                      }}
                      whileHover={reduced ? undefined : { y: -1 }}
                      whileTap={reduced ? undefined : { scale: 0.94 }}
                      transition={SPRING_TACTILE}
                    >
                      <motion.span
                        className="theme-swatch__dot"
                        style={{
                          background: `linear-gradient(135deg, ${meta.bg} 55%, ${meta.accent} 55%)`,
                        }}
                        animate={reduced ? undefined : { rotate: selected ? 180 : 0, scale: selected ? 1.12 : 1 }}
                        transition={SPRING_TACTILE}
                        aria-hidden="true"
                      />
                      <span>{meta.label}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="atmosphere-section">
              <span className="music-slider__head">Time of Day</span>
              <div className="atmosphere-segment" role="group" aria-label="Time of day">
                {TIME_OPTIONS.map((opt, idx) => {
                  const selected = timeSelection === opt.id;
                  return (
                    <Fragment key={opt.id}>
                      {idx > 0 && (
                        <span className="toggle-slash" aria-hidden="true">
                          /
                        </span>
                      )}
                      <button
                        type="button"
                        className={selected ? "is-active" : ""}
                        aria-pressed={selected}
                        onClick={() => {
                          if (!selected) playChime("tick");
                          setTimeSelection(opt.id);
                        }}
                      >
                        {selected && (
                          <motion.span
                            className="atmo-seg-pill"
                            layoutId="atmo-time-pill"
                            transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                          />
                        )}
                        <span className="atmo-seg-label">{opt.label}</span>
                      </button>
                    </Fragment>
                  );
                })}
              </div>
            </div>

            <div className="atmosphere-section">
              <span className="music-slider__head">Season</span>
              <div
                className="atmosphere-segment atmosphere-segment--season"
                role="group"
                aria-label="Season"
              >
                {SEASON_OPTIONS.map((opt, idx) => {
                  const selected = seasonSelection === opt.id;
                  return (
                    <Fragment key={opt.id}>
                      {idx > 0 && (
                        <span className="toggle-slash" aria-hidden="true">
                          /
                        </span>
                      )}
                      <button
                        type="button"
                        className={selected ? "is-active" : ""}
                        aria-pressed={selected}
                        onClick={() => {
                          if (!selected) playChime("tick");
                          setSeasonSelection(opt.id);
                        }}
                      >
                        {selected && (
                          <motion.span
                            className="atmo-seg-pill"
                            layoutId="atmo-season-pill"
                            transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                          />
                        )}
                        <span className="atmo-seg-label">{opt.label}</span>
                      </button>
                    </Fragment>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
