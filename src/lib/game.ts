export type Player = 1 | 2;
export type Cell = number; // 0..8, index = column + 3 * row
export type Board = (Player | 0)[]; // length 9, 0 = empty
export type Phase = "place" | "select" | "target";
export type Difficulty = "seedling" | "gardener" | "master";

/**
 * Three garden ranks of computer opponent:
 *  - Seedling: shallow search, forgiving (depth 2)
 *  - Gardener: balanced club player (depth 4)
 *  - Master: deep alpha-beta search (depth 6, transposition table)
 */
export const AI_DIFFICULTIES: Array<{ id: Difficulty; label: string; blurb: string }> = [
  { id: "seedling", label: "Seedling", blurb: "Playful & forgiving — misses traps and sneaky blocks." },
  { id: "gardener", label: "Gardener", blurb: "Solid tactics that block threats cleanly." },
  { id: "master", label: "Master", blurb: "Deep search that sets forks and punishes every slip." },
];

export interface Move {
  from: Cell | null; // null = place a new coin, otherwise relocate this owned coin
  to: Cell;
}

export interface HistoryEntry {
  board: Board;
  turn: Player;
  phase: Phase;
  selected: Cell | null;
  winner: Player | null;
  winningLine: Cell[] | null;
  draw: boolean;
  drawReason: string | null;
  moveCount: number;
  lastMove: Move | null;
  lastMovePlayer: Player | null;
}

export interface GameState extends HistoryEntry {
  history: HistoryEntry[];
  repetitions: Record<string, number>;
}

export const COINS_PER_PLAYER = 3;
export const EMPTY_BOARD: Board = Array(9).fill(0);

export const cellCoords = (i: Cell): [number, number] => [i % 3, Math.floor(i / 3)];
export const cellIndex = (col: number, row: number): Cell => col + 3 * row;
export const cellLabel = (i: Cell): string => {
  const [col, row] = cellCoords(i);
  return `C${col + 1} · R${row + 1}`;
};

export const WIN_LINES: Cell[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export const opponent = (p: Player): Player => (p === 1 ? 2 : 1);

export function playerCoins(board: Board, player: Player): Cell[] {
  const coins: Cell[] = [];
  for (let i = 0; i < 9; i++) if (board[i] === player) coins.push(i);
  return coins;
}

export function findWin(board: Board, player: Player): Cell[] | null {
  for (const line of WIN_LINES) {
    if (
      board[line[0]] === player &&
      board[line[1]] === player &&
      board[line[2]] === player
    ) {
      return line;
    }
  }
  return null;
}

export function positionKey(board: Board, turn: Player): string {
  return `${turn}${board.join("")}`;
}

export function initialState(): GameState {
  return {
    board: [...EMPTY_BOARD],
    turn: 1,
    phase: "place",
    selected: null,
    winner: null,
    winningLine: null,
    draw: false,
    drawReason: null,
    moveCount: 0,
    lastMove: null,
    lastMovePlayer: null,
    history: [],
    repetitions: { [positionKey(EMPTY_BOARD, 1)]: 1 },
  };
}

export function snapshot(state: GameState): HistoryEntry {
  return {
    board: [...state.board],
    turn: state.turn,
    phase: state.phase,
    selected: state.selected,
    winner: state.winner,
    winningLine: state.winningLine ? [...state.winningLine] : null,
    draw: state.draw,
    drawReason: state.drawReason,
    moveCount: state.moveCount,
    lastMove: state.lastMove ? { ...state.lastMove } : null,
    lastMovePlayer: state.lastMovePlayer,
  };
}

export function undo(state: GameState): GameState {
  if (state.history.length === 0) return state;
  const previous = state.history[state.history.length - 1];
  const repetitions: Record<string, number> = {
    [positionKey(EMPTY_BOARD, 1)]: 1,
  };
  for (const entry of state.history.slice(0, -1)) {
    const key = positionKey(entry.board, entry.turn);
    repetitions[key] = (repetitions[key] ?? 0) + 1;
  }
  return {
    ...previous,
    board: [...previous.board],
    winningLine: previous.winningLine ? [...previous.winningLine] : null,
    lastMove: previous.lastMove ? { ...previous.lastMove } : null,
    history: state.history.slice(0, -1),
    repetitions,
  };
}

export function legalMoves(board: Board, player: Player): Move[] {
  const empty: Cell[] = [];
  for (let i = 0; i < 9; i++) if (board[i] === 0) empty.push(i);
  if (empty.length === 0) return [];
  const coins = playerCoins(board, player);
  if (coins.length < COINS_PER_PLAYER) {
    return empty.map((to) => ({ from: null, to }));
  }
  const moves: Move[] = [];
  for (const from of coins) {
    for (const to of empty) {
      moves.push({ from, to });
    }
  }
  return moves;
}

export function applyMove(state: GameState, move: Move): GameState {
  if (state.winner || state.draw) return state;
  const { turn, board } = state;
  const legal = legalMoves(board, turn).some(
    (m) => m.from === move.from && m.to === move.to
  );
  if (!legal) return state;

  const nextBoard: Board = [...board];
  if (move.from !== null) nextBoard[move.from] = 0;
  nextBoard[move.to] = turn;

  const winningLine = findWin(nextBoard, turn);
  const nextTurn = opponent(turn);
  const key = positionKey(nextBoard, nextTurn);
  const repetitions = { ...state.repetitions };
  repetitions[key] = (repetitions[key] ?? 0) + 1;

  const draw = !winningLine && (repetitions[key] >= 3 || state.moveCount + 1 >= 120);
  const drawReason = draw
    ? repetitions[key] >= 3
      ? "The same position repeated three times."
      : "Move limit reached — no line was formed."
    : null;

  return {
    board: nextBoard,
    turn: nextTurn,
    phase: "place",
    selected: null,
    winner: winningLine ? turn : null,
    winningLine,
    draw,
    drawReason,
    moveCount: state.moveCount + 1,
    lastMove: { ...move },
    lastMovePlayer: turn,
    history: [...state.history, snapshot(state)],
    repetitions,
  };
}

export function handleCellClick(state: GameState, cell: Cell): GameState {
  if (state.winner || state.draw) return state;
  const { board, turn } = state;
  const coins = playerCoins(board, turn);

  if (coins.length < COINS_PER_PLAYER) {
    if (board[cell] !== 0) return state;
    return applyMove(state, { from: null, to: cell });
  }

  // All three coins are down: lift one, then set it in an empty cell.
  if (board[cell] === turn) {
    if (state.phase === "target" && state.selected === cell) {
      return { ...state, phase: "select", selected: null };
    }
    return { ...state, phase: "target", selected: cell };
  }

  if (state.phase === "target" && state.selected !== null && board[cell] === 0) {
    return applyMove(state, { from: state.selected, to: cell });
  }

  return { ...state, phase: "select", selected: null };
}

// --- AI -------------------------------------------------------------------

const CENTER = cellIndex(1, 1);
const EDGE_MIDDLES = [cellIndex(1, 0), cellIndex(0, 1), cellIndex(2, 1), cellIndex(1, 2)];

function evaluate(board: Board, player: Player): number {
  const foe = opponent(player);
  let score = 0;
  for (const line of WIN_LINES) {
    let mine = 0;
    let theirs = 0;
    for (const c of line) {
      if (board[c] === player) mine++;
      else if (board[c] === foe) theirs++;
    }
    if (theirs === 0) {
      if (mine === 2) score += 14;
      else if (mine === 1) score += 1.4;
    } else if (mine === 0) {
      if (theirs === 2) score -= 14;
      else if (theirs === 1) score -= 1.4;
    }
  }
  if (board[CENTER] === player) score += 3;
  if (board[CENTER] === foe) score -= 3;
  for (const c of EDGE_MIDDLES) {
    if (board[c] === player) score += 0.4;
    if (board[c] === foe) score -= 0.4;
  }
  return score;
}

function applyMoveToBoard(board: Board, move: Move, player: Player): Board {
  const next = [...board];
  if (move.from !== null) next[move.from] = 0;
  next[move.to] = player;
  return next;
}

function hasImmediateWin(board: Board, player: Player): boolean {
  for (const move of legalMoves(board, player)) {
    if (findWin(applyMoveToBoard(board, move, player), player)) return true;
  }
  return false;
}

export function chooseAIMove(
  board: Board,
  player: Player,
  difficulty: Difficulty,
  recentKeys: Set<string> = new Set()
): Move | null {
  const moves = legalMoves(board, player);
  if (moves.length === 0) return null;
  const foe = opponent(player);

  // Any difficulty takes a direct win right in front of it on placement,
  // while Seedling occasionally overlooks a hopping win-in-1 if not obvious.
  const directWins = moves.filter((m) => findWin(applyMoveToBoard(board, m, player), player));
  if (directWins.length > 0) {
    if (difficulty !== "seedling" || directWins[0].from === null || Math.random() < 0.72) {
      return directWins[0];
    }
  }

  // Tier 1: Seedling — shallow greedy look with frequent defensive blind spots
  if (difficulty === "seedling") {
    const noticeBlock = Math.random() < 0.45;
    const scored = moves.map((m) => {
      const next = applyMoveToBoard(board, m, player);
      const nextKey = positionKey(next, foe);
      let s = evaluate(next, player) * 0.4 + (Math.random() - 0.5) * 14;
      if (noticeBlock && hasImmediateWin(next, foe)) s -= 26;
      if (recentKeys.has(nextKey)) s -= 120;
      return { m, s };
    });
    scored.sort((a, b) => b.s - a.s);
    const pool = scored.slice(0, Math.min(3, scored.length));
    return pool[Math.floor(Math.random() * pool.length * 0.65)].m;
  }

  // Deeper negamax engine for Gardener (depth 3, slight inaccuracy) & Master (depth 8, full TT)
  const strong = difficulty === "master";
  const maxDepth = strong ? 8 : 3;
  const nodeBudget = strong ? 90000 : 12000;
  let nodes = 0;
  const tt = new Map<string, { score: number; depth: number; flag: "exact" | "lower" | "upper" }>();
  const path = new Set<string>(recentKeys);

  const scoreMove = (b: Board, m: Move): number => {
    const next = applyMoveToBoard(b, m, player);
    let s = evaluate(next, player) - evaluate(b, player);
    if (strong && findWin(next, player)) s += 500;
    return s;
  };
  const ordered = [...moves].sort((a, b) => scoreMove(board, b) - scoreMove(board, a));

  let best = ordered[0];
  let rankedTop: Array<{ m: Move; val: number }> = ordered.map((m) => ({ m, val: 0 }));

  const negamax = (
    b: Board,
    toMove: Player,
    depth: number,
    alpha: number,
    beta: number,
    ply: number
  ): number => {
    nodes++;
    if (nodes > nodeBudget) return evaluate(b, toMove);
    if (findWin(b, opponent(toMove))) return -100000 + ply;

    const key = positionKey(b, toMove);
    if (path.has(key)) return 0;
    if (depth === 0) {
      let base = evaluate(b, toMove);
      if (strong) {
        if (hasImmediateWin(b, toMove)) base += 32;
        else if (hasImmediateWin(b, opponent(toMove))) base -= 24;
      }
      return base;
    }

    const alphaOrig = alpha;
    const hit = tt.get(key);
    if (hit && hit.depth >= depth) {
      if (hit.flag === "exact") return hit.score;
      if (hit.flag === "lower") alpha = Math.max(alpha, hit.score);
      else if (hit.flag === "upper") beta = Math.min(beta, hit.score);
      if (alpha >= beta) return hit.score;
    }

    const options = legalMoves(b, toMove);
    if (options.length === 0) return 0;

    // Immediate win cutoff saves huge tree branching for deeper Master lookahead
    for (const m of options) {
      const quick = applyMoveToBoard(b, m, toMove);
      if (findWin(quick, toMove)) return 100000 - (ply + 1);
    }

    const scored = options.map((m) => {
      const next = applyMoveToBoard(b, m, toMove);
      const s = evaluate(next, toMove);
      const isRepeat = path.has(positionKey(next, opponent(toMove)));
      return { next, s: s - (isRepeat ? 100 : 0) };
    });
    scored.sort((a, b) => b.s - a.s);

    let bestScore = -Infinity;
    path.add(key);
    for (const { next } of scored) {
      const childKey = positionKey(next, opponent(toMove));
      const val = path.has(childKey)
        ? 0
        : -negamax(next, opponent(toMove), depth - 1, -beta, -alpha, ply + 1);
      if (val > bestScore) bestScore = val;
      if (val > alpha) alpha = val;
      path.delete(childKey);
      if (alpha >= beta || nodes > nodeBudget) break;
    }
    path.delete(key);

    if (nodes <= nodeBudget) {
      const flag: "exact" | "lower" | "upper" =
        bestScore <= alphaOrig ? "upper" : bestScore >= beta ? "lower" : "exact";
      tt.set(key, { score: bestScore, depth, flag });
    }
    return bestScore;
  };

  for (let depth = 1; depth <= maxDepth; depth++) {
    if (nodes > nodeBudget) break;
    let alpha = -Infinity;
    let localBest = ordered[0];
    let localBestScore = -Infinity;
    const roundScores: Array<{ m: Move; val: number }> = [];
    for (const m of ordered) {
      const next = applyMoveToBoard(board, m, player);
      const nextKey = positionKey(next, foe);
      const val = path.has(nextKey)
        ? -5
        : -negamax(next, foe, depth - 1, -Infinity, -alpha, 1);
      roundScores.push({ m, val });
      if (val > localBestScore) {
        localBestScore = val;
        localBest = m;
      }
      if (val > alpha) alpha = val;
      if (nodes > nodeBudget) break;
    }
    if (nodes <= nodeBudget || depth === 1) {
      best = localBest;
      roundScores.sort((a, b) => b.val - a.val);
      rankedTop = roundScores;
    }
  }

  // Gardener plays solidly and blocks mates, but slightly softens close non-tactical choices
  if (!strong && rankedTop.length >= 2) {
    const top = rankedTop[0];
    const second = rankedTop[1];
    if (top.val < 50000 && second.val > -50000 && top.val - second.val <= 2.4 && Math.random() < 0.22) {
      return second.m;
    }
  }

  return best;
}
