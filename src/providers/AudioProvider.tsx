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

export type Chime =
  | "place"
  | "hop"
  | "invalid"
  | "win"
  | "restart"
  | "click"
  | "tick"
  | "pop"
  | "whoosh"
  | "poke"
  | "cheer"
  | "threat"
  | "blocked";

export interface BeatState {
  active: boolean;
  bpm: number;
  /** 0..1 phase within the current beat. */
  phase: number;
  /** Smooth 0..1 pulse peaking on each downbeat. */
  pulse: number;
}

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
  getBeatState: () => BeatState;
}

const STORAGE_KEY = "triad-audio-prefs";
const CROSSFADE_MS = 1200;
const SEAMLESS_LEAD_SEC = 1.22;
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
  const transitioningDeckRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContextInstance | null>(null);
  const noiseBufRef = useRef<AudioBuffer | null>(null);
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

  /**
   * Equal-power ramp: sin(p * PI/2) for fade-in and cos(p * PI/2) for fade-out
   * keep summed perceptual energy flat across the 1.2s crossfade.
   */
  const fadeAudio = useCallback(
    (
      el: HTMLAudioElement | null,
      to: number,
      ms: number,
      curve: "in" | "out" | "linear" = "linear",
      onDone?: () => void
    ) => {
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
        let weight = progress;
        if (curve === "in") {
          weight = Math.sin(progress * Math.PI * 0.5);
        } else if (curve === "out") {
          weight = 1 - Math.cos(progress * Math.PI * 0.5);
        } else {
          weight = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;
        }
        el.volume = clamp01(start + (target - start) * weight);
        if (progress < 1) {
          rampsRef.current.set(el, requestAnimationFrame(step));
        } else {
          finish();
        }
      };
      rampsRef.current.set(el, requestAnimationFrame(step));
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
      transitioningDeckRef.current = null;
      incoming.pause();
      incoming.preload = "auto";
      incoming.dataset.trackId = track.id;
      const absoluteSrc = new URL(track.src, window.location.href).href;
      if (incoming.src !== absoluteSrc) {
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
              fadeAudio(incoming, target, duration, "in");
            }
          })
          .catch(() => {
            if (activeRef.current !== nextIndex) return;
            applyUi({ playing: false }, { persist: false });
          });
      }

      if (outgoing && outgoing.dataset.trackId) {
        if (!outgoing.paused && duration > 0) {
          fadeAudio(outgoing, 0, duration, "out", () => {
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
        fadeAudio(el, targetVolume(), 240, "in");
      })
      .catch(() => {
        applyUi({ playing: false }, { persist: false });
      });
  }, [applyUi, fadeAudio, loadTrackIntoDeck, targetVolume]);

  const pauseActive = useCallback(() => {
    const el = decksRef.current[activeRef.current];
    if (el) {
      fadeAudio(el, 0, 180, "out", () => {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player?.id, ui.hydrated]);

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

  useEffect(() => {
    const onVisibility = () => {
      const el = decksRef.current[activeRef.current];
      if (document.hidden) {
        const wasPlaying = Boolean(el && !el.paused) || uiRef.current.playing;
        wasPlayingHiddenRef.current = wasPlaying;
        if (el && !el.paused) {
          fadeAudio(el, 0, 260, "out", () => {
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

  const advanceGapless = useCallback(() => {
    const state = uiRef.current;
    const current = getTrack(state.currentId);
    const next = state.locked
      ? current
      : current.mood === "joyful"
        ? nextJoyfulTrack(current.id)
        : nextAnyTrack(current.id);
    playTrack(next, { duration: CROSSFADE_MS });
  }, [playTrack]);

  // Seamless gapless pre-roll crossfade before MP3 end + fallback on ended.
  useEffect(() => {
    const decks = decksRef.current;
    const cleanups: Array<() => void> = [];
    decks.forEach((el, index) => {
      if (!el) return;
      const onTimeUpdate = () => {
        if (activeRef.current !== index) return;
        if (transitioningDeckRef.current === el) return;
        if (!Number.isFinite(el.duration) || el.duration <= 4) return;
        if (el.currentTime >= el.duration - SEAMLESS_LEAD_SEC) {
          transitioningDeckRef.current = el;
          advanceGapless();
        }
      };
      const onEnded = () => {
        if (activeRef.current !== index) return;
        if (transitioningDeckRef.current === el) return;
        transitioningDeckRef.current = el;
        advanceGapless();
      };
      el.addEventListener("timeupdate", onTimeUpdate);
      el.addEventListener("ended", onEnded);
      cleanups.push(() => {
        el.removeEventListener("timeupdate", onTimeUpdate);
        el.removeEventListener("ended", onEnded);
      });
    });
    return () => cleanups.forEach((fn) => fn());
  }, [advanceGapless]);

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
      uiRef.current = { ...uiRef.current, celebrating };
      setUi((prev) => ({ ...prev, celebrating }));
      const el = decksRef.current[activeRef.current];
      if (el && !el.paused) fadeAudio(el, targetVolumeFor(uiRef.current), 600);
    },
    [fadeAudio, targetVolumeFor]
  );

  /** Shared filtered noise burst helper for crisp ceramic clinks & warm swooshes. */
  const triggerNoise = useCallback(
    (
      ctx: AudioContextInstance,
      start: number,
      dur: number,
      freqStart: number,
      freqEnd: number,
      q: number,
      gainPeak: number
    ) => {
      if (!noiseBufRef.current) {
        const len = Math.floor(ctx.sampleRate * 0.3);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
        noiseBufRef.current = buf;
      }
      const src = ctx.createBufferSource();
      src.buffer = noiseBufRef.current;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.setValueAtTime(q, start);
      filter.frequency.setValueAtTime(freqStart, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), start + dur);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(start);
      src.stop(start + dur + 0.02);
    },
    []
  );

  const playChime = useCallback(
    (kind: Chime) => {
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
        const start = ctx.currentTime + 0.008;

        // Subtle pitch variation prevents ear fatigue on repeated moves and hovers.
        const jitter =
          kind === "tick" || kind === "pop"
            ? 0.94 + Math.random() * 0.12
            : kind === "place" || kind === "hop"
              ? 0.985 + Math.random() * 0.03
              : 1;

        const playTone = (
          freq: number,
          offset: number,
          dur: number,
          wave: OscillatorType,
          peak: number,
          endFreq?: number
        ) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(freq * jitter, start + offset);
          if (endFreq) {
            osc.frequency.exponentialRampToValueAtTime(endFreq * jitter, start + offset + dur);
          }
          gain.gain.setValueAtTime(0.0001, start + offset);
          gain.gain.exponentialRampToValueAtTime(
            Math.max(0.0002, peak * volumeScale),
            start + offset + 0.016
          );
          gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start + offset);
          osc.stop(start + offset + dur + 0.03);
        };

        if (kind === "win") {
          // Playful marimba victory arpeggio with harmonic glock overtone
          const arpeggio: Array<[number, number, number]> = [
            [523.25, 0, 0.22],
            [659.25, 0.09, 0.22],
            [783.99, 0.18, 0.24],
            [1046.5, 0.28, 0.38],
            [1318.51, 0.39, 0.44],
          ];
          for (const [f, off, dur] of arpeggio) {
            playTone(f, off, dur, "sine", 0.055);
            playTone(f * 2, off, dur * 0.55, "triangle", 0.016);
          }
        } else if (kind === "hop") {
          // Warm wooden air swoosh followed by cushioned stoneware landing thud + tone
          triggerNoise(ctx, start, 0.14, 380, 920, 2.2, 0.038 * volumeScale);
          playTone(230, 0.08, 0.11, "sine", 0.055, 130);
          playTone(1760, 0.09, 0.045, "sine", 0.018);
          playTone(698.46, 0.1, 0.14, "sine", 0.038);
        } else if (kind === "place") {
          // Crisp stoneware clink + warm porcelain resonance
          triggerNoise(ctx, start, 0.04, 2400, 1400, 4.5, 0.025 * volumeScale);
          playTone(2180, 0, 0.045, "sine", 0.022);
          playTone(587.33, 0.008, 0.11, "sine", 0.046);
          playTone(880, 0.06, 0.15, "sine", 0.032);
        } else if (kind === "threat") {
          // Delicate harmonic bell warning
          playTone(587.33, 0, 0.18, "sine", 0.034);
          playTone(830.61, 0.08, 0.24, "triangle", 0.026);
        } else if (kind === "blocked") {
          // Relieved major resolving chime
          playTone(698.46, 0, 0.12, "sine", 0.036);
          playTone(1046.5, 0.07, 0.2, "sine", 0.038);
        } else if (kind === "invalid") {
          playTone(174.6, 0, 0.14, "triangle", 0.048, 138);
          playTone(146.8, 0.08, 0.16, "triangle", 0.04, 118);
        } else if (kind === "restart") {
          playTone(392, 0, 0.11, "sine", 0.04);
          playTone(493.88, 0.05, 0.12, "sine", 0.038);
          playTone(587.33, 0.1, 0.16, "sine", 0.042);
        } else if (kind === "click") {
          triggerNoise(ctx, start, 0.022, 1900, 1200, 4, 0.015 * volumeScale);
          playTone(760, 0, 0.042, "sine", 0.02);
        } else if (kind === "tick") {
          // Ultra-lightweight wooden card/keycap hover detent
          triggerNoise(ctx, start, 0.014, 2600, 1700, 5.2, 0.008 * volumeScale);
          playTone(1380, 0, 0.024, "sine", 0.01, 920);
        } else if (kind === "pop") {
          // Crisp cork/ceramic pop for spark bursts & switches
          playTone(460, 0, 0.055, "sine", 0.026, 980);
          playTone(1480, 0.022, 0.05, "triangle", 0.014);
        } else if (kind === "whoosh") {
          // Soft airy sweep for popovers and drawers
          triggerNoise(ctx, start, 0.1, 460, 1320, 2.0, 0.016 * volumeScale);
        } else if (kind === "poke") {
          // Soft clay squeak-pop
          playTone(740, 0, 0.075, "triangle", 0.045, 1120);
          playTone(1318.5, 0.055, 0.095, "sine", 0.034);
        } else if (kind === "cheer") {
          playTone(659.25, 0, 0.12, "sine", 0.04);
          playTone(880, 0.07, 0.12, "sine", 0.04);
          playTone(1046.5, 0.14, 0.2, "sine", 0.042);
        }
      } catch {
        // Audio is optional; ignore unavailable contexts.
      }
    },
    [triggerNoise]
  );

  const getBeatState = useCallback((): BeatState => {
    const state = uiRef.current;
    const track = getTrack(state.currentId);
    const el = decksRef.current[activeRef.current];
    if (!state.playing || state.muted || !el || el.paused) {
      return { active: false, bpm: track.bpm, phase: 0, pulse: 0 };
    }
    const beatsPerSec = track.bpm / 60;
    const raw = (el.currentTime || 0) * beatsPerSec;
    const phase = raw - Math.floor(raw);
    const pulse = Math.pow(Math.max(0, Math.cos(phase * Math.PI * 2) * 0.5 + 0.5), 2);
    return { active: true, bpm: track.bpm, phase, pulse };
  }, []);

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
      getBeatState,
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
      getBeatState,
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
