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
import { signIn as nextAuthSignIn, signOut as nextAuthSignOut } from "next-auth/react";
import type {
  PlayerMeResponse,
  PlayerProfile,
  QuestView,
  RecentMatch,
} from "@/lib/player-types";

const GUEST_ID_KEY = "triad-guest-id";
const PROFILE_CACHE_KEY = "triad-session-profile-v1";
const OAUTH_PENDING_KEY = "triad-oauth-pending";

function readCachedProfile(): PlayerProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerProfile;
    return parsed && typeof parsed.id === "string" && !parsed.isGuest ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedProfile(profile: PlayerProfile | null) {
  if (typeof window === "undefined") return;
  try {
    if (profile && !profile.isGuest) {
      window.sessionStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
    } else {
      window.sessionStorage.removeItem(PROFILE_CACHE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export interface SignInModalState {
  open: boolean;
  reason: "header" | "first-game" | "profile" | "locked" | null;
}

interface PlayerContextValue {
  player: PlayerProfile | null;
  recentMatches: RecentMatch[];
  quests: QuestView[];
  ready: boolean;
  loading: boolean;
  mockAuth: boolean;
  googleAuthConfigured: boolean;
  authBusy: boolean;
  authError: string | null;
  mergedNotice: string | null;
  signInModal: SignInModalState;
  profileModal: { open: boolean; edit: boolean };
  refresh: () => Promise<void>;
  refreshQuests: () => Promise<void>;
  signIn: (opts?: { email?: string; redirectTo?: string }) => Promise<{ ok: boolean; error?: string }>;
  signOutPlayer: () => Promise<void>;
  openSignIn: (reason?: SignInModalState["reason"]) => void;
  closeSignIn: () => void;
  clearAuthError: () => void;
  openProfile: (edit?: boolean) => void;
  closeProfile: () => void;
  updateLocalPlayer: (patch: Partial<PlayerProfile>) => void;
  updateUsername: (username: string) => Promise<{ ok: boolean; error?: string }>;
  patchPreferences: (data: { soundEnabled?: boolean; favoritePiece?: string }) => Promise<PlayerProfile | null>;
  claimQuest: (questId: string) => Promise<{ ok: boolean; error?: string }>;
  dismissMergedNotice: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside PlayerProvider");
  return ctx;
}

export function PlayerProvider({
  initialPlayer = null,
  children,
}: {
  initialPlayer?: PlayerProfile | null;
  children: ReactNode;
}) {
  const [player, setPlayer] = useState<PlayerProfile | null>(initialPlayer);
  const [recentMatches, setRecentMatches] = useState<RecentMatch[]>([]);
  const [quests, setQuests] = useState<QuestView[]>([]);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mockAuth, setMockAuth] = useState(false);
  const [googleAuthConfigured, setGoogleAuthConfigured] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [mergedNotice, setMergedNotice] = useState<string | null>(null);
  const [signInModal, setSignInModal] = useState<SignInModalState>({ open: false, reason: null });
  const [profileModal, setProfileModal] = useState({ open: false, edit: false });

  const mergeAttemptRef = useRef(false);
  const refreshSeqRef = useRef(0);

  const tryMergeGuest = useCallback(async (signedIn: PlayerProfile): Promise<PlayerProfile | null> => {
    if (signedIn.isGuest || typeof window === "undefined") return null;
    const stored = window.localStorage.getItem(GUEST_ID_KEY);
    if (!stored || mergeAttemptRef.current) return null;
    mergeAttemptRef.current = true;
    try {
      // The httpOnly guest cookie holds the signed guest token. localStorage only
      // remembers that this browser actually had guest progress before OAuth.
      const response = await fetch("/api/player/merge-guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hadGuestProgress: true }),
      });
      if (response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          merged?: boolean;
          player?: PlayerProfile | null;
          migrated?: { xp?: number; coins?: number; matches?: number };
        };
        window.localStorage.removeItem(GUEST_ID_KEY);
        if (data.merged) {
          const xp = data.migrated?.xp ?? 0;
          const coins = data.migrated?.coins ?? 0;
          const mergedMatches = data.migrated?.matches ?? 0;
          setMergedNotice(
            `Guest progress merged: +${xp} XP, +${coins} coins${mergedMatches ? ` and ${mergedMatches} ${mergedMatches === 1 ? "match" : "matches"}` : ""}.`
          );
          if (data.player) {
            setPlayer(data.player);
            writeCachedProfile(data.player);
            return data.player;
          }
          return signedIn;
        }
        return null;
      }
      if (response.status === 401 || response.status === 400) {
        window.localStorage.removeItem(GUEST_ID_KEY);
      }
      return null;
    } catch {
      return null;
    } finally {
      mergeAttemptRef.current = false;
    }
  }, []);

  const refreshInternal = useCallback(
    async (allowMerge: boolean) => {
      const seq = ++refreshSeqRef.current;
      setLoading(true);
      try {
        const response = await fetch("/api/player/me", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as PlayerMeResponse;
        if (seq !== refreshSeqRef.current) return;

        // Immediately reflect the Google or Guest profile in UI on first response
        setPlayer(data.player);
        writeCachedProfile(data.player);
        setRecentMatches(data.recentMatches ?? []);
        setQuests(data.quests ?? []);
        setMockAuth(Boolean(data.mockAuth));
        setGoogleAuthConfigured(Boolean(data.googleAuthConfigured));
        setReady(true);
        setAuthBusy(false);
        if (typeof window !== "undefined") {
          try {
            window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
          } catch {
            // ignore
          }
          if (data.player?.isGuest) {
            window.localStorage.setItem(GUEST_ID_KEY, data.player.id);
          }
        }

        // Run guest merge non-blocking in background and update totals cleanly in-place
        if (allowMerge && data.player && !data.player.isGuest) {
          void tryMergeGuest(data.player).then((mergedPlayer) => {
            if (mergedPlayer && seq === refreshSeqRef.current) {
              void fetch("/api/quests", { cache: "no-store" })
                .then((r) => (r.ok ? r.json() : null))
                .then((qData: { quests?: QuestView[] } | null) => {
                  if (qData?.quests && seq === refreshSeqRef.current) setQuests(qData.quests);
                })
                .catch(() => undefined);
            }
          });
        }
      } catch {
        // Offline or transient error: keep whatever was hydrated server-side.
      } finally {
        if (seq === refreshSeqRef.current) {
          setReady(true);
          setLoading(false);
          setAuthBusy(false);
        }
      }
    },
    [tryMergeGuest]
  );

  const refresh = useCallback(async () => {
    await refreshInternal(true);
  }, [refreshInternal]);

  const refreshQuests = useCallback(async () => {
    try {
      const response = await fetch("/api/quests", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { quests?: QuestView[]; player?: PlayerProfile };
      if (data.quests) setQuests(data.quests);
      if (data.player) setPlayer(data.player);
    } catch {
      // ignore
    }
  }, []);

  // Instantaneous pre-paint session cache restore + immediate server refresh
  useEffect(() => {
    const cached = readCachedProfile();
    const pendingOAuth =
      typeof window !== "undefined" &&
      (() => {
        try {
          return window.sessionStorage.getItem(OAUTH_PENDING_KEY) === "1";
        } catch {
          return false;
        }
      })();
    queueMicrotask(() => {
      if (cached && !player) setPlayer(cached);
      if (pendingOAuth) setAuthBusy(true);
      void refreshInternal(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshInternal]);

  const signIn = useCallback(
    async (opts?: { email?: string; redirectTo?: string }): Promise<{ ok: boolean; error?: string }> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        if (mockAuth) {
          const result = await nextAuthSignIn("dev-mock", {
            email: opts?.email ?? "nimbus@triad.test",
            redirect: false,
          });
          if (!result || result.error) {
            const message = "Dev mock sign-in failed. Please try again.";
            setAuthError(message);
            setAuthBusy(false);
            return { ok: false, error: message };
          }
          await refreshInternal(true);
          return { ok: true };
        }
        if (!googleAuthConfigured) {
          const message =
            "Google OAuth is not configured. Add AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET to your environment, or enable AUTH_DEV_BYPASS for local testing.";
          setAuthError(message);
          setAuthBusy(false);
          return { ok: false, error: message };
        }
        if (typeof window !== "undefined") {
          try {
            window.sessionStorage.setItem(OAUTH_PENDING_KEY, "1");
          } catch {
            // ignore
          }
        }
        const redirectTo =
          opts?.redirectTo ??
          (typeof window !== "undefined" ? window.location.pathname + window.location.search : "/");
        await nextAuthSignIn("google", { redirectTo });
        return { ok: true };
      } catch (err) {
        if (typeof window !== "undefined") {
          try {
            window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
          } catch {
            // ignore
          }
        }
        const message = err instanceof Error ? err.message : "Sign in failed.";
        setAuthError(message);
        setAuthBusy(false);
        return { ok: false, error: message };
      }
    },
    [mockAuth, googleAuthConfigured, refreshInternal]
  );

  const signOutPlayer = useCallback(async () => {
    setAuthBusy(true);
    try {
      await nextAuthSignOut({ redirect: false });
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(GUEST_ID_KEY);
        writeCachedProfile(null);
      }
      setProfileModal({ open: false, edit: false });
      setMergedNotice(null);
      await refreshInternal(false);
    } catch {
      // ignore
    } finally {
      setAuthBusy(false);
    }
  }, [refreshInternal]);

  const openSignIn = useCallback((reason: SignInModalState["reason"] = "header") => {
    setAuthError(null);
    setSignInModal({ open: true, reason });
  }, []);
  const closeSignIn = useCallback(() => {
    setSignInModal({ open: false, reason: null });
    setAuthError(null);
  }, []);
  const clearAuthError = useCallback(() => setAuthError(null), []);

  const openProfile = useCallback((edit = false) => setProfileModal({ open: true, edit }), []);
  const closeProfile = useCallback(() => setProfileModal({ open: false, edit: false }), []);

  const updateLocalPlayer = useCallback((patch: Partial<PlayerProfile>) => {
    setPlayer((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const updateUsername = useCallback(async (raw: string) => {
    const username = raw.trim();
    if (!/^[\p{L}\p{N}_ ]{3,18}$/u.test(username)) {
      return { ok: false, error: "Use 3–18 letters, numbers, spaces or underscores." };
    }
    try {
      const response = await fetch("/api/player/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });
      const data = (await response.json().catch(() => ({}))) as { player?: PlayerProfile; error?: string };
      if (!response.ok || !data.player) {
        return { ok: false, error: data.error ?? "Could not update username." };
      }
      setPlayer(data.player);
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error — please try again." };
    }
  }, []);

  const patchPreferences = useCallback(async (data: { soundEnabled?: boolean; favoritePiece?: string }) => {
    try {
      const response = await fetch("/api/player/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) return null;
      const body = (await response.json().catch(() => ({}))) as { player?: PlayerProfile };
      if (body.player) {
        setPlayer(body.player);
        return body.player;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const claimQuest = useCallback(async (questId: string) => {
    try {
      const response = await fetch("/api/quests/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questId }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        quest?: QuestView;
        player?: PlayerProfile;
        error?: string;
      };
      if (!response.ok || !data.quest || !data.player) {
        return { ok: false, error: data.error ?? "Could not claim quest." };
      }
      setPlayer(data.player);
      setQuests((prev) => prev.map((q) => (q.id === data.quest!.id ? data.quest! : q)));
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error — please try again." };
    }
  }, []);

  const dismissMergedNotice = useCallback(() => setMergedNotice(null), []);

  // Safety fallback merge trigger if guest token remains after redirect.
  useEffect(() => {
    if (!ready || !player || player.isGuest) return;
    if (typeof window === "undefined") return;
    if (!window.localStorage.getItem(GUEST_ID_KEY)) return;
    if (mergeAttemptRef.current) return;
    void tryMergeGuest(player);
  }, [ready, player, tryMergeGuest]);

  const value = useMemo<PlayerContextValue>(
    () => ({
      player,
      recentMatches,
      quests,
      ready,
      loading,
      mockAuth,
      googleAuthConfigured,
      authBusy,
      authError,
      mergedNotice,
      signInModal,
      profileModal,
      refresh,
      refreshQuests,
      signIn,
      signOutPlayer,
      openSignIn,
      closeSignIn,
      clearAuthError,
      openProfile,
      closeProfile,
      updateLocalPlayer,
      updateUsername,
      patchPreferences,
      claimQuest,
      dismissMergedNotice,
    }),
    [
      player,
      recentMatches,
      quests,
      ready,
      loading,
      mockAuth,
      googleAuthConfigured,
      authBusy,
      authError,
      mergedNotice,
      signInModal,
      profileModal,
      refresh,
      refreshQuests,
      signIn,
      signOutPlayer,
      openSignIn,
      closeSignIn,
      clearAuthError,
      openProfile,
      closeProfile,
      updateLocalPlayer,
      updateUsername,
      patchPreferences,
      claimQuest,
      dismissMergedNotice,
    ]
  );

  return <PlayerContext value={value}>{children}</PlayerContext>;
}
