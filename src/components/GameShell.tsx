"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Volume2, VolumeX } from "lucide-react";
import ToyBoard from "./ToyBoard";
import OnlinePanel from "./OnlinePanel";
import SiteHeader from "./SiteHeader";
import { RollingNumber, useTactile } from "./TactileLayer";
import {
  IconPlusToken,
  IconRedo,
  IconRestart,
  IconRingToken,
  IconRotateCamera,
  IconUndo,
} from "./icons/TriadIcons";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { usePlayer } from "@/hooks/usePlayer";
import { useAudio } from "@/providers/AudioProvider";
import {
  AI_DIFFICULTIES,
  COINS_PER_PLAYER,
  applyMove,
  chooseAIMove,
  handleCellClick as handleCellClickLogic,
  initialState,
  playerCoins,
  positionKey,
  undo as undoState,
  type Cell,
  type Difficulty,
  type GameState,
  type Phase,
  type Player,
} from "@/lib/game";
import type { MatchRewardSummary } from "@/lib/player-types";
import {
  EASE_OUT_EXPO,
  OPACITY_FADE,
  SPRING_TACTILE,
  panelReveal,
} from "@/lib/motion";

type Mode = "local" | "ai" | "online";
export type PlayAction = "match" | "room" | "invite";

export interface GameShellProps {
  initialMode?: Mode;
  initialDifficulty?: Difficulty;
  initialAction?: PlayAction | null;
  tutorial?: boolean;
}

const PLAYER_CLASS: Record<Player, string> = { 1: "blue", 2: "pink" };

function PlayerAvatar({ player }: { player: Player }) {
  return (
    <span
      className={`player-avatar player-avatar--${player === 1 ? "blue" : "pink"}`}
      aria-hidden="true"
    >
      {player === 1 ? <IconPlusToken /> : <IconRingToken />}
    </span>
  );
}

export default function GameShell({
  initialMode = "local",
  initialDifficulty = "master",
  initialAction = null,
  tutorial = false,
}: GameShellProps = {}) {
  const [state, setState] = useState<GameState>(initialState);
  const [redoStack, setRedoStack] = useState<GameState[]>([]);
  const [mode, setMode] = useState<Mode>(initialMode);
  const difficulty = initialDifficulty;
  const [viewAngle, setViewAngle] = useState(0);
  const [resetViewSignal, setResetViewSignal] = useState(0);
  const [, setHoveredCell] = useState<Cell | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [selectedPick, setSelectedPick] = useState<{
    cell: Cell;
    moveCount: number;
    round: number;
  } | null>(null);
  const [invalidSignal, setInvalidSignal] = useState(0);
  const [invalidCell, setInvalidCell] = useState<Cell | null>(null);
  const [restartSignal, setRestartSignal] = useState(0);
  const [localRound, setLocalRound] = useState(0);
  const [wins, setWins] = useState<Record<string, Player>>({});
  const [lastReward, setLastReward] = useState<MatchRewardSummary | null>(null);
  const [showTutorial, setShowTutorial] = useState(tutorial);
  const [guestPromptDue, setGuestPromptDue] = useState(false);
  const [rematchHover, setRematchHover] = useState(false);
  const [cameraInteracted, setCameraInteracted] = useState(false);
  const roundStartRef = useRef(0);
  const submittedRef = useRef<Set<string>>(new Set());
  const guestPromptedRef = useRef(false);
  const actionAppliedRef = useRef(false);
  const reduced = useReducedMotion();
  const { playChime, setCelebrating, muted, toggleMute } = useAudio();
  const { triggerBurst, fireHaptic } = useTactile();
  const { player, refresh, updateLocalPlayer, openSignIn } = usePlayer();
  const handleInviteJoined = useCallback(() => setMode("online"), []);
  const online = useOnlineRoom({ onInviteJoined: handleInviteJoined });

  const onlineState = online.snapshot?.state ?? null;
  const displayState = mode === "online" && onlineState ? onlineState : state;
  const mySeat = online.seat;
  const round = online.snapshot?.round ?? localRound;
  const localSelected =
    selectedPick && selectedPick.moveCount === displayState.moveCount && selectedPick.round === round
      ? selectedPick.cell
      : null;

  const setLocalSelected = useCallback(
    (cell: Cell | null) =>
      setSelectedPick(
        cell === null ? null : { cell, moveCount: displayState.moveCount, round }
      ),
    [displayState.moveCount, round]
  );

  const solCoins = useMemo(() => playerCoins(displayState.board, 1), [displayState.board]);
  const tideCoins = useMemo(() => playerCoins(displayState.board, 2), [displayState.board]);

  const diffLabel =
    AI_DIFFICULTIES.find((d) => d.id === difficulty)?.label ?? "Garden";
  const solName =
    mode === "online" ? (online.snapshot?.seats[1]?.name ?? "Player X") : "Player X";
  const tideName =
    mode === "online"
      ? (online.snapshot?.seats[2]?.name ?? "Player O")
      : mode === "ai"
        ? `${diffLabel} AI`
        : "Player O";

  const myCoins = mySeat === 1 ? solCoins : tideCoins;
  const turnCoins = displayState.turn === 1 ? solCoins : tideCoins;
  const basePhase: Phase = displayState.phase;
  const effectivePhase: Phase =
    mode === "online" && mySeat !== null
      ? myCoins.length < COINS_PER_PLAYER
        ? "place"
        : localSelected !== null
          ? "target"
          : "select"
      : basePhase === "place" && turnCoins.length >= COINS_PER_PLAYER
        ? "select"
        : basePhase;
  const effectiveSelected = mode === "online" ? localSelected : displayState.selected;

  const canPlayOnline =
    mode === "online" &&
    Boolean(online.snapshot?.matched) &&
    mySeat !== null &&
    displayState.turn === mySeat &&
    !displayState.winner &&
    !displayState.draw &&
    !online.busy;

  const isAiThinking = mode === "ai" && state.turn === 2 && !state.winner && !state.draw;
  const canUndo = mode !== "online" && state.history.length > 0 && !isAiThinking;
  const canRedo = mode !== "online" && redoStack.length > 0 && !isAiThinking;
  const showFigurineX =
    mode === "online" ? (online.snapshot ? Boolean(online.snapshot.seats[1]) : true) : true;
  const showFigurineO =
    mode === "online" ? (online.snapshot ? Boolean(online.snapshot.seats[2]) : false) : true;

  const gameKey =
    mode === "online" && online.snapshot
      ? `${online.snapshot.code}-${online.snapshot.round}`
      : `${mode}-${localRound}`;
  const winChimeKeyRef = useRef("");

  const score = useMemo(() => {
    const values = Object.values(wins);
    return {
      x: values.filter((p) => p === 1).length,
      o: values.filter((p) => p === 2).length,
    };
  }, [wins]);

  useEffect(() => {
    const winner = displayState.winner;
    if (winner && !wins[gameKey]) {
      queueMicrotask(() => {
        setWins((prev) => (prev[gameKey] ? prev : { ...prev, [gameKey]: winner }));
      });
    }
    if (winner && displayState.winningLine) {
      const key = `${gameKey}-${displayState.moveCount}`;
      if (winChimeKeyRef.current !== key) {
        winChimeKeyRef.current = key;
        playChime("win");
        fireHaptic(24);
        if (typeof window !== "undefined") {
          const cx = window.innerWidth * 0.5;
          const cy = Math.min(window.innerHeight * 0.25, 160);
          const tone = winner === 1 ? "cobalt" : "coral";
          triggerBurst(cx - 56, cy, tone, 9);
          window.setTimeout(() => triggerBurst(cx + 56, cy, "gold", 9), 110);
        }
      }
    } else if (!winner) {
      winChimeKeyRef.current = "";
    }
  }, [
    displayState.winner,
    displayState.winningLine,
    displayState.moveCount,
    gameKey,
    wins,
    playChime,
    fireHaptic,
    triggerBurst,
  ]);

  const prevMoveCountRef = useRef(displayState.moveCount);
  useEffect(() => {
    const previous = prevMoveCountRef.current;
    prevMoveCountRef.current = displayState.moveCount;
    if (displayState.moveCount > previous && displayState.lastMove?.from === null) {
      const col = displayState.lastMove.to % 3;
      playChime("place", { pan: (col - 1) * 0.35, step: displayState.moveCount - 1 });
    }
  }, [displayState.moveCount, displayState.lastMove, playChime]);

  const prevSelectedRef = useRef<{ cell: Cell | null; moveCount: number }>({
    cell: effectiveSelected,
    moveCount: displayState.moveCount,
  });
  useEffect(() => {
    const previous = prevSelectedRef.current;
    prevSelectedRef.current = { cell: effectiveSelected, moveCount: displayState.moveCount };
    if (effectiveSelected !== previous.cell) {
      if (effectiveSelected !== null) {
        const col = effectiveSelected % 3;
        playChime("select", { pan: (col - 1) * 0.35, step: displayState.moveCount });
      } else if (
        previous.cell !== null &&
        displayState.moveCount === previous.moveCount &&
        !displayState.winner &&
        !displayState.draw
      ) {
        const col = previous.cell % 3;
        playChime("deselect", { pan: (col - 1) * 0.35, step: displayState.moveCount });
      }
    }
  }, [effectiveSelected, displayState.moveCount, displayState.winner, displayState.draw, playChime]);

  const prevDrawRef = useRef(false);
  useEffect(() => {
    if (displayState.draw && !prevDrawRef.current) {
      playChime("draw");
    }
    prevDrawRef.current = Boolean(displayState.draw);
  }, [displayState.draw, playChime]);

  useEffect(() => {
    if (mode === "online" && online.snapshot?.round) {
      queueMicrotask(() => setRestartSignal((s) => s + 1));
    }
  }, [mode, online.snapshot?.round]);

  const rejectCell = useCallback(
    (cell: Cell) => {
      setInvalidCell(cell);
      setInvalidSignal((s) => s + 1);
      playChime("invalid");
    },
    [playChime]
  );

  const handleCellClick = useCallback(
    (cell: Cell) => {
      if (mode !== "online") {
        const next = handleCellClickLogic(displayState, cell);
        if (next === displayState) {
          rejectCell(cell);
          return;
        }
        setRedoStack([]);
        setState(next);
        return;
      }
      if (!canPlayOnline || mySeat === null) {
        rejectCell(cell);
        return;
      }
      if (myCoins.length < COINS_PER_PLAYER) {
        if (displayState.board[cell] !== 0) {
          rejectCell(cell);
          return;
        }
        void online.sendMove(cell, null);
        return;
      }
      if (displayState.board[cell] === mySeat) {
        setLocalSelected(localSelected === cell ? null : cell);
        return;
      }
      if (localSelected !== null && displayState.board[cell] === 0) {
        const from = localSelected;
        setLocalSelected(null);
        void online.sendMove(cell, from);
        return;
      }
      rejectCell(cell);
    },
    [
      mode,
      displayState,
      rejectCell,
      canPlayOnline,
      mySeat,
      myCoins.length,
      localSelected,
      online,
      setLocalSelected,
    ]
  );

  const handleUndo = useCallback(() => {
    if (mode === "online" || state.history.length === 0 || isAiThinking) return;
    const steps = mode === "ai" && state.turn === 1 && state.history.length >= 2 ? 2 : 1;
    let current = state;
    const removed: GameState[] = [];
    for (let i = 0; i < steps; i++) {
      const previous = undoState(current);
      if (previous === current) break;
      removed.push(current);
      current = previous;
    }
    if (removed.length === 0) return;
    playChime("undo");
    setState(current);
    setSelectedPick(null);
    setRedoStack((stack) => [...stack, ...removed]);
  }, [mode, state, isAiThinking, playChime]);

  const handleRedo = useCallback(() => {
    if (mode === "online" || redoStack.length === 0 || isAiThinking) return;
    const next = redoStack[redoStack.length - 1];
    playChime("redo");
    setRedoStack(redoStack.slice(0, -1));
    setState(next);
    setSelectedPick(null);
  }, [mode, redoStack, isAiThinking, playChime]);

  const handleResetView = useCallback(() => {
    playChime("click");
    setCameraInteracted(true);
    setViewAngle(0);
    setResetViewSignal((s) => s + 1);
  }, [playChime]);

  const handleReset = useCallback(() => {
    setState(initialState());
    setRedoStack([]);
    setSelectedPick(null);
    setHoveredCell(null);
    setLocalRound((r) => r + 1);
    setRestartSignal((s) => s + 1);
    setLastReward(null);
    roundStartRef.current = Date.now();
    playChime("restart");
    if (mode === "online" && online.snapshot) void online.leave();
  }, [mode, online, playChime]);

  useEffect(() => {
    if (mode !== "ai" || state.turn !== 2 || state.winner || state.draw) return;
    const recent = new Set<string>();
    for (const entry of state.history.slice(-8)) recent.add(positionKey(entry.board, entry.turn));
    recent.add(positionKey(state.board, 2));

    const timer = window.setTimeout(() => {
      const move = chooseAIMove(state.board, 2, difficulty, recent);
      if (move) {
        setRedoStack([]);
        setState((prev) => applyMove(prev, move));
      }
    }, 420);
    return () => window.clearTimeout(timer);
  }, [mode, state, difficulty]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "escape") {
        if (rulesOpen) setRulesOpen(false);
        else setLocalSelected(null);
      } else if (key === "r") {
        handleResetView();
      } else if (key === "u") {
        handleUndo();
      } else if (key === "y") {
        handleRedo();
      } else if (key === "n") {
        handleReset();
      } else if (key === "?") {
        setRulesOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [rulesOpen, handleRedo, handleReset, handleUndo, handleResetView, setLocalSelected]);

  useEffect(() => {
    if (actionAppliedRef.current) return;
    if (!initialAction || !online.identity.id) return;
    actionAppliedRef.current = true;
    queueMicrotask(() => setMode("online"));
    if (initialAction === "match") void online.findMatch();
    else if (initialAction === "room") void online.createRoom();
    else if (initialAction === "invite") void online.createRoomAndInvite();
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("action");
      window.history.replaceState({}, "", url.toString());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAction, online.identity.id]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setState(initialState());
      setRedoStack([]);
      setSelectedPick(null);
      setHoveredCell(null);
      setLocalRound(0);
      setWins({});
      setLastReward(null);
      submittedRef.current.clear();
      roundStartRef.current = Date.now();
      setRestartSignal((s) => s + 1);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    roundStartRef.current = Date.now();
  }, [gameKey]);

  const boardFinished = Boolean(displayState.winner || displayState.draw);
  useEffect(() => {
    setCelebrating(boardFinished);
    return () => setCelebrating(false);
  }, [boardFinished, setCelebrating]);

  useEffect(() => {
    if (!boardFinished) return;
    if (submittedRef.current.has(gameKey)) return;
    submittedRef.current.add(gameKey);

    if (mode === "online") {
      if (online.snapshot?.matched) void refresh();
    } else {
      const allStates = [...displayState.history, displayState];
      const hops = allStates.filter(
        (entry) => entry.lastMove && entry.lastMove.from !== null
      ).length;
      const payload = {
        mode: mode === "ai" ? "AI" : "LOCAL",
        aiDifficulty: difficulty,
        winner: displayState.winner === 1 ? "X" : displayState.winner === 2 ? "O" : "DRAW",
        movesCount: displayState.moveCount,
        hopsCount: hops,
        durationSec: Math.max(
          1,
          Math.round((Date.now() - (roundStartRef.current || Date.now())) / 1000)
        ),
        clientMatchId: `solo:${player?.id ?? "anon"}:${crypto.randomUUID()}`,
      };
      void fetch("/api/matches/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(async (response) => {
          if (!response.ok) return;
          const data = (await response.json().catch(() => null)) as
            | { player?: Parameters<typeof updateLocalPlayer>[0]; reward?: MatchRewardSummary }
            | null;
          if (data?.player) updateLocalPlayer(data.player);
          if (data?.reward) setLastReward(data.reward);
          void refresh();
        })
        .catch(() => undefined);
    }

    if (player?.isGuest) {
      queueMicrotask(() => setGuestPromptDue(true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardFinished, gameKey]);

  useEffect(() => {
    if (!guestPromptDue) return;
    const timer = window.setTimeout(() => {
      setGuestPromptDue(false);
      if (guestPromptedRef.current) return;
      if (typeof window !== "undefined" && window.localStorage.getItem("triad-guest-prompted"))
        return;
      if (!player?.isGuest) return;
      guestPromptedRef.current = true;
      if (typeof window !== "undefined") window.localStorage.setItem("triad-guest-prompted", "1");
      openSignIn("first-game");
    }, 900);
    return () => window.clearTimeout(timer);
  }, [guestPromptDue, player?.isGuest, openSignIn]);

  const onlineWaiting = mode === "online" && (!online.snapshot || !online.snapshot.matched);
  const roundNumber = online.snapshot?.round ?? localRound + 1;
  const turnActive = !displayState.winner && !displayState.draw && !onlineWaiting;
  const activeX = turnActive && displayState.turn === 1;
  const activeO = turnActive && displayState.turn === 2;
  const showRotateHint = !cameraInteracted && displayState.moveCount === 0;

  // Concise whisper-clean bottom turn prompt
  const status = (() => {
    const color = displayState.winner
      ? PLAYER_CLASS[displayState.winner]
      : displayState.draw
        ? "gold"
        : PLAYER_CLASS[displayState.turn];

    if (mode === "online") {
      if (!online.snapshot) {
        return { color, label: "Online · Choose Quick Match or Room", showCancel: false };
      }
      if (!online.snapshot.matched) {
        return { color, label: `Room ${online.snapshot.code} · Waiting for opponent`, showCancel: false };
      }
      if (displayState.winner) {
        return {
          color,
          label: `${displayState.winner === 1 ? solName : tideName} wins!`,
          showCancel: false,
        };
      }
      if (displayState.draw) {
        return { color, label: "Draw · Threefold repeat", showCancel: false };
      }
      const myTurn = displayState.turn === mySeat;
      const who = myTurn ? "Your turn" : displayState.turn === 1 ? solName : tideName;
      const placed = turnCoins.length;
      const step = !myTurn
        ? "Thinking…"
        : effectivePhase === "place"
          ? `Place ${placed + 1}/3`
          : effectivePhase === "select"
            ? "Hop a piece"
            : "Tap an open tile";
      return {
        color,
        label: `${who} · ${step}`,
        showCancel: myTurn && effectivePhase === "target" && effectiveSelected !== null && canPlayOnline,
      };
    }

    if (displayState.winner) {
      return {
        color,
        label: `${displayState.winner === 1 ? solName : tideName} wins!`,
        showCancel: false,
      };
    }
    if (displayState.draw) {
      return { color, label: "Draw · Threefold repeat", showCancel: false };
    }
    if (mode === "ai" && isAiThinking) {
      return { color, label: `${tideName} · Thinking…`, showCancel: false };
    }
    const who = displayState.turn === 1 ? solName : tideName;
    const tokenMark = displayState.turn === 1 ? "X" : "O";
    const step =
      effectivePhase === "place"
        ? `Place ${turnCoins.length + 1}/3`
        : effectivePhase === "select"
          ? `Pick an ${tokenMark} piece to hop`
          : "Tap any empty tile";
    return {
      color,
      label: `${who} · ${step}`,
      showCancel: effectivePhase === "target" && effectiveSelected !== null,
    };
  })();

  const spring = reduced ? { duration: 0 } : SPRING_TACTILE;
  const reveal = panelReveal(reduced);

  const renderPlayerPill = (seatPlayer: Player) => {
    const isX = seatPlayer === 1;
    const active = isX ? activeX : activeO;
    const coins = isX ? solCoins : tideCoins;
    const displayName = isX ? solName : tideName;
    const isYou = mode === "online" && mySeat === seatPlayer;
    const scoreValue = isX ? score.x : score.o;
    return (
      <div
        className={`player-pill player-pill--${isX ? "x" : "o"}${active ? " is-active" : ""}`}
        data-active={active}
      >
        {active && (
          <motion.span
            className="player-pill__ring"
            layoutId="active-turn-ring"
            transition={spring}
            aria-hidden="true"
          />
        )}
        <PlayerAvatar player={seatPlayer} />
        <span className="player-pill__info">
          <strong className="player-pill__name">
            <span className="player-pill__name-text">{displayName}</span>
            {isYou && <em className="player-you-tag">You</em>}
          </strong>
          <span className="player-pill__pieces">
            <span className="sr-only">
              {displayName} has {coins.length} of 3 pieces placed
            </span>
            {[0, 1, 2].map((i) => {
              const filled = i < coins.length;
              const isSelected = effectivePhase === "target" && effectiveSelected === coins[i];
              return (
                <motion.i
                  key={i}
                  aria-hidden="true"
                  className={`piece-dot${filled ? " is-filled" : ""}${isSelected ? " is-selected" : ""}`}
                  animate={
                    reduced
                      ? undefined
                      : filled
                        ? { scale: isSelected ? 1.28 : 1 }
                        : { scale: 0.9 }
                  }
                  transition={SPRING_TACTILE}
                />
              );
            })}
          </span>
        </span>
        <span className="player-pill__score tnum">
          <span className="sr-only">
            {scoreValue} {scoreValue === 1 ? "win" : "wins"}
          </span>
          <span className="player-pill__score-num" aria-hidden="true">
            <RollingNumber value={scoreValue} />
          </span>
          <span className="player-pill__score-unit" aria-hidden="true">
            {scoreValue === 1 ? "win" : "wins"}
          </span>
        </span>
      </div>
    );
  };

  return (
    <main className="app-shell">
      <h1 className="sr-only">
        Triad Match — {mode === "ai" ? `VS ${diffLabel} AI` : mode === "online" ? "Online Match" : "Local Match"}
      </h1>
      <SiteHeader
        onLeavePlay={() => {
          if (mode === "online" && online.snapshot) void online.leave();
        }}
      />

      <section className="playfield" aria-labelledby="playfield-heading">
        <h2 id="playfield-heading" className="sr-only">
          Game board and score controls
        </h2>
        <div className="stage">
          <ToyBoard
            board={displayState.board}
            turn={displayState.turn}
            phase={effectivePhase}
            selected={effectiveSelected}
            winningLine={displayState.winningLine}
            winner={displayState.winner}
            draw={displayState.draw}
            moveCount={displayState.moveCount}
            round={round}
            lastMove={displayState.lastMove}
            lastMovePlayer={displayState.lastMovePlayer}
            score={score}
            invalidSignal={invalidSignal}
            invalidCell={invalidCell}
            restartSignal={restartSignal}
            canInteract={mode !== "online" || canPlayOnline}
            viewAngle={viewAngle}
            resetViewSignal={resetViewSignal}
            onCellClick={handleCellClick}
            onHoverCell={setHoveredCell}
            onViewAngleChange={(a) => {
              setCameraInteracted(true);
              setViewAngle(a);
            }}
            onBoardDrag={() => setCameraInteracted(true)}
            rematchHover={rematchHover}
            showFigurineX={showFigurineX}
            showFigurineO={showFigurineO}
            onFigurinePoke={(p) => playChime(displayState.winner === p ? "cheer" : "poke")}
            onGameChime={(kind) => playChime(kind)}
          />

          {showTutorial && (
            <motion.div
              className="tutorial-card"
              role="note"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              transition={reduced ? OPACITY_FADE : { duration: 0.36, ease: EASE_OUT_EXPO }}
            >
              <div>
                <strong>Quick tutorial</strong>
                <span>
                  Place 3 pieces, then lift one and hop it to any open tile. Align 3 in a row to
                  win.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowTutorial(false)}
                aria-label="Dismiss tutorial"
              >
                ×
              </button>
            </motion.div>
          )}

          {displayState.winner && (
            <div
              className={`win-banner win-banner--${PLAYER_CLASS[displayState.winner]}`}
              role="status"
            >
              <span>
                {displayState.winner === 1 ? solName : tideName} wins!
                {lastReward &&
                  (lastReward.xp > 0 || lastReward.coins > 0 || lastReward.eloDelta !== 0) && (
                    <em className="win-banner__reward tnum">
                      +{lastReward.xp} XP · +{lastReward.coins} coins
                      {lastReward.eloDelta !== 0
                        ? ` · ${lastReward.eloDelta > 0 ? "+" : ""}${lastReward.eloDelta} Elo`
                        : ""}
                    </em>
                  )}
              </span>
              {mode === "online" ? (
                <button
                  type="button"
                  onClick={() => void online.voteRematch()}
                  onMouseEnter={() => setRematchHover(true)}
                  onMouseLeave={() => setRematchHover(false)}
                  onFocus={() => setRematchHover(true)}
                  onBlur={() => setRematchHover(false)}
                >
                  {online.seat !== null && online.snapshot?.rematchVotes.includes(online.seat)
                    ? "Rematch voted"
                    : "Rematch"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleReset}
                  onMouseEnter={() => setRematchHover(true)}
                  onMouseLeave={() => setRematchHover(false)}
                  onFocus={() => setRematchHover(true)}
                  onBlur={() => setRematchHover(false)}
                >
                  Play again
                </button>
              )}
            </div>
          )}

          {displayState.draw && (
            <div className="win-banner win-banner--draw" role="status">
              <span>It&apos;s a draw!</span>
              {mode === "online" ? (
                <button
                  type="button"
                  onClick={() => void online.voteRematch()}
                  onMouseEnter={() => setRematchHover(true)}
                  onMouseLeave={() => setRematchHover(false)}
                  onFocus={() => setRematchHover(true)}
                  onBlur={() => setRematchHover(false)}
                >
                  {online.seat !== null && online.snapshot?.rematchVotes.includes(online.seat)
                    ? "Rematch voted"
                    : "Rematch"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleReset}
                  onMouseEnter={() => setRematchHover(true)}
                  onMouseLeave={() => setRematchHover(false)}
                  onFocus={() => setRematchHover(true)}
                  onBlur={() => setRematchHover(false)}
                >
                  Play again
                </button>
              )}
            </div>
          )}

          <div
            className={`rotate-hint${showRotateHint ? "" : " is-hidden"}`}
            aria-hidden={!showRotateHint}
          >
            <svg className="rotate-hint__arc" viewBox="0 0 150 36" aria-hidden="true">
              <path
                d="M14 27C34 9 106 7 130 23"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeDasharray="0.5 7"
              />
              <path
                d="M122 14l9 9-12 3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="rotate-hint__label">Drag to rotate</span>
          </div>
        </div>

        <div className="sr-only" role="group" aria-label="Board squares, keyboard controls">
          {[0, 1, 2].map((row) =>
            [0, 1, 2].map((col) => {
              const cell = col + 3 * row;
              const occupant = displayState.board[cell];
              return (
                <button
                  key={cell}
                  type="button"
                  onClick={() => handleCellClick(cell)}
                  onFocus={() => setHoveredCell(cell)}
                  onBlur={() => setHoveredCell(null)}
                  aria-label={`Square ${col + 1},${row + 1}, ${
                    occupant ? (occupant === 1 ? solName : tideName) + " piece" : "empty"
                  }`}
                  disabled={
                    Boolean(displayState.winner || displayState.draw) ||
                    (mode === "online" && !canPlayOnline)
                  }
                >
                  Place or move on square {col + 1},{row + 1}
                </button>
              );
            })
          )}
        </div>

        {/* Left compact HUD: Player X/O score pills */}
        <aside className="rail rail--left" aria-label="Players">
          <div className="players-stack" role="group" aria-label="Players">
            {renderPlayerPill(1)}
            {renderPlayerPill(2)}
          </div>
        </aside>

        {/* Right online lobby drawer (when Online mode selected) */}
        <aside className="rail rail--right" aria-label="Online room">
          <AnimatePresence>
            {mode === "online" && (
              <motion.div
                key="online-panel"
                className="online-panel-wrap"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                transition={reduced ? OPACITY_FADE : { duration: 0.24, ease: EASE_OUT_EXPO }}
              >
                <OnlinePanel online={online} />
              </motion.div>
            )}
          </AnimatePresence>
        </aside>

        <nav className="sr-only" aria-label="Site directory">
          <Link href="/">Main Menu</Link>
          <Link href="/rules">How to play</Link>
          <Link href="/leaderboard">Leaderboard</Link>
          <Link href="/sitemap.xml">Site Map</Link>
        </nav>

        {/* Unified cohesive bottom command dock (status + 5 labeled tactile controls) */}
        <div className="hud-command-bar">
          <footer
            className={`toast-bar status-bar toast-bar--${status.color}`}
            role="status"
            aria-live="polite"
          >
            <span className="toast-bar__group">
              <span className="toast-bar__dot" aria-hidden="true" />
              <strong className="toast-bar__title">{status.label}</strong>
            </span>
            {status.showCancel && (
              <button
                type="button"
                className="toast-bar__action"
                onClick={() => setLocalSelected(null)}
              >
                Switch piece
              </button>
            )}
            <span className="toast-bar__meta tnum">
              Move {displayState.moveCount} · Round {roundNumber}
            </span>
          </footer>

          <div className="hud-dock-pill" role="group" aria-label="Board controls">
            {mode !== "online" && (
              <>
                <button
                  type="button"
                  className="hud-circle-btn"
                  onClick={handleUndo}
                  disabled={!canUndo}
                  aria-label="Undo"
                  data-tip="Undo · U"
                >
                  <IconUndo />
                  <span className="hud-btn-label">Undo</span>
                </button>
                <button
                  type="button"
                  className="hud-circle-btn"
                  onClick={handleRedo}
                  disabled={!canRedo}
                  aria-label="Redo"
                  data-tip="Redo · Y"
                >
                  <IconRedo />
                  <span className="hud-btn-label">Redo</span>
                </button>
              </>
            )}
            <button
              type="button"
              className="hud-circle-btn"
              onClick={handleResetView}
              aria-label="Reset View"
              data-tip="Reset View · R"
            >
              <IconRotateCamera />
              <span className="hud-btn-label">View</span>
            </button>
            <button
              type="button"
              className={`hud-circle-btn hud-btn--sound${muted ? " is-muted" : ""}`}
              onClick={toggleMute}
              aria-label={muted ? "Unmute sound" : "Mute sound"}
              aria-pressed={muted}
              data-tip={muted ? "Unmute · M" : "Mute · M"}
            >
              {muted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
              <span className="hud-btn-label">{muted ? "Muted" : "Sound"}</span>
            </button>
            {mode !== "online" && (
              <button
                type="button"
                className="hud-circle-btn hud-circle-btn--reset"
                onClick={handleReset}
                aria-label="Restart"
                data-tip="Restart · N"
              >
                <IconRestart />
                <span className="hud-btn-label">Restart</span>
              </button>
            )}
          </div>
        </div>
      </section>

      <AnimatePresence>
        {rulesOpen && (
          <motion.div
            className="modal-backdrop"
            onClick={() => setRulesOpen(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduced ? OPACITY_FADE : { duration: 0.18, ease: "easeOut" }}
          >
            <motion.div
              className="modal rules-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="rules-title"
              onClick={(e) => e.stopPropagation()}
              initial={reveal.initial}
              animate={reveal.animate}
              exit={reveal.exit}
              transition={reveal.transition}
            >
              <div className="modal__head">
                <div>
                  <span className="eyebrow">How to play</span>
                  <h2 id="rules-title">Three pieces · Infinite hops</h2>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setRulesOpen(false)}
                  aria-label="Close rules"
                >
                  ×
                </button>
              </div>
              <ol className="rules-list">
                <li>
                  <strong>Place 3.</strong> Take turns dropping your three tokens into open wells.
                </li>
                <li>
                  <strong>Hop anywhere.</strong> Once all three are down, lift one and hop it to
                  any empty well.
                </li>
                <li>
                  <strong>Align 3.</strong> First line across, down, or diagonal wins immediately.
                </li>
                <li>
                  <strong>Threefold repeat.</strong> Same board and turn three times ends in a draw.
                </li>
              </ol>
              <p className="modal__hint">
                Shortcuts: <kbd>U</kbd> Undo · <kbd>Y</kbd> Redo · <kbd>R</kbd> Reset View ·{" "}
                <kbd>N</kbd> Restart · <kbd>M</kbd> Mute
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
