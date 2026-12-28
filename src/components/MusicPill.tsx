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
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { SoundEqualizerBars } from "./icons/TriadIcons";
import { useAudio } from "@/providers/AudioProvider";
import { panelReveal, SPRING_TACTILE } from "@/lib/motion";

function Slider({
  icon,
  label,
  value,
  onChange,
  disabled,
  onDetent,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  onDetent?: () => void;
}) {
  const percent = Math.round(value * 100);
  const [dragging, setDragging] = useState(false);
  const lastBucketRef = useRef(Math.floor(percent / 10));

  return (
    <label className={`music-slider${disabled ? " is-disabled" : ""}${dragging ? " is-dragging" : ""}`}>
      <span className="music-slider__head">
        <span className="music-slider__label">
          <span className="music-slider__badge-icon" aria-hidden="true">
            {icon}
          </span>
          <span>{label}</span>
        </span>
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
        onPointerDown={() => setDragging(true)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onBlur={() => setDragging(false)}
        onChange={(event) => {
          const nextPct = Number(event.target.value);
          onChange(nextPct / 100);
          const bucket = Math.floor(nextPct / 10);
          if (bucket !== lastBucketRef.current) {
            lastBucketRef.current = bucket;
            onDetent?.();
          }
        }}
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

  const hover = reduced ? undefined : { y: -1 };
  const tap = reduced ? undefined : { y: 1, scale: 0.96 };

  return (
    <div className={`music-pill-wrap ${open ? "is-open" : ""}`} ref={rootRef}>
      <motion.button
        type="button"
        className={`music-circle-pill${muted ? " is-muted" : " is-sound-on"}${playing && !muted ? " is-playing" : ""}`}
        aria-label={`${muted ? "Sound: Muted" : "Sound: On"} — ${track.label}, open sound controls`}
        aria-pressed={!muted}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="music-popover-menu"
        title={`${muted ? "Sound: Muted" : "Sound: On"} · ${track.label}`}
        onClick={() => {
          playChime(open ? "click" : "whoosh");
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
        <span className="music-circle-pill__label">{muted ? "Sound: Muted" : "Sound: On"}</span>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            id="music-popover-menu"
            className="music-popover"
            role="dialog"
            aria-label="Music and sound settings"
            initial={reveal.initial}
            animate={reveal.animate}
            exit={reveal.exit}
            transition={reveal.transition}
          >
            <div className="music-popover__head">
              <div className="music-popover__title">
                <span className="eyebrow">Soundtrack</span>
                <strong className="music-popover__now">{track.label}</strong>
              </div>
              <div className="music-popover__transport" role="group" aria-label="Playback controls">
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
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={playing ? "pause" : "play"}
                      className="inline-flex"
                      initial={reduced ? { opacity: 0 } : { scale: 0.7, opacity: 0 }}
                      animate={reduced ? { opacity: 1 } : { scale: 1, opacity: 1 }}
                      exit={reduced ? { opacity: 0 } : { scale: 0.7, opacity: 0 }}
                      transition={{ duration: 0.12 }}
                    >
                      {playing ? (
                        <Pause size={13} fill="currentColor" />
                      ) : (
                        <Play size={13} fill="currentColor" />
                      )}
                    </motion.span>
                  </AnimatePresence>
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
                  <SkipForward size={13} fill="currentColor" />
                </button>
                <button
                  type="button"
                  className={`music-transport-btn${muted ? " is-muted" : ""}`}
                  aria-label={muted ? "Unmute sound" : "Mute sound"}
                  title={muted ? "Unmute (M)" : "Mute (M)"}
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
                        {item.mood === "joyful" ? "Upbeat" : "Calm"} · {item.bpm} BPM
                      </small>
                    </span>
                    {active && <span className="music-track-row__badge">Now</span>}
                  </button>
                );
              })}
            </div>

            <div className="music-popover__sliders">
              <div className="music-sliders">
                <Slider
                  icon={<Music2 size={12} />}
                  label="Music"
                  value={musicVolume}
                  disabled={muted}
                  onChange={setMusicVolume}
                />
                <Slider
                  icon={<Sparkles size={12} />}
                  label="SFX"
                  value={sfxVolume}
                  disabled={muted}
                  onChange={setSfxVolume}
                  onDetent={() => playChime("tick")}
                />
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
                  <Lock size={13} aria-hidden="true" />
                ) : (
                  <LockOpen size={13} aria-hidden="true" />
                )}
                <span>{locked ? "Favorite pinned" : "Pin favorite"}</span>
              </button>
              <span className="music-popover__hint">
                <kbd>M</kbd> {muted ? "unmute" : "mute"}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
