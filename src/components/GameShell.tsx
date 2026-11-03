"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import ToyBoard from "./ToyBoard";
import OnlinePanel from "./OnlinePanel";
import SiteHeader from "./SiteHeader";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { usePlayer } from "@/hooks/usePlayer";
import { useAudio } from "@/providers/AudioProvider";
import {
  AI_DIFFICULTIES,
  COINS_PER_PLAYER,
  applyMove,
  cellLabel,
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
  HOVER_LIFT,
  OPACITY_FADE,
  SPRING_TACTILE,
  TAP_PRESS,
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

const PLAYER_NAME: Record<Player, string> = { 1: "X", 2: "O" };
const PLAYER_CLASS: Record<Player, string> = { 1: "blue", 2: "pink" };

function IconUndo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.5 5 4 9.5 8.5 14" />
      <path d="M4 9.5h9.6a5.4 5.4 0 0 1 0 10.8H10" />
    </svg>
  );
}

function IconRedo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15.5 5 20 9.5 15.5 14" />
      <path d="M20 9.5h-9.6a5.4 5.4 0 0 0 0 10.8H14" />
    </svg>
  );
}

function IconRotate({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3.5V9h-5.5" />
    </svg>
  );
}

function IconCheck({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12.6 4.2 4.2L19 7.2" />
    </svg>
  );
}

function IconSound({ on, className }: { on: boolean; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z" />
      {on ? (
        <>
          <path d="M15.4 9.2a4 4 0 0 1 0 5.6" />
          <path d="M18 6.8a7.4 7.4 0 0 1 0 10.4" />
        </>
      ) : (
        <path d="m15.6 9.4 5 5.2m0-5.2-5 5.2" />
      )}
    </svg>
  );
}

function IconPlus({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
      <path d="M12 6v12M6 12h12" />
    </svg>
  );
}

function IconRing({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" aria-hidden="true">
      <circle cx="12" cy="12" r="6" />
    </svg>
  );
}

function PlayerAvatar({ player }: { player: Player }) {
  return (
    <span className={`player-avatar player-avatar--${player === 1 ? "blue" : "pink"}`} aria-hidden="true">
      {player === 1 ? <IconPlus /> : <IconRing />}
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
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty);
  const [viewAngle, setViewAngle] = useState(0);
  const [, setHoveredCell] = useState<Cell | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [selectedPick, setSelectedPick] = useState<{ cell: Cell; moveCount: number; round: number } | null>(null);
  const [invalidSignal, setInvalidSignal] = useState(0);
  const [invalidCell, setInvalidCell] = useState<Cell | null>(null);
  const [restartSignal, setRestartSignal] = useState(0);
  const [localRound, setLocalRound] = useState(0);
  const [wins, setWins] = useState<Record<string, Player>>({});
  const [lastReward, setLastReward] = useState<MatchRewardSummary | null>(null);
  const [showTutorial, setShowTutorial] = useState(tutorial);
  const [guestPromptDue, setGuestPromptDue] = useState(false);
  const [rematchHover, setRematchHover] = useState(false);
  const roundStartRef = useRef(0);
  const submittedRef = useRef<Set<string>>(new Set());
  const guestPromptedRef = useRef(false);
  const actionAppliedRef = useRef(false);
  const reduced = useReducedMotion();
  const { playChime, muted, toggleMute, setCelebrating } = useAudio();
  const { player, refresh, updateLocalPlayer, openSignIn } = usePlayer();
  const soundOn = !muted;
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
    (cell: Cell | null) => setSelectedPick(cell === null ? null : { cell, moveCount: displayState.moveCount, round }),
    [displayState.moveCount, round]
  );

  const solCoins = useMemo(() => playerCoins(displayState.board, 1), [displayState.board]);
  const tideCoins = useMemo(() => playerCoins(displayState.board, 2), [displayState.board]);

  const solName = mode === "online" ? (online.snapshot?.seats[1]?.name ?? "X") : "X";
  const tideName = mode === "online" ? (online.snapshot?.seats[2]?.name ?? "O") : "O";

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

  // Score tally: count each finished round once, keyed by mode/room/round.
  const gameKey =
    mode === "online" && online.snapshot
      ? `${online.snapshot.code}-${online.snapshot.round}`
      : `${mode}-${localRound}`;
  const winChimeKeyRef = useRef("");

  const score = useMemo(() => {
    const values = Object.values(wins);
    return { x: values.filter((p) => p === 1).length, o: values.filter((p) => p === 2).length };
  }, [wins]);

  // Count finished rounds once and play a win chime for new wins.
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
      }
    } else if (!winner) {
      winChimeKeyRef.current = "";
    }
  }, [displayState.winner, displayState.winningLine, displayState.moveCount, gameKey, wins, playChime]);

  // Soft placement pop whenever a new move appears on the board.
  const prevMoveCountRef = useRef(displayState.moveCount);
  useEffect(() => {
    const previous = prevMoveCountRef.current;
    prevMoveCountRef.current = displayState.moveCount;
    if (displayState.moveCount > previous) playChime("place");
  }, [displayState.moveCount, playChime]);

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
    [mode, displayState, rejectCell, canPlayOnline, mySeat, myCoins.length, localSelected, online, setLocalSelected]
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
    setState(current);
    setSelectedPick(null);
    setRedoStack((stack) => [...stack, ...removed]);
  }, [mode, state, isAiThinking]);

  const handleRedo = useCallback(() => {
    if (mode === "online" || redoStack.length === 0 || isAiThinking) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack(redoStack.slice(0, -1));
    setState(next);
    setSelectedPick(null);
  }, [mode, redoStack, isAiThinking]);

  const rotateView = useCallback(() => setViewAngle((a) => (a + 1) % 4), []);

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

  const changeMode = useCallback(
    (nextMode: Mode) => {
      setMode(nextMode);
      setState(initialState());
      setRedoStack([]);
      setSelectedPick(null);
      setHoveredCell(null);
      setLocalRound((r) => r + 1);
      setRestartSignal((s) => s + 1);
      setLastReward(null);
      roundStartRef.current = Date.now();
      if (nextMode !== "online" && online.snapshot) void online.leave();
    },
    [online]
  );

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
        rotateView();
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
  }, [rulesOpen, handleRedo, handleReset, handleUndo, rotateView, setLocalSelected]);

  // Auto-start the action requested by a Main Menu tile or room link.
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

  // Honour /play?mode=... and ?difficulty=... when landing from the menu.
  useEffect(() => {
    if (initialMode && initialMode !== "online") {
      queueMicrotask(() => setMode((prev) => (prev === initialMode ? prev : initialMode)));
    }
  }, [initialMode]);

  // Track the start of each round for duration reporting.
  useEffect(() => {
    roundStartRef.current = Date.now();
  }, [gameKey]);

  // Victory / rematch boost: +10% music volume (capped at full volume) while a
  // finished board is on screen.
  const boardFinished = Boolean(displayState.winner || displayState.draw);
  useEffect(() => {
    setCelebrating(boardFinished);
    return () => setCelebrating(false);
  }, [boardFinished, setCelebrating]);

  // Record finished solo matches (Elo-safe, server-authoritative XP/coins/quests)
  // and refresh the player after an authoritative online result.
  useEffect(() => {
    if (!boardFinished) return;
    if (submittedRef.current.has(gameKey)) return;
    submittedRef.current.add(gameKey);

    if (mode === "online") {
      if (online.snapshot?.matched) {
        void refresh();
      }
    } else {
      const allStates = [...displayState.history, displayState];
      const hops = allStates.filter((entry) => entry.lastMove && entry.lastMove.from !== null).length;
      const payload = {
        mode: mode === "ai" ? "AI" : "LOCAL",
        aiDifficulty: difficulty,
        winner: displayState.winner === 1 ? "X" : displayState.winner === 2 ? "O" : "DRAW",
        movesCount: displayState.moveCount,
        hopsCount: hops,
        durationSec: Math.max(1, Math.round((Date.now() - (roundStartRef.current || Date.now())) / 1000)),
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

    // After a guest's first finished game, invite them to save their progress.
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
      if (typeof window !== "undefined" && window.localStorage.getItem("triad-guest-prompted")) return;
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

  // Bottom toast copy
  const status = (() => {
    const color = displayState.winner
      ? PLAYER_CLASS[displayState.winner]
      : displayState.draw
        ? "gold"
        : PLAYER_CLASS[displayState.turn];
    const finished = Boolean(displayState.winner || displayState.draw);
    const meta = `Move ${finished ? displayState.moveCount : displayState.moveCount + 1} • Round ${roundNumber}`;
    const onlineName = (p: Player) => (p === 1 ? solName : tideName);

    if (mode === "online") {
      if (!online.snapshot) {
        return {
          color,
          title: "Online Play",
          detail: "Hit Quick match or create a private room in the panel.",
          meta,
          showAction: false,
        };
      }
      if (!online.snapshot.matched) {
        return {
          color,
          title: "Waiting for an Opponent",
          detail: `Share room ${online.snapshot.code} or copy the invite link.`,
          meta,
          showAction: false,
        };
      }
      if (displayState.winner) {
        return {
          color,
          title: `${onlineName(displayState.winner)} Wins!`,
          detail: "Three in a row! Vote for a rematch in the panel.",
          meta,
          showAction: false,
        };
      }
      if (displayState.draw) {
        return {
          color,
          title: "It's a Draw!",
          detail: `${displayState.drawReason ?? "No line was formed."} Vote for a rematch in the panel.`,
          meta,
          showAction: false,
        };
      }
      const myTurn = displayState.turn === mySeat;
      const turnName = onlineName(displayState.turn);
      let detail = "Opponent is choosing a move…";
      if (myTurn) {
        if (effectivePhase === "place") detail = "Drop a piece on any open tile.";
        else if (effectivePhase === "select") detail = "All three pieces down! Lift one to hop it.";
        else detail = `Lifted from ${cellLabel(effectiveSelected!)} — tap an open tile.`;
      }
      return {
        color,
        title: myTurn ? `${turnName}'s Turn (You)` : `${turnName}'s Turn`,
        detail,
        meta,
        showAction: myTurn && effectivePhase === "target" && effectiveSelected !== null && canPlayOnline,
      };
    }

    if (displayState.winner) {
      return {
        color,
        title: `Player ${PLAYER_NAME[displayState.winner]} Wins!`,
        detail: "Three in a row! Tap Play again for a rematch.",
        meta,
        showAction: false,
      };
    }
    if (displayState.draw) {
      return {
        color,
        title: "It's a Draw!",
        detail: displayState.drawReason ?? "No line was formed.",
        meta,
        showAction: false,
      };
    }
    let title = `Player ${PLAYER_NAME[displayState.turn]}'s Turn`;
    let detail = "Drop a piece on any open tile.";
    if (mode === "ai" && isAiThinking) {
      title = "Computer's Turn";
      detail = "Thinking of a move…";
    } else if (effectivePhase === "select") {
      detail = "All three pieces down! Lift one to hop it.";
    } else if (effectivePhase === "target") {
      detail = `Lifted from ${cellLabel(effectiveSelected!)} — tap an open tile.`;
    }
    return {
      color,
      title,
      detail,
      meta,
      showAction: effectivePhase === "target" && effectiveSelected !== null,
    };
  })();

  const press = reduced ? undefined : TAP_PRESS;
  const lift = reduced ? undefined : HOVER_LIFT;
  const spring = reduced ? { duration: 0 } : SPRING_TACTILE;
  const reveal = panelReveal(reduced);

  const renderPlayerPill = (seatPlayer: Player) => {
    const isX = seatPlayer === 1;
    const active = isX ? activeX : activeO;
    const coins = isX ? solCoins : tideCoins;
    const displayName = isX
      ? mode === "online"
        ? `${solName} · X${mySeat === 1 ? " (you)" : ""}`
        : "Player X"
      : mode === "online"
        ? `${tideName} · O${mySeat === 2 ? " (you)" : ""}`
        : "Player O";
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
          <strong className="player-pill__name">{displayName}</strong>
          <span
            className="player-pill__pieces"
            aria-label={`${isX ? "X" : "O"} has ${coins.length} pieces on the board`}
          >
            {[0, 1, 2].map((i) => (
              <i
                key={i}
                className={`piece-dot${i < coins.length ? " is-filled" : ""}${
                  effectivePhase === "target" && effectiveSelected === coins[i] ? " is-selected" : ""
                }`}
              />
            ))}
          </span>
        </span>
        <span className="player-pill__score tnum" aria-label={`Score ${scoreValue}`}>
          {scoreValue}
        </span>
      </div>
    );
  };

  return (
    <main className="app-shell">
      <SiteHeader />

      <section className="playfield" aria-label="Game board">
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
            onCellClick={handleCellClick}
            onHoverCell={setHoveredCell}
            onViewAngleChange={setViewAngle}
            rematchHover={rematchHover}
            onFigurinePoke={(player) => playChime(displayState.winner === player ? "cheer" : "poke")}
          />

          <div className="stage-shortcuts" role="group" aria-label="Undo and redo shortcuts">
            <motion.button
              type="button"
              className="floating-shortcut"
              onClick={handleUndo}
              disabled={!canUndo}
              aria-label="Undo move"
              title="Undo (U)"
              whileHover={reduced || !canUndo ? undefined : { y: -2 }}
              whileTap={reduced || !canUndo ? undefined : { y: 1, scale: 0.95 }}
              transition={spring}
            >
              <IconUndo />
            </motion.button>
            <motion.button
              type="button"
              className="floating-shortcut"
              onClick={handleRedo}
              disabled={!canRedo}
              aria-label="Redo move"
              title="Redo (Y)"
              whileHover={reduced || !canRedo ? undefined : { y: -2 }}
              whileTap={reduced || !canRedo ? undefined : { y: 1, scale: 0.95 }}
              transition={spring}
            >
              <IconRedo />
            </motion.button>
          </div>

          {showTutorial && (
            <motion.div
              className="tutorial-card"
              role="note"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
              transition={reduced ? OPACITY_FADE : { duration: 0.4, ease: EASE_OUT_EXPO }}
            >
              <div>
                <strong>Quick tutorial</strong>
                <span>
                  Drop all 3 of your pieces, then lift one and hop it to an empty tile. First to line up 3 wins!
                </span>
              </div>
              <button type="button" onClick={() => setShowTutorial(false)} aria-label="Dismiss tutorial">
                ×
              </button>
            </motion.div>
          )}

          {displayState.winner && (
            <div className={`win-banner win-banner--${PLAYER_CLASS[displayState.winner]}`} role="status">
              <span>
                {displayState.winner === 1 ? solName : tideName} wins!
                {lastReward && (lastReward.xp > 0 || lastReward.coins > 0 || lastReward.eloDelta !== 0) && (
                  <em className="win-banner__reward">
                    +{lastReward.xp} XP · +{lastReward.coins} coins
                    {lastReward.eloDelta !== 0 ? ` · ${lastReward.eloDelta > 0 ? "+" : ""}${lastReward.eloDelta} Elo` : ""}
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

          <div className="rotate-hint">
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
            <span className="rotate-hint__label">Drag to orbit</span>
            <button type="button" className="rotate-pill" onClick={rotateView}>
              <IconRotate className="rotate-pill__icon" />
              Rotate view
            </button>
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
                  aria-label={`${cellLabel(cell)}, ${occupant ? (occupant === 1 ? solName : tideName) + " piece" : "empty"}`}
                  disabled={Boolean(displayState.winner || displayState.draw) || (mode === "online" && !canPlayOnline)}
                >
                  Place or move on {cellLabel(cell)}
                </button>
              );
            })
          )}
        </div>

        <aside className="rail rail--left" aria-label="Players and game mode">
          <div className="hud-card mode-panel">
            <div className="mode-switch" role="group" aria-label="Game mode">
              <button
                type="button"
                className={mode === "local" ? "is-active" : ""}
                onClick={() => changeMode("local")}
                aria-pressed={mode === "local"}
                aria-label="Two players"
              >
                2 Players
              </button>
              <button
                type="button"
                className={mode === "ai" ? "is-active" : ""}
                onClick={() => changeMode("ai")}
                aria-pressed={mode === "ai"}
                aria-label="vs Computer"
              >
                vs Computer
              </button>
              <button
                type="button"
                className={mode === "online" ? "is-active" : ""}
                onClick={() => changeMode("online")}
                aria-pressed={mode === "online"}
                aria-label="Play online"
              >
                Online
              </button>
            </div>
            {mode === "ai" && (
              <motion.div
                className="difficulty-switch"
                role="group"
                aria-label="Computer strength"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                transition={reduced ? OPACITY_FADE : { duration: 0.25, ease: EASE_OUT_EXPO }}
              >
                {AI_DIFFICULTIES.map((level) => (
                  <button
                    key={level.id}
                    type="button"
                    className={difficulty === level.id ? "is-active" : ""}
                    onClick={() => setDifficulty(level.id)}
                    aria-pressed={difficulty === level.id}
                    title={level.blurb}
                  >
                    {level.label}
                  </button>
                ))}
              </motion.div>
            )}
          </div>

          <div className="players-stack" role="group" aria-label="Scorekeepers">
            {renderPlayerPill(1)}

            <div
              className={`turn-pill turn-pill--${
                displayState.winner
                  ? PLAYER_CLASS[displayState.winner]
                  : displayState.draw
                    ? "gold"
                    : PLAYER_CLASS[displayState.turn]
              }`}
              aria-live="polite"
            >
              <span className="turn-pill__dot" aria-hidden="true" />
              <span className="turn-pill__label">
                {displayState.winner
                  ? "Winner"
                  : displayState.draw
                    ? "Finished"
                    : onlineWaiting
                      ? "Lobby"
                      : isAiThinking
                        ? "Thinking"
                        : "Turn"}
              </span>
              <strong className="turn-pill__value">
                {displayState.winner
                  ? mode === "online"
                    ? `${PLAYER_NAME[displayState.winner]} · ${displayState.winner === 1 ? solName : tideName}`
                    : `Player ${PLAYER_NAME[displayState.winner]}`
                  : displayState.draw
                    ? "Draw"
                    : onlineWaiting
                      ? "Waiting…"
                      : mode === "online"
                        ? displayState.turn === mySeat
                          ? "Your turn"
                          : `${PLAYER_NAME[displayState.turn]} · opponent`
                        : isAiThinking
                          ? "Computer thinking"
                          : `Player ${PLAYER_NAME[displayState.turn]}`}
              </strong>
            </div>

            {renderPlayerPill(2)}
          </div>
        </aside>

        <aside className="rail rail--right" aria-label="Game controls">
          <div className="hud-actions" role="group" aria-label="Board actions">
            <motion.button
              type="button"
              className="hud-btn hud-rotate"
              onClick={rotateView}
              aria-label="Rotate view"
              title="Rotate (R)"
              whileHover={lift}
              whileTap={press}
              transition={spring}
            >
              <IconRotate className="hud-btn__icon" />
              <span>Rotate</span>
            </motion.button>
            <motion.button
              type="button"
              className={`hud-btn hud-sound${soundOn ? "" : " is-off"}`}
              onClick={toggleMute}
              aria-label="Toggle sound M"
              aria-pressed={soundOn}
              title="Sound on / off (M)"
              whileHover={lift}
              whileTap={press}
              transition={spring}
            >
              <IconSound on={soundOn} className="hud-btn__icon" />
              <span className="hud-btn__key">M</span>
            </motion.button>
            <motion.button
              type="button"
              className="hud-btn hud-btn--primary squishy-restart"
              onClick={handleReset}
              aria-label="Restart game"
              title="Restart (N)"
              whileHover={lift}
              whileTap={press}
              transition={spring}
            >
              <IconRotate className="squishy-restart__icon" />
              <span>Restart</span>
            </motion.button>
          </div>

          <AnimatePresence>
            {mode === "online" && (
              <motion.div
                key="online-panel"
                className="online-panel-wrap"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
                transition={reduced ? OPACITY_FADE : { duration: 0.28, ease: EASE_OUT_EXPO }}
              >
                <OnlinePanel online={online} />
              </motion.div>
            )}
          </AnimatePresence>
        </aside>

        <footer className={`toast-bar status-bar toast-bar--${status.color}`} role="status" aria-live="polite">
          <span className="toast-bar__check" aria-hidden="true">
            <IconCheck />
          </span>
          <strong className="toast-bar__title">{status.title}</strong>
          <span className="toast-bar__sep" aria-hidden="true">
            •
          </span>
          <span className="toast-bar__detail">{status.detail}</span>
          {status.showAction && (
            <button type="button" className="toast-bar__action" onClick={() => setLocalSelected(null)}>
              Pick another piece
            </button>
          )}
          <span className="toast-bar__meta">({status.meta})</span>
        </footer>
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
                  <h2 id="rules-title">The Three-Piece Twist</h2>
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
                  <strong>Three pieces each.</strong> X (cobalt) and O (coral pink) each get exactly
                  three pieces. Take turns placing one on any empty tile.
                </li>
                <li>
                  <strong>Then hop, don&apos;t add.</strong> Once all three of your pieces are on the
                  board, lift one of your own and set it on any empty tile. You never get a fourth.
                </li>
                <li>
                  <strong>Three in a row wins.</strong> Any straight line — across, down or diagonal —
                  wins as soon as your piece lands.
                </li>
                <li>
                  <strong>Threefold repeat = draw.</strong> Same board, same player to move, three
                  times? The round ends level.
                </li>
                <li>
                  <strong>Play online.</strong> Use Quick match to pair with another player, or make
                  a private room and share the five-letter code or invite link.
                </li>
              </ol>
              <p className="modal__hint">
                Click the 3D garden board, drag to spin it, scroll to zoom. Press <kbd>R</kbd> to
                rotate, <kbd>U</kbd> undo, <kbd>Y</kbd> redo, <kbd>N</kbd> restart, <kbd>M</kbd> mute
                sounds, and <kbd>?</kbd> for rules.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
