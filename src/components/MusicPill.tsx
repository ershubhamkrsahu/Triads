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
import { SoundEqualizerBars } from "./icons/TriadIcons";
import { useAudio } from "@/providers/AudioProvider";
import { panelReveal, SPRING_TACTILE } from "@/lib/motion";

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
    toggleMute,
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
      <motion.button
        type="button"
        className={`music-circle-pill${muted ? " is-muted" : ""}${playing && !muted ? " is-playing" : ""}`}
        aria-label={`Audio controls — ${track.label}${muted ? ", muted" : playing ? ", playing" : ", paused"}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`${track.label} (Click for audio)`}
        onClick={() => {
          playChime("click");
          setOpen((value) => !value);
        }}
        whileHover={hover}
        whileTap={tap}
        transition={SPRING_TACTILE}
      >
        {muted ? (
          <VolumeX size={16} aria-hidden="true" />
        ) : (
          <SoundEqualizerBars playing={playing} bpm={track.bpm} />
        )}
        <span className="music-circle-pill__label">{muted ? "Muted" : "Audio"}</span>
      </motion.button>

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
              <div className="music-popover__transport">
                <button
                  type="button"
                  className="music-transport-btn"
                  aria-label={playing ? "Pause music" : "Play music"}
                  title={playing ? "Pause" : "Play"}
                  onClick={() => {
                    playChime("click");
                    togglePlay();
                  }}
                >
                  {playing ? (
                    <Pause size={14} fill="currentColor" />
                  ) : (
                    <Play size={14} fill="currentColor" />
                  )}
                </button>
                <button
                  type="button"
                  className="music-transport-btn"
                  aria-label="Next track"
                  title="Next track"
                  onClick={() => {
                    playChime("click");
                    nextTrack();
                  }}
                >
                  <SkipForward size={14} fill="currentColor" />
                </button>
                <button
                  type="button"
                  className={`music-transport-btn${muted ? " is-muted" : ""}`}
                  aria-label={muted ? "Unmute sound" : "Mute sound"}
                  title="Mute / Unmute (M)"
                  onClick={() => toggleMute()}
                >
                  {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
              </div>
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
                      {active && playing && !muted ? (
                        <SoundEqualizerBars playing bpm={item.bpm} />
                      ) : (
                        <Music2 size={14} />
                      )}
                    </span>
                    <span className="music-track-row__text">
                      <strong>{item.label}</strong>
                      <small>
                        {item.mood === "joyful" ? "Upbeat cycle" : "Calm"} · {item.bpm} BPM
                      </small>
                    </span>
                    {active && <span className="music-track-row__badge">Now</span>}
                  </button>
                );
              })}
            </div>

            <div className="music-popover__sliders">
              <div className="music-slider-icon" aria-hidden="true">
                {volumeIcon}
              </div>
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
                {locked ? (
                  <Lock size={14} aria-hidden="true" />
                ) : (
                  <LockOpen size={14} aria-hidden="true" />
                )}
                {locked ? "Favorite locked" : "Lock favorite track"}
              </button>
              <span className="music-popover__hint">
                <SlidersHorizontal size={13} aria-hidden="true" /> <kbd>M</kbd> mute
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
