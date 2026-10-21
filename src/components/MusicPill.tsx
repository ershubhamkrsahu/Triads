"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Lock,
  LockOpen,
  Music2,
  Pause,
  Play,
  SkipForward,
  SlidersHorizontal,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAudio } from "@/providers/AudioProvider";
import { panelReveal, SPRING_TACTILE } from "@/lib/motion";

function Equalizer({ playing }: { playing: boolean }) {
  return (
    <span className={`eq-bars ${playing ? "is-playing" : ""}`} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}

function Slider({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const percent = Math.round(value * 100);
  return (
    <label className="music-slider">
      <span className="music-slider__head">
        <span>{label}</span>
        <span className="music-slider__value tnum">{percent}%</span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={percent}
        disabled={disabled}
        aria-label={label}
        className="site-range"
        style={{ ["--range-progress" as string]: `${percent}%` }}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
      />
    </label>
  );
}

export default function MusicPill() {
  const audio = useAudio();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const {
    track,
    tracks,
    playing,
    muted,
    musicVolume,
    sfxVolume,
    locked,
    togglePlay,
    nextTrack,
    selectTrack,
    setMusicVolume,
    setSfxVolume,
    toggleLock,
    playChime,
  } = audio;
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

  const volumeIcon =
    muted || musicVolume === 0 ? (
      <VolumeX size={15} aria-hidden="true" />
    ) : musicVolume < 0.5 ? (
      <Volume1 size={15} aria-hidden="true" />
    ) : (
      <Volume2 size={15} aria-hidden="true" />
    );

  const hover = reduced ? undefined : { y: -1 };
  const tap = reduced ? undefined : { y: 1, scale: 0.96 };

  return (
    <div className={`music-pill-wrap ${open ? "is-open" : ""}`} ref={rootRef}>
      <div className="music-pill" role="group" aria-label="Music player">
        <motion.button
          type="button"
          className="music-pill__info"
          aria-label={`Music settings — ${track.label}${playing ? ", playing" : ", paused"}`}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => {
            playChime("click");
            setOpen((value) => !value);
          }}
          whileHover={hover}
          whileTap={tap}
          transition={SPRING_TACTILE}
        >
          <span className={`music-pill__note${playing ? " is-playing" : ""}`} aria-hidden="true">
            {muted ? <VolumeX size={14} /> : <Music2 size={14} />}
          </span>
          <Equalizer playing={playing && !muted} />
          <span className="music-pill__label-short">{track.shortLabel}</span>
        </motion.button>
        <span className="music-pill__divider" aria-hidden="true" />
        <motion.button
          type="button"
          className="music-pill__btn"
          aria-label={playing ? "Pause music" : "Play music"}
          title={playing ? "Pause" : "Play"}
          onClick={() => {
            playChime("click");
            togglePlay();
          }}
          whileHover={hover}
          whileTap={tap}
          transition={SPRING_TACTILE}
        >
          {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
        </motion.button>
        <motion.button
          type="button"
          className="music-pill__btn music-pill__btn--next"
          aria-label="Next track"
          title="Next track"
          onClick={() => {
            playChime("click");
            nextTrack();
          }}
          whileHover={hover}
          whileTap={tap}
          transition={SPRING_TACTILE}
        >
          <SkipForward size={15} fill="currentColor" />
        </motion.button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            className="music-popover"
            role="dialog"
            aria-label="Music and sound settings"
            initial={reveal.initial}
            animate={reveal.animate}
            exit={reveal.exit}
            transition={reveal.transition}
          >
            <div className="music-popover__head">
              <div>
                <span className="eyebrow">Garden soundtrack</span>
                <strong className="music-popover__now">{track.label}</strong>
              </div>
              <span className={`music-mood music-mood--${track.mood}`}>
                {track.mood === "joyful" ? "Joyful" : "Calm"}
              </span>
            </div>

            <div className="music-popover__list" role="group" aria-label="Choose a track">
              {tracks.map((item) => {
                const active = item.id === track.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`music-track-row${active ? " is-active" : ""}`}
                    aria-pressed={active}
                    onClick={() => {
                      playChime("click");
                      selectTrack(item.id);
                    }}
                  >
                    <span className="music-track-row__icon" aria-hidden="true">
                      {active && playing ? <Equalizer playing /> : <Music2 size={14} />}
                    </span>
                    <span className="music-track-row__text">
                      <strong>{item.label}</strong>
                      <small>{item.mood === "joyful" ? "Upbeat garden cycle" : "Calm collection"}</small>
                    </span>
                    {active && <span className="music-track-row__badge">Now</span>}
                  </button>
                );
              })}
            </div>

            <div className="music-popover__sliders">
              <div className="music-slider-icon" aria-hidden="true">{volumeIcon}</div>
              <div className="music-sliders">
                <Slider label="Music Volume" value={musicVolume} onChange={setMusicVolume} />
                <Slider label="SFX Volume" value={sfxVolume} onChange={setSfxVolume} />
              </div>
            </div>

            <div className="music-popover__foot">
              <button
                type="button"
                className={`music-lock${locked ? " is-locked" : ""}`}
                aria-pressed={locked}
                onClick={() => {
                  playChime("click");
                  toggleLock();
                }}
              >
                {locked ? <Lock size={14} aria-hidden="true" /> : <LockOpen size={14} aria-hidden="true" />}
                {locked ? "Favorite locked" : "Lock favorite track"}
              </button>
              <span className="music-popover__hint">
                <SlidersHorizontal size={13} aria-hidden="true" /> Press M to mute
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
