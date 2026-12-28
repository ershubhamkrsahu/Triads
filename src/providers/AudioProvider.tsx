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
  | "select"
  | "deselect"
  | "undo"
  | "redo"
  | "draw"
  | "hover"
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

export interface ChimeOptions {
  /** Stereo position (-1 left .. +1 right). */
  pan?: number;
  /** Musical progression index (advances pentatonic pitch cleanly). */
  step?: number;
}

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
  playChime: (kind: Chime, options?: ChimeOptions) => void;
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
  const sfxBusRef = useRef<{ dry: GainNode; wet: GainNode } | null>(null);
  const noiseBufRef = useRef<AudioBuffer | null>(null);
  const lastHoverAtRef = useRef(0);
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

  /** Lazy-creates a soft-limited master SFX bus + courtyard shimmer tail. */
  const ensureSfxBus = useCallback((ctx: AudioContextInstance) => {
    if (sfxBusRef.current) return sfxBusRef.current;
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-14, ctx.currentTime);
    comp.knee.setValueAtTime(12, ctx.currentTime);
    comp.ratio.setValueAtTime(4, ctx.currentTime);
    comp.attack.setValueAtTime(0.003, ctx.currentTime);
    comp.release.setValueAtTime(0.14, ctx.currentTime);

    dry.connect(comp);

    const delay = ctx.createDelay(0.4);
    delay.delayTime.setValueAtTime(0.115, ctx.currentTime);
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.setValueAtTime(2400, ctx.currentTime);
    const feedback = ctx.createGain();
    feedback.gain.setValueAtTime(0.2, ctx.currentTime);
    wet.gain.setValueAtTime(0.28, ctx.currentTime);

    wet.connect(delay);
    delay.connect(tone);
    tone.connect(comp);
    tone.connect(feedback);
    feedback.connect(delay);

    comp.connect(ctx.destination);
    sfxBusRef.current = { dry, wet };
    return sfxBusRef.current;
  }, []);

  /** Shared filtered noise burst helper for crisp ceramic clinks & warm swooshes. */
  const triggerNoise = useCallback(
    (
      ctx: AudioContextInstance,
      dest: AudioNode,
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
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(start);
      src.stop(start + dur + 0.02);
    },
    []
  );

  const playChime = useCallback(
    (kind: Chime, options?: ChimeOptions) => {
      const state = uiRef.current;
      if (state.muted || state.sfxVolume <= 0 || typeof window === "undefined") return;
      if (kind === "hover") {
        const nowMs = performance.now();
        if (nowMs - lastHoverAtRef.current < 68) return;
        lastHoverAtRef.current = nowMs;
      }
      try {
        const Ctor =
          window.AudioContext ??
          (window as typeof window & { webkitAudioContext?: AudioContextType }).webkitAudioContext;
        if (!Ctor) return;
        if (!audioCtxRef.current) audioCtxRef.current = new Ctor();
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") void ctx.resume();

        const bus = ensureSfxBus(ctx);
        const volumeScale = state.sfxVolume;
        const start = ctx.currentTime + 0.006;

        // Stereo pan support (-0.75..+0.75) for spatial board placement & hops.
        let targetNode: AudioNode = bus.dry;
        const panAmount = options?.pan;
        if (
          typeof panAmount === "number" &&
          Math.abs(panAmount) > 0.02 &&
          typeof ctx.createStereoPanner === "function"
        ) {
          const panner = ctx.createStereoPanner();
          panner.pan.setValueAtTime(Math.max(-0.75, Math.min(0.75, panAmount)), start);
          panner.connect(bus.dry);
          targetNode = panner;
        }

        // Seasonal pentatonic palette so successive placements feel musical.
        const season = document.documentElement.dataset.season;
        const scale =
          season === "winter"
            ? [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66]
            : season === "autumn"
              ? [440.0, 523.25, 587.33, 659.25, 783.99, 880.0]
              : [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
        const stepIdx = Math.abs(Math.floor(options?.step ?? 0)) % scale.length;
        const stepFreq = scale[stepIdx];

        const jitter =
          kind === "tick" || kind === "pop" || kind === "hover"
            ? 0.94 + Math.random() * 0.12
            : kind === "place" || kind === "hop" || kind === "select"
              ? 0.985 + Math.random() * 0.03
              : 1;

        const playTone = (
          freq: number,
          offset: number,
          dur: number,
          wave: OscillatorType,
          peak: number,
          endFreq?: number,
          sendWet = false
        ) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(freq * jitter, start + offset);
          if (endFreq) {
            osc.frequency.exponentialRampToValueAtTime(
              Math.max(40, endFreq * jitter),
              start + offset + dur
            );
          }
          gain.gain.setValueAtTime(0.0001, start + offset);
          gain.gain.exponentialRampToValueAtTime(
            Math.max(0.0002, peak * volumeScale),
            start + offset + 0.014
          );
          gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + dur);
          osc.connect(gain);
          gain.connect(targetNode);
          if (sendWet) gain.connect(bus.wet);
          osc.start(start + offset);
          osc.stop(start + offset + dur + 0.03);
        };

        if (kind === "win") {
          // Playful marimba + glockenspiel victory arpeggio with courtyard shimmer
          const arpeggio: Array<[number, number, number]> = [
            [523.25, 0, 0.24],
            [659.25, 0.085, 0.24],
            [783.99, 0.17, 0.26],
            [987.77, 0.255, 0.28],
            [1174.66, 0.34, 0.34],
            [1567.98, 0.43, 0.46],
          ];
          for (const [f, off, dur] of arpeggio) {
            playTone(f, off, dur, "sine", 0.056, undefined, true);
            playTone(f * 2, off, dur * 0.52, "triangle", 0.015, undefined, true);
          }
        } else if (kind === "draw") {
          // Gentle warm resolving courtyard chord
          playTone(392.0, 0, 0.32, "sine", 0.04, undefined, true);
          playTone(523.25, 0.05, 0.34, "sine", 0.038, undefined, true);
          playTone(659.25, 0.1, 0.38, "triangle", 0.022, undefined, true);
        } else if (kind === "select") {
          // Crisp porcelain lift-off click + rising kalimba overtone
          triggerNoise(ctx, targetNode, start, 0.025, 1600, 2600, 3.8, 0.016 * volumeScale);
          playTone(stepFreq, 0, 0.075, "sine", 0.036, stepFreq * 1.25);
          playTone(stepFreq * 1.5, 0.032, 0.11, "sine", 0.026, undefined, true);
        } else if (kind === "deselect") {
          playTone(stepFreq * 1.25, 0, 0.065, "sine", 0.028, stepFreq);
        } else if (kind === "hop") {
          // Warm breezy arc swoosh followed by cushioned stoneware landing + sparkle
          triggerNoise(ctx, targetNode, start, 0.145, 360, 960, 2.2, 0.04 * volumeScale);
          playTone(235, 0.08, 0.12, "sine", 0.058, 118);
          playTone(1760, 0.09, 0.05, "sine", 0.02, undefined, true);
          playTone(stepFreq * 1.25, 0.105, 0.16, "sine", 0.04, undefined, true);
        } else if (kind === "place") {
          // Layered stoneware clink + sub-thump + seasonal pentatonic marimba voice
          triggerNoise(ctx, targetNode, start, 0.038, 2500, 1450, 4.4, 0.026 * volumeScale);
          playTone(172, 0, 0.065, "sine", 0.048, 84);
          playTone(2240, 0, 0.042, "sine", 0.02);
          playTone(stepFreq, 0.006, 0.14, "sine", 0.046, undefined, true);
          playTone(stepFreq * 1.5, 0.052, 0.15, "sine", 0.026, undefined, true);
        } else if (kind === "hover") {
          // Whisper-quiet felt/wooden cursor brush over valid interactive tiles
          triggerNoise(ctx, targetNode, start, 0.014, 1900, 1300, 4.5, 0.0055 * volumeScale);
          playTone(980, 0, 0.02, "sine", 0.0055, 860);
        } else if (kind === "undo") {
          // Quick downward rewind pair
          triggerNoise(ctx, targetNode, start, 0.05, 1600, 720, 2.8, 0.014 * volumeScale);
          playTone(659.25, 0, 0.07, "sine", 0.034);
          playTone(493.88, 0.048, 0.11, "sine", 0.032, undefined, true);
        } else if (kind === "redo") {
          // Crisp forward snap pair
          triggerNoise(ctx, targetNode, start, 0.045, 760, 1750, 2.8, 0.014 * volumeScale);
          playTone(493.88, 0, 0.065, "sine", 0.032);
          playTone(659.25, 0.045, 0.11, "sine", 0.035, undefined, true);
        } else if (kind === "threat") {
          // Delicate harmonic bell warning with crystal shimmer
          playTone(587.33, 0, 0.18, "sine", 0.036, undefined, true);
          playTone(830.61, 0.075, 0.24, "triangle", 0.026, undefined, true);
        } else if (kind === "blocked") {
          // Relieved major chord resolution
          playTone(659.25, 0, 0.13, "sine", 0.036, undefined, true);
          playTone(987.77, 0.065, 0.18, "sine", 0.038, undefined, true);
          playTone(1318.5, 0.12, 0.22, "sine", 0.024, undefined, true);
        } else if (kind === "invalid") {
          playTone(174.6, 0, 0.13, "triangle", 0.046, 132);
          playTone(146.8, 0.075, 0.15, "triangle", 0.038, 112);
        } else if (kind === "restart") {
          playTone(392, 0, 0.11, "sine", 0.04, undefined, true);
          playTone(493.88, 0.05, 0.12, "sine", 0.038, undefined, true);
          playTone(587.33, 0.1, 0.18, "sine", 0.044, undefined, true);
        } else if (kind === "click") {
          triggerNoise(ctx, targetNode, start, 0.02, 2000, 1250, 4.2, 0.015 * volumeScale);
          playTone(760, 0, 0.04, "sine", 0.021, 680);
        } else if (kind === "tick") {
          // Ultra-lightweight wooden card/keycap hover detent
          triggerNoise(ctx, targetNode, start, 0.014, 2600, 1700, 5.2, 0.008 * volumeScale);
          playTone(1380, 0, 0.024, "sine", 0.01, 920);
        } else if (kind === "pop") {
          // Crisp cork/ceramic pop for spark bursts & switches
          playTone(460, 0, 0.055, "sine", 0.028, 980);
          playTone(1480, 0.022, 0.055, "triangle", 0.016, undefined, true);
        } else if (kind === "whoosh") {
          // Soft airy sweep for popovers and drawers
          triggerNoise(ctx, targetNode, start, 0.1, 460, 1320, 2.0, 0.016 * volumeScale);
        } else if (kind === "poke") {
          // Soft clay squeak-giggle
          playTone(720, 0, 0.07, "triangle", 0.044, 1140);
          playTone(1318.5, 0.055, 0.095, "sine", 0.036, 1520, true);
        } else if (kind === "cheer") {
          playTone(659.25, 0, 0.12, "sine", 0.04, undefined, true);
          playTone(880, 0.07, 0.12, "sine", 0.042, undefined, true);
          playTone(1318.5, 0.14, 0.24, "sine", 0.044, undefined, true);
        }
      } catch {
        // Audio is optional; ignore unavailable contexts.
      }
    },
    [ensureSfxBus, triggerNoise]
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
