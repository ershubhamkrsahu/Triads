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
  getTrack,
  JOYFUL_TRACKS,
  MUSIC_TRACKS,
  nextAnyTrack,
  nextJoyfulTrack,
  type MusicTrack,
} from "@/lib/music";
import { usePlayer } from "@/providers/PlayerProvider";

export type Chime = "place" | "invalid" | "win" | "restart" | "click" | "poke" | "cheer";

interface AudioUi {
  currentId: string;
  playing: boolean;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  locked: boolean;
  unlocked: boolean;
  celebrating: boolean;
  hydrated: boolean;
}

interface StoredPrefs {
  trackId: string;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  locked: boolean;
}

interface AudioContextValue extends AudioUi {
  track: MusicTrack;
  tracks: MusicTrack[];
  joyfulTracks: MusicTrack[];
  togglePlay: () => void;
  nextTrack: () => void;
  selectTrack: (id: string) => void;
  toggleMute: () => void;
  setMuted: (muted: boolean) => void;
  setMusicVolume: (volume: number) => void;
  setSfxVolume: (volume: number) => void;
  toggleLock: () => void;
  setCelebrating: (celebrating: boolean) => void;
  playChime: (kind: Chime) => void;
  unlockAudio: () => void;
}

const STORAGE_KEY = "triad-audio-prefs";
const CROSSFADE_MS = 1200;
const DEFAULT_MUSIC_VOLUME = 0.7;
const DEFAULT_SFX_VOLUME = 0.8;

const clamp01 = (value: number) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

const AudioContext = createContext<AudioContextValue | null>(null);

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioContext);
  if (!ctx) throw new Error("useAudio must be used inside AudioProvider");
  return ctx;
}

export function AudioProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { player, patchPreferences, updateLocalPlayer } = usePlayer();

  const [ui, setUi] = useState<AudioUi>({
    currentId: MUSIC_TRACKS[0].id,
    playing: false,
    muted: false,
    musicVolume: DEFAULT_MUSIC_VOLUME,
    sfxVolume: DEFAULT_SFX_VOLUME,
    locked: false,
    unlocked: false,
    celebrating: false,
    hydrated: false,
  });
  const uiRef = useRef<AudioUi>({ ...ui });

  const decksRef = useRef<[HTMLAudioElement | null, HTMLAudioElement | null]>([null, null]);
  const activeRef = useRef(0);
  const rampsRef = useRef<Map<HTMLAudioElement, number>>(new Map());
  const rampTimersRef = useRef<Map<HTMLAudioElement, number>>(new Map());
  const audioCtxRef = useRef<AudioContextInstance | null>(null);
  const wasPlayingHiddenRef = useRef(false);
  const hydratedRef = useRef(false);
  const hadStoredPrefsRef = useRef(false);
  const syncedPlayerRef = useRef<string | null>(null);

  const persist = useCallback((next: AudioUi) => {
    if (typeof window === "undefined") return;
    try {
      const stored: StoredPrefs = {
        trackId: next.currentId,
        muted: next.muted,
        musicVolume: next.musicVolume,
        sfxVolume: next.sfxVolume,
        locked: next.locked,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Storage can be unavailable in private mode; audio keeps working.
    }
  }, []);

  const applyUi = useCallback(
    (patch: Partial<AudioUi>, options?: { persist?: boolean }) => {
      const next = { ...uiRef.current, ...patch };
      uiRef.current = next;
      setUi((prev) => ({ ...prev, ...patch }));
      if (options?.persist !== false) persist(next);
    },
    [persist]
  );

  const targetVolumeFor = useCallback((state: AudioUi) => {
    if (state.muted) return 0;
    // Victory/rematch celebration gets a +10% boost, capped at full volume.
    const base = state.musicVolume;
    return clamp01(state.celebrating ? Math.min(1, base * 1.1) : base);
  }, []);

  const targetVolume = useCallback(() => targetVolumeFor(uiRef.current), [targetVolumeFor]);

  const cancelRamp = useCallback((el: HTMLAudioElement | null) => {
    if (!el) return;
    const id = rampsRef.current.get(el);
    if (id !== undefined) {
      cancelAnimationFrame(id);
      rampsRef.current.delete(el);
    }
    const timer = rampTimersRef.current.get(el);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      rampTimersRef.current.delete(el);
    }
  }, []);

  const fadeAudio = useCallback(
    (el: HTMLAudioElement | null, to: number, ms: number, onDone?: () => void) => {
      if (!el) return;
      cancelRamp(el);
      const target = clamp01(to);
      const start = el.volume;
      if (ms <= 0 || Math.abs(start - target) < 0.001) {
        el.volume = target;
        onDone?.();
        return;
      }
      const startedAt = performance.now();
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        const raf = rampsRef.current.get(el);
        if (raf !== undefined) cancelAnimationFrame(raf);
        rampsRef.current.delete(el);
        const timer = rampTimersRef.current.get(el);
        if (timer !== undefined) window.clearTimeout(timer);
        rampTimersRef.current.delete(el);
        el.volume = target;
        onDone?.();
      };
      const step = (now: number) => {
        if (finished) return;
        const progress = Math.min(1, (now - startedAt) / ms);
        const eased = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;
        el.volume = clamp01(start + (target - start) * eased);
        if (progress < 1) {
          rampsRef.current.set(el, requestAnimationFrame(step));
        } else {
          finish();
        }
      };
      rampsRef.current.set(el, requestAnimationFrame(step));
      // Wall-clock fallback: rAF pauses in hidden tabs and can stall under heavy
      // WebGL load, so the ramp must still land on time even without frames.
      rampTimersRef.current.set(
        el,
        window.setTimeout(() => {
          el.volume = target;
          finish();
        }, ms + 80)
      );
    },
    [cancelRamp]
  );

  const loadTrackIntoDeck = useCallback((el: HTMLAudioElement, track: MusicTrack) => {
    if (el.dataset.trackId === track.id) return;
    el.dataset.trackId = track.id;
    el.src = track.src;
    el.load();
  }, []);

  const playTrack = useCallback(
    (track: MusicTrack, options?: { duration?: number }) => {
      const duration = options?.duration ?? CROSSFADE_MS;
      const decks = decksRef.current;
      const outgoing = decks[activeRef.current];
      const incoming = decks[1 - activeRef.current];
      if (!incoming) return;
      const nextIndex = 1 - activeRef.current;

      cancelRamp(outgoing);
      cancelRamp(incoming);
      incoming.pause();
      incoming.preload = "metadata";
      incoming.dataset.trackId = track.id;
      if (incoming.src !== new URL(track.src, window.location.href).href) {
        incoming.src = track.src;
        incoming.load();
      }
      incoming.currentTime = 0;
      incoming.volume = 0;

      const nextState: AudioUi = {
        ...uiRef.current,
        currentId: track.id,
        hydrated: true,
      };
      uiRef.current = nextState;
      setUi((prev) => ({ ...prev, currentId: track.id }));
      persist(nextState);

      activeRef.current = nextIndex;
      const target = targetVolumeFor(nextState);

      let playResult: Promise<void> | undefined;
      try {
        playResult = incoming.play();
      } catch {
        playResult = undefined;
      }

      if (playResult && typeof playResult.then === "function") {
        playResult
          .then(() => {
            if (activeRef.current !== nextIndex) return;
            applyUi({ playing: true }, { persist: false });
            if (duration <= 0) {
              incoming.volume = target;
            } else {
              fadeAudio(incoming, target, duration);
            }
          })
          .catch(() => {
            if (activeRef.current !== nextIndex) return;
            applyUi({ playing: false }, { persist: false });
          });
      }

      if (outgoing && outgoing.dataset.trackId) {
        if (!outgoing.paused && duration > 0) {
          fadeAudio(outgoing, 0, duration, () => {
            outgoing.pause();
            outgoing.currentTime = 0;
          });
        } else {
          outgoing.pause();
          outgoing.volume = 0;
        }
      }
    },
    [applyUi, cancelRamp, fadeAudio, persist, targetVolumeFor]
  );

  const resumeActive = useCallback(() => {
    const el = decksRef.current[activeRef.current];
    if (!el) return;
    const track = getTrack(uiRef.current.currentId);
    loadTrackIntoDeck(el, track);
    el.currentTime = el.currentTime || 0;
    let result: Promise<void> | undefined;
    try {
      result = el.play();
    } catch {
      result = undefined;
    }
    if (!result || typeof result.then !== "function") return;
    result
      .then(() => {
        applyUi({ playing: true, unlocked: true }, { persist: false });
        fadeAudio(el, targetVolume(), 220);
      })
      .catch(() => {
        applyUi({ playing: false }, { persist: false });
      });
  }, [applyUi, fadeAudio, loadTrackIntoDeck, targetVolume]);

  const pauseActive = useCallback(() => {
    const el = decksRef.current[activeRef.current];
    if (el) {
      fadeAudio(el, 0, 180, () => {
        el.pause();
      });
    }
    applyUi({ playing: false }, { persist: false });
  }, [applyUi, fadeAudio]);

  const markUnlocked = useCallback(() => {
    if (uiRef.current.unlocked) return;
    applyUi({ unlocked: true, hydrated: true }, { persist: false });
  }, [applyUi]);

  const unlockAudio = useCallback(() => {
    const wasUnlocked = uiRef.current.unlocked;
    markUnlocked();
    if (!wasUnlocked && !uiRef.current.playing) {
      resumeActive();
    }
  }, [markUnlocked, resumeActive]);

  // Hydrate persisted preferences after mount (keeps SSR markup deterministic).
  useEffect(() => {
    queueMicrotask(() => {
      let stored: Partial<StoredPrefs> | null = null;
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        stored = raw ? (JSON.parse(raw) as Partial<StoredPrefs>) : null;
      } catch {
        stored = null;
      }
      hadStoredPrefsRef.current = Boolean(stored);
      const track = stored?.trackId ? getTrack(stored.trackId) : MUSIC_TRACKS[0];
      const nextState: AudioUi = {
        ...uiRef.current,
        currentId: track.id,
        muted: stored?.muted === true,
        musicVolume: clamp01(stored?.musicVolume ?? DEFAULT_MUSIC_VOLUME),
        sfxVolume: clamp01(stored?.sfxVolume ?? DEFAULT_SFX_VOLUME),
        locked: stored?.locked === true,
        hydrated: true,
      };
      uiRef.current = nextState;
      setUi(nextState);
      hydratedRef.current = true;
      const deck0 = decksRef.current[0];
      if (deck0) loadTrackIntoDeck(deck0, track);
    });
  }, [loadTrackIntoDeck]);

  // Adopt/push soundEnabled with the player's persisted Google profile.
  useEffect(() => {
    if (!ui.hydrated || !player) return;
    if (syncedPlayerRef.current === player.id) return;
    syncedPlayerRef.current = player.id;
    if (!hadStoredPrefsRef.current) {
      const muted = player.soundEnabled === false;
      if (muted !== uiRef.current.muted) {
        applyUi({ muted });
        const el = decksRef.current[activeRef.current];
        if (el && !el.paused) fadeAudio(el, targetVolumeFor({ ...uiRef.current, muted }), 200);
      }
    } else if ((!uiRef.current.muted) !== player.soundEnabled) {
      void patchPreferences({ soundEnabled: !uiRef.current.muted });
    }
    // Only re-run when the signed-in/guest identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player?.id, ui.hydrated]);

  // Unlock on the first pointer/touch/key interaction (iOS + Android autoplay policy).
  useEffect(() => {
    if (ui.unlocked) return;
    const onGesture = () => {
      unlockAudio();
    };
    window.addEventListener("pointerdown", onGesture, { capture: true, passive: true });
    window.addEventListener("touchstart", onGesture, { capture: true, passive: true });
    window.addEventListener("keydown", onGesture, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", onGesture, { capture: true });
      window.removeEventListener("touchstart", onGesture, { capture: true });
      window.removeEventListener("keydown", onGesture, { capture: true });
    };
  }, [ui.unlocked, unlockAudio]);

  // Pause & fade out when the tab is hidden / phone locked, then resume on return.
  useEffect(() => {
    const onVisibility = () => {
      const el = decksRef.current[activeRef.current];
      if (document.hidden) {
        const wasPlaying = Boolean(el && !el.paused) || uiRef.current.playing;
        wasPlayingHiddenRef.current = wasPlaying;
        if (el && !el.paused) {
          fadeAudio(el, 0, 260, () => {
            el.pause();
          });
        }
        if (uiRef.current.playing) applyUi({ playing: false }, { persist: false });
      } else if (wasPlayingHiddenRef.current) {
        wasPlayingHiddenRef.current = false;
        if (uiRef.current.unlocked) resumeActive();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [applyUi, fadeAudio, resumeActive]);

  // Auto-advance when a track finishes. Joyful tracks cycle with each other;
  // other tracks cycle through the full registry so every track is reachable.
  useEffect(() => {
    const decks = decksRef.current;
    const handlers: Array<[HTMLAudioElement, () => void]> = [];
    decks.forEach((el, index) => {
      if (!el) return;
      const onEnded = () => {
        if (activeRef.current !== index) return;
        const state = uiRef.current;
        if (state.locked) {
          el.currentTime = 0;
          void el.play().catch(() => undefined);
          return;
        }
        const current = getTrack(state.currentId);
        const next =
          current.mood === "joyful" ? nextJoyfulTrack(current.id) : nextAnyTrack(current.id);
        if (next.id === current.id) {
          el.currentTime = 0;
          void el.play().catch(() => undefined);
        } else {
          playTrack(next, { duration: CROSSFADE_MS });
        }
      };
      el.addEventListener("ended", onEnded);
      handlers.push([el, onEnded]);
    });
    return () => {
      for (const [el, handler] of handlers) el.removeEventListener("ended", handler);
    };
  }, [playTrack]);

  // Main Menu (/) and active gameplay (/play) default to cycling the joyful tracks.
  useEffect(() => {
    if (!ui.hydrated) return;
    if (pathname !== "/" && pathname !== "/play") return;
    const state = uiRef.current;
    if (state.locked) return;
    const current = getTrack(state.currentId);
    if (current.mood === "joyful") return;
    const target = JOYFUL_TRACKS[0] ?? MUSIC_TRACKS[0];
    queueMicrotask(() => {
      if (state.unlocked) playTrack(target, { duration: 900 });
      else {
        // Select the joyful default without forcing playback before a gesture.
        const nextState = { ...uiRef.current, currentId: target.id };
        uiRef.current = nextState;
        setUi((prev) => ({ ...prev, currentId: target.id }));
        persist(nextState);
        const deck = decksRef.current[activeRef.current];
        if (deck) loadTrackIntoDeck(deck, target);
      }
    });
  }, [pathname, ui.hydrated, playTrack, persist, loadTrackIntoDeck]);

  const togglePlay = useCallback(() => {
    markUnlocked();
    if (uiRef.current.playing) pauseActive();
    else resumeActive();
  }, [markUnlocked, pauseActive, resumeActive]);

  const nextTrack = useCallback(() => {
    markUnlocked();
    const next = nextAnyTrack(uiRef.current.currentId);
    playTrack(next, { duration: CROSSFADE_MS });
  }, [markUnlocked, playTrack]);

  const selectTrack = useCallback(
    (id: string) => {
      markUnlocked();
      const track = getTrack(id);
      const state = uiRef.current;
      if (track.id === state.currentId) {
        if (!state.playing) resumeActive();
        return;
      }
      playTrack(track, { duration: CROSSFADE_MS });
    },
    [markUnlocked, playTrack, resumeActive]
  );

  const setMuted = useCallback(
    (muted: boolean) => {
      if (uiRef.current.muted === muted) return;
      applyUi({ muted });
      const el = decksRef.current[activeRef.current];
      if (el && !el.paused) fadeAudio(el, targetVolumeFor(uiRef.current), 200);
      if (player) {
        updateLocalPlayer({ soundEnabled: !muted });
        void patchPreferences({ soundEnabled: !muted });
      }
    },
    [applyUi, fadeAudio, patchPreferences, player, targetVolumeFor, updateLocalPlayer]
  );

  const toggleMute = useCallback(() => {
    setMuted(!uiRef.current.muted);
  }, [setMuted]);

  const setMusicVolume = useCallback(
    (value: number) => {
      const volume = clamp01(value);
      applyUi({ musicVolume: volume });
      const el = decksRef.current[activeRef.current];
      if (el && !el.paused) fadeAudio(el, targetVolumeFor(uiRef.current), 140);
    },
    [applyUi, fadeAudio, targetVolumeFor]
  );

  const setSfxVolume = useCallback(
    (value: number) => {
      applyUi({ sfxVolume: clamp01(value) });
    },
    [applyUi]
  );

  const toggleLock = useCallback(() => {
    applyUi({ locked: !uiRef.current.locked });
  }, [applyUi]);

  const setCelebrating = useCallback(
    (celebrating: boolean) => {
      if (uiRef.current.celebrating === celebrating) return;
      // Celebration boost is a runtime state; don't persist it.
      uiRef.current = { ...uiRef.current, celebrating };
      setUi((prev) => ({ ...prev, celebrating }));
      const el = decksRef.current[activeRef.current];
      if (el && !el.paused) fadeAudio(el, targetVolumeFor(uiRef.current), 600);
    },
    [fadeAudio, targetVolumeFor]
  );

  const playChime = useCallback((kind: Chime) => {
    const state = uiRef.current;
    if (state.muted || state.sfxVolume <= 0 || typeof window === "undefined") return;
    try {
      const Ctor =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: AudioContextType }).webkitAudioContext;
      if (!Ctor) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctor();
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") void ctx.resume();
      const volumeScale = state.sfxVolume;
      const start = ctx.currentTime + 0.01;
      const notes: Array<[number, number, number, OscillatorType, number]> =
        kind === "win"
          ? [
              [523.25, 0, 0.18, "sine", 0.055],
              [659.25, 0.11, 0.18, "sine", 0.055],
              [783.99, 0.22, 0.2, "sine", 0.055],
              [1046.5, 0.34, 0.34, "sine", 0.05],
            ]
          : kind === "invalid"
            ? [
                [164.8, 0, 0.16, "triangle", 0.05],
                [138.6, 0.09, 0.18, "triangle", 0.045],
              ]
            : kind === "restart"
              ? [
                  [392, 0, 0.1, "sine", 0.04],
                  [523.25, 0.07, 0.14, "sine", 0.045],
                ]
              : kind === "click"
                ? [
                    [740, 0, 0.045, "sine", 0.022],
                    [1180, 0.012, 0.05, "triangle", 0.012],
                  ]
                : kind === "poke"
                  ? [
                      // Gentle toy squeak: two quick soft notes.
                      [880, 0, 0.07, "triangle", 0.05],
                      [1244.5, 0.05, 0.1, "sine", 0.038],
                    ]
                  : kind === "cheer"
                    ? [
                        [659.25, 0, 0.12, "sine", 0.04],
                        [880, 0.07, 0.12, "sine", 0.04],
                        [1046.5, 0.14, 0.2, "sine", 0.042],
                      ]
                : [
                    // Ceramic tap on landing, then the soft placement pop.
                    [2093, 0, 0.045, "sine", 0.02],
                    [587.33, 0.01, 0.1, "sine", 0.045],
                    [880, 0.07, 0.14, "sine", 0.035],
                  ];
      for (const [freq, offset, dur, wave, peak] of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, start + offset);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * volumeScale), start + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start + offset);
        osc.stop(start + offset + dur + 0.03);
      }
    } catch {
      // Audio is optional; ignore unavailable contexts.
    }
  }, []);

  // Clean up animation frames and fallback timers on unmount.
  useEffect(() => {
    const ramps = rampsRef.current;
    const timers = rampTimersRef.current;
    return () => {
      for (const id of ramps.values()) cancelAnimationFrame(id);
      for (const timer of timers.values()) window.clearTimeout(timer);
      ramps.clear();
      timers.clear();
    };
  }, []);

  const track = getTrack(ui.currentId);

  const value = useMemo<AudioContextValue>(
    () => ({
      ...ui,
      track,
      tracks: MUSIC_TRACKS,
      joyfulTracks: JOYFUL_TRACKS,
      togglePlay,
      nextTrack,
      selectTrack,
      toggleMute,
      setMuted,
      setMusicVolume,
      setSfxVolume,
      toggleLock,
      setCelebrating,
      playChime,
      unlockAudio,
    }),
    [
      ui,
      track,
      togglePlay,
      nextTrack,
      selectTrack,
      toggleMute,
      setMuted,
      setMusicVolume,
      setSfxVolume,
      toggleLock,
      setCelebrating,
      playChime,
      unlockAudio,
    ]
  );

  return (
    <AudioContext value={value}>
      {children}
      <audio
        ref={(el) => {
          decksRef.current[0] = el;
        }}
        src={MUSIC_TRACKS[0].src}
        data-track-id={MUSIC_TRACKS[0].id}
        data-music-deck="a"
        preload="metadata"
        className="music-deck"
        aria-hidden="true"
      />
      <audio
        ref={(el) => {
          decksRef.current[1] = el;
        }}
        src={MUSIC_TRACKS[1].src}
        data-track-id={MUSIC_TRACKS[1].id}
        data-music-deck="b"
        preload="metadata"
        className="music-deck"
        aria-hidden="true"
      />
    </AudioContext>
  );
}

type AudioContextType = typeof globalThis.AudioContext;
type AudioContextInstance = InstanceType<AudioContextType>;
