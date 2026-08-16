"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ToyBoard from "./ToyBoard";
import OnlinePanel from "./OnlinePanel";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import {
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

type Mode = "local" | "ai" | "online";

const PLAYER_NAME: Record<Player, string> = { 1: "X", 2: "O" };
const PLAYER_CLASS: Record<Player, string> = { 1: "blue", 2: "pink" };

function CoinPip({ player, active, selected }: { player: Player; active: boolean; selected?: boolean }) {
  return (
    <span
      className={`coin-pip coin-pip--${PLAYER_CLASS[player]}${active ? " is-filled" : ""}${selected ? " is-selected" : ""}`}
      aria-hidden="true"
    >
      <span className="coin-pip__emblem">{player === 1 ? "×" : "○"}</span>
    </span>
  );
}

export default function GameShell() {
  const [state, setState] = useState<GameState>(initialState);
  const [mode, setMode] = useState<Mode>("local");
  const [difficulty, setDifficulty] = useState<Difficulty>("sharp");
  const [viewAngle, setViewAngle] = useState(0);
  const [hoveredCell, setHoveredCell] = useState<Cell | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [selectedPick, setSelectedPick] = useState<{ cell: Cell; moveCount: number; round: number } | null>(null);
  const [invalidSignal, setInvalidSignal] = useState(0);
  const [invalidCell, setInvalidCell] = useState<Cell | null>(null);
  const [restartSignal, setRestartSignal] = useState(0);
  const [localRound, setLocalRound] = useState(0);
  const [wins, setWins] = useState<Record<string, Player>>({});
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
  const effectivePhase: Phase =
    mode === "online" && mySeat !== null
      ? myCoins.length < COINS_PER_PLAYER
        ? "place"
        : localSelected !== null
          ? "target"
          : "select"
      : displayState.phase;
  const effectiveSelected = mode === "online" ? localSelected : displayState.selected;

  const canPlayOnline =
    mode === "online" &&
    Boolean(online.snapshot?.matched) &&
    mySeat !== null &&
    displayState.turn === mySeat &&
    !displayState.winner &&
    !displayState.draw &&
    !online.busy;

  // Score tally: count each finished round once, keyed by mode/room/round.
  const gameKey =
    mode === "online" && online.snapshot
      ? `${online.snapshot.code}-${online.snapshot.round}`
      : `${mode}-${localRound}`;
  useEffect(() => {
    const winner = displayState.winner;
    if (!winner || wins[gameKey]) return;
    queueMicrotask(() => {
      setWins((prev) => (prev[gameKey] ? prev : { ...prev, [gameKey]: winner }));
    });
  }, [displayState.winner, gameKey, wins]);

  const score = useMemo(() => {
    const values = Object.values(wins);
    return { x: values.filter((p) => p === 1).length, o: values.filter((p) => p === 2).length };
  }, [wins]);

  useEffect(() => {
    if (mode === "online" && online.snapshot?.round) {
      queueMicrotask(() => setRestartSignal((s) => s + 1));
    }
  }, [mode, online.snapshot?.round]);

  const rejectCell = useCallback((cell: Cell) => {
    setInvalidCell(cell);
    setInvalidSignal((s) => s + 1);
  }, []);

  const handleCellClick = useCallback(
    (cell: Cell) => {
      if (mode !== "online") {
        const next = handleCellClickLogic(displayState, cell);
        if (next === displayState) {
          rejectCell(cell);
          return;
        }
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
    if (mode === "online") return;
    setState((prev) => {
      if (prev.history.length === 0) return prev;
      if (mode === "ai" && prev.turn === 1 && prev.history.length >= 2) {
        return undoState(undoState(prev));
      }
      return undoState(prev);
    });
  }, [mode]);

  const handleReset = useCallback(() => {
    setState(initialState());
    setSelectedPick(null);
    setHoveredCell(null);
    setLocalRound((r) => r + 1);
    setRestartSignal((s) => s + 1);
    if (mode === "online" && online.snapshot) void online.leave();
  }, [mode, online]);

  const changeMode = useCallback((nextMode: Mode) => {
    setMode(nextMode);
    setState(initialState());
    setSelectedPick(null);
    setHoveredCell(null);
    setLocalRound((r) => r + 1);
    setRestartSignal((s) => s + 1);
    if (nextMode !== "online" && online.snapshot) void online.leave();
  }, [online]);

  useEffect(() => {
    if (mode !== "ai" || state.turn !== 2 || state.winner || state.draw) return;
    const recent = new Set<string>();
    for (const entry of state.history.slice(-8)) recent.add(positionKey(entry.board, entry.turn));
    recent.add(positionKey(state.board, 2));

    const timer = window.setTimeout(() => {
      const move = chooseAIMove(state.board, 2, difficulty, recent);
      if (move) setState((prev) => applyMove(prev, move));
    }, 420);
    return () => window.clearTimeout(timer);
  }, [mode, state, difficulty]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      const key = e.key.toLowerCase();
      if (key === "escape") {
        if (rulesOpen) setRulesOpen(false);
        else setLocalSelected(null);
      } else if (key === "r") {
        setViewAngle((a) => (a + 1) % 4);
      } else if (key === "u") {
        handleUndo();
      } else if (key === "n") {
        handleReset();
      } else if (key === "?") {
        setRulesOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleReset, rulesOpen, setLocalSelected]);

  const statusText = useMemo(() => {
    if (mode === "online") {
      if (!online.snapshot) return "Find a match or create a private room to play online.";
      if (!online.snapshot.matched) {
        return `Room ${online.snapshot.code} is open — share the invite link and wait for your opponent.`;
      }
      if (displayState.winner || displayState.draw) {
        const result = displayState.winner
          ? `${displayState.winner === 1 ? solName : tideName} wins — three in a row!`
          : `Draw. ${displayState.drawReason ?? "No line was formed."}`;
        return `${result} Vote for a rematch in the panel.`;
      }
      if (displayState.turn === mySeat) {
        const name = mySeat === 1 ? solName : tideName;
        if (effectivePhase === "place") return `${name} (you) — drop a piece on any open tile.`;
        if (effectivePhase === "select") return `${name} (you) — lift one of your three pieces to hop it.`;
        return `${name} (you) — lifted from ${cellLabel(effectiveSelected!)}. Tap an empty tile.`;
      }
      return `${displayState.turn === 1 ? solName : tideName}'s turn — watch the board.`;
    }

    if (displayState.winner) {
      return `${PLAYER_NAME[displayState.winner]} wins — three in a straight line!`;
    }
    if (displayState.draw) {
      return `Draw. ${displayState.drawReason ?? "No line was formed."}`;
    }
    const name = PLAYER_NAME[displayState.turn];
    if (effectivePhase === "place") return `${name} — drop a piece on any open tile.`;
    if (effectivePhase === "select") {
      return `${name} — all three pieces are down! Lift one to hop it.`;
    }
    return `${name} — lifted from ${cellLabel(effectiveSelected!)}. Tap an empty tile to land it.`;
  }, [mode, online.snapshot, displayState, mySeat, effectivePhase, effectiveSelected, solName, tideName]);

  const isAiThinking = mode === "ai" && state.turn === 2 && !state.winner && !state.draw;
  const activePlayer = displayState.winner ?? displayState.turn;
  const onlineWaiting = mode === "online" && (!online.snapshot || !online.snapshot.matched);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand__glyph" aria-hidden="true">
            <svg viewBox="0 0 40 40" fill="none">
              <rect x="3" y="3" width="34" height="34" rx="11" fill="#FFD166" stroke="#243352" strokeWidth="3" />
              <path d="M12 12L28 28M28 12L12 28" stroke="#2E7BFF" strokeWidth="4.5" strokeLinecap="round" />
              <circle cx="20" cy="20" r="11" stroke="#FF6FA5" strokeWidth="3.5" />
            </svg>
          </span>
          <div>
            <h1 className="brand__name">Triad</h1>
            <p className="brand__tagline">Three pieces each · hop one to move again</p>
          </div>
        </div>

        <div className="topbar__actions">
          <div className="segmented" role="group" aria-label="Game mode">
            <button
              type="button"
              className={mode === "local" ? "is-active" : ""}
              onClick={() => changeMode("local")}
              aria-pressed={mode === "local"}
            >
              Two players
            </button>
            <button
              type="button"
              className={mode === "ai" ? "is-active" : ""}
              onClick={() => changeMode("ai")}
              aria-pressed={mode === "ai"}
            >
              vs Computer
            </button>
            <button
              type="button"
              className={mode === "online" ? "is-active" : ""}
              onClick={() => changeMode("online")}
              aria-pressed={mode === "online"}
            >
              Play online
            </button>
          </div>
          {mode === "ai" && (
            <div className="segmented segmented--subtle" role="group" aria-label="Computer strength">
              <button
                type="button"
                className={difficulty === "casual" ? "is-active" : ""}
                onClick={() => setDifficulty("casual")}
                aria-pressed={difficulty === "casual"}
              >
                Casual
              </button>
              <button
                type="button"
                className={difficulty === "sharp" ? "is-active" : ""}
                onClick={() => setDifficulty("sharp")}
                aria-pressed={difficulty === "sharp"}
              >
                Sharp
              </button>
            </div>
          )}
          <button type="button" className="chip-button" onClick={() => setRulesOpen(true)}>
            How to play
          </button>
        </div>
      </header>

      <section className="playfield" aria-label="Game board">
        <aside className="rail rail--left">
          <div className="player-card player-card--blue" data-active={displayState.turn === 1 && !displayState.winner && !displayState.draw && !onlineWaiting}>
            <div className="player-card__head">
              <CoinPip player={1} active />
              <div>
                <span className="player-card__name">
                  {mode === "online" ? `${solName} · X${mySeat === 1 ? " (you)" : ""}` : "Player X"}
                </span>
                <span className="player-card__role">Glossy electric blue</span>
              </div>
              <span className="player-card__count">{solCoins.length}/{COINS_PER_PLAYER}</span>
            </div>
            <div className="player-card__tray" aria-label={`X has ${solCoins.length} pieces on the board`}>
              {[0, 1, 2].map((i) => (
                <CoinPip
                  key={i}
                  player={1}
                  active={i < solCoins.length}
                  selected={effectivePhase === "target" && effectiveSelected === solCoins[i]}
                />
              ))}
            </div>
            <div className="player-card__score">Score <strong>{score.x}</strong></div>
          </div>

          <div className={`turn-pill turn-pill--${PLAYER_CLASS[activePlayer]}`} aria-live="polite">
            <span className="turn-pill__spark" aria-hidden="true" />
            <span className="turn-pill__label">
              {displayState.winner ? "Winner" : displayState.draw ? "Finished" : onlineWaiting ? "Lobby" : isAiThinking ? "Thinking" : "Now playing"}
            </span>
            <strong className="turn-pill__value">
              {displayState.winner
                ? `${PLAYER_NAME[displayState.winner]} · ${displayState.winner === 1 ? solName : tideName}`
                : displayState.draw
                  ? "Draw"
                  : onlineWaiting
                    ? "Waiting…"
                    : mode === "online"
                      ? displayState.turn === mySeat ? "Your turn" : `${PLAYER_NAME[displayState.turn]} · opponent`
                      : isAiThinking ? "O · thinking" : `${PLAYER_NAME[displayState.turn]} · ${displayState.turn === 1 ? solName : tideName}`}
            </strong>
          </div>

          <div className="player-card player-card--pink" data-active={displayState.turn === 2 && !displayState.winner && !displayState.draw && !onlineWaiting}>
            <div className="player-card__head">
              <CoinPip player={2} active />
              <div>
                <span className="player-card__name">
                  {mode === "online" ? `${tideName} · O${mySeat === 2 ? " (you)" : ""}` : "Player O"}
                </span>
                <span className="player-card__role">Inflated rubber pink</span>
              </div>
              <span className="player-card__count">{tideCoins.length}/{COINS_PER_PLAYER}</span>
            </div>
            <div className="player-card__tray" aria-label={`O has ${tideCoins.length} pieces on the board`}>
              {[0, 1, 2].map((i) => (
                <CoinPip
                  key={i}
                  player={2}
                  active={i < tideCoins.length}
                  selected={effectivePhase === "target" && effectiveSelected === tideCoins[i]}
                />
              ))}
            </div>
            <div className="player-card__score">Score <strong>{score.o}</strong></div>
          </div>

          <div className="rule-card">
            <span className="rule-card__title">The three-piece twist</span>
            <p>
              Only three pieces per player. After your third piece lands, lift one of your own and
              hop it to an empty square. Line up three to win!
            </p>
          </div>
        </aside>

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
          />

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

          {displayState.winner && (
            <div className={`win-banner win-banner--${PLAYER_CLASS[displayState.winner]}`}>
              <span>{displayState.winner === 1 ? solName : tideName} wins!</span>
              {mode === "online" ? (
                <button type="button" onClick={() => void online.voteRematch()}>
                  {online.seat !== null && online.snapshot?.rematchVotes.includes(online.seat)
                    ? "Rematch voted"
                    : "Rematch"}
                </button>
              ) : (
                <button type="button" onClick={handleReset}>Play again</button>
              )}
            </div>
          )}
          {displayState.draw && (
            <div className="win-banner win-banner--draw">
              <span>It&apos;s a draw!</span>
              {mode === "online" ? (
                <button type="button" onClick={() => void online.voteRematch()}>
                  {online.seat !== null && online.snapshot?.rematchVotes.includes(online.seat)
                    ? "Rematch voted"
                    : "Rematch"}
                </button>
              ) : (
                <button type="button" onClick={handleReset}>Play again</button>
              )}
            </div>
          )}

          <div className="stage__readout" aria-hidden="true">
            <span>{hoveredCell === null ? "Drag to spin · scroll to zoom" : cellLabel(hoveredCell)}</span>
          </div>
        </div>

        <aside className="rail rail--right">
          <button type="button" className="squishy-restart" onClick={handleReset}>
            <span className="squishy-restart__icon" aria-hidden="true">↻</span>
            Restart
          </button>

          {mode === "online" ? (
            <OnlinePanel online={online} />
          ) : (
            <div className="panel">
              <div className="panel__head">
                <span>Board controls</span>
              </div>
              <div className="control-row">
                <button type="button" className="control-button" onClick={() => setViewAngle((a) => (a + 3) % 4)}>
                  <span className="control-button__icon" aria-hidden="true">↺</span>
                  Spin left
                </button>
                <button type="button" className="control-button" onClick={() => setViewAngle((a) => (a + 1) % 4)}>
                  <span className="control-button__icon" aria-hidden="true">↻</span>
                  Spin right
                </button>
              </div>
              <button
                type="button"
                className="control-button control-button--accent"
                onClick={handleUndo}
                disabled={state.history.length === 0}
              >
                Undo move <kbd>U</kbd>
              </button>
              <p className="panel__tip">Tap your own piece to lift it, then tap an empty square to hop it over.</p>
            </div>
          )}
        </aside>
      </section>

      <footer className="status-bar" role="status" aria-live="polite">
        <span className={`status-bar__dot status-bar__dot--${PLAYER_CLASS[activePlayer]}`} />
        <span>{statusText}</span>
        {effectivePhase === "target" && effectiveSelected !== null && (mode !== "online" || canPlayOnline) && (
          <button type="button" className="status-bar__action" onClick={() => setLocalSelected(null)}>
            Pick another piece
          </button>
        )}
        <span className="status-bar__turn">
          {mode === "online" && online.snapshot ? `Room ${online.snapshot.code} · Round ${online.snapshot.round}` : `Move ${displayState.moveCount + 1}`}
        </span>
      </footer>

      {rulesOpen && (
        <div className="modal-backdrop" onClick={() => setRulesOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rules-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal__head">
              <h2 id="rules-title">How Triad works</h2>
              <button type="button" className="chip-button" onClick={() => setRulesOpen(false)} aria-label="Close rules">
                Close
              </button>
            </div>
            <ol className="rules-list">
              <li>
                <strong>Three pieces each.</strong> X (glossy electric blue) and O (inflated pink)
                each get exactly three pieces. Take turns dropping one onto any empty square.
              </li>
              <li>
                <strong>Then hop, don&apos;t add.</strong> Once all three of your pieces are on the
                board, lift one of your own and set it down on an empty square. You never get a fourth.
              </li>
              <li>
                <strong>Three in a row wins.</strong> Any straight line of three of your pieces —
                horizontal, vertical, or diagonal — wins. Lines are checked after you land your piece.
              </li>
              <li>
                <strong>Threefold repeat = draw.</strong> If the exact same board and player to
                move happens three times, the game ends in a draw.
              </li>
              <li>
                <strong>Play online.</strong> Use Quick match to pair with another player, or create
                a private room and share the 5-letter code or invite link.
              </li>
            </ol>
            <p className="modal__hint">
              Click the 3D board, drag to spin it, scroll to zoom, or press <kbd>R</kbd> to turn,{" "}
              <kbd>U</kbd> to undo (offline), <kbd>N</kbd> to restart, and <kbd>?</kbd> for help.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
