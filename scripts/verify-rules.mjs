import assert from "node:assert/strict";
import {
  WIN_LINES,
  applyMove,
  cellIndex,
  chooseAIMove,
  handleCellClick,
  initialState,
  legalMoves,
  playerCoins,
  positionKey,
  undo,
} from "../src/lib/game.ts";

assert.equal(WIN_LINES.length, 8, "3x3 board has 8 winning lines");

// Place 3 coins each (alternating turns), then Sol must relocate instead of adding a 4th.
let s = initialState();
s = handleCellClick(s, cellIndex(0, 0)); // Sol
s = handleCellClick(s, cellIndex(2, 2)); // Tide
s = handleCellClick(s, cellIndex(1, 0)); // Sol
s = handleCellClick(s, cellIndex(2, 1)); // Tide
s = handleCellClick(s, cellIndex(0, 2)); // Sol
s = handleCellClick(s, cellIndex(1, 2)); // Tide
assert.equal(playerCoins(s.board, 1).length, 3);
assert.equal(playerCoins(s.board, 2).length, 3);
assert.equal(s.winner, null);

const before = s.board.join("");
s = handleCellClick(s, cellIndex(0, 0)); // lift Sol coin
assert.equal(s.phase, "target");
assert.equal(s.selected, cellIndex(0, 0));
s = handleCellClick(s, cellIndex(2, 0)); // hop to empty square
assert.equal(playerCoins(s.board, 1).length, 3, "still exactly three coins");
assert.equal(playerCoins(s.board, 2).length, 3);
assert.equal(s.board[cellIndex(0, 0)], 0, "old square is empty");
assert.equal(s.board[cellIndex(2, 0)], 1, "new square has the coin");
assert.notEqual(s.board.join(""), before);

const undone = undo(s);
assert.equal(undone.board.join(""), before);
assert.equal(undone.turn, 1);

// Winning line
let w = initialState();
w = handleCellClick(w, cellIndex(0, 0)); // Sol
w = handleCellClick(w, cellIndex(0, 1)); // Tide
w = handleCellClick(w, cellIndex(1, 1)); // Sol
w = handleCellClick(w, cellIndex(2, 1)); // Tide
w = handleCellClick(w, cellIndex(2, 2)); // Sol wins diagonal
assert.equal(w.winner, 1);
assert.deepEqual(w.winningLine, [0, 4, 8]);

// AI returns a legal move across all 3 ranked difficulties
for (const difficulty of ["seedling", "gardener", "master"]) {
  const start = initialState();
  const startMs = performance.now();
  const move = chooseAIMove(start.board, 1, difficulty);
  assert.ok(move, `AI (${difficulty}) returns a move`);
  assert.ok(legalMoves(start.board, 1).some((m) => m.from === move.from && m.to === move.to));
  const after = applyMove(start, move);
  assert.equal(positionKey(after.board, after.turn).length, 10);
  console.log(`AI (${difficulty}) first move`, move, `${(performance.now() - startMs).toFixed(0)}ms`);
}

// Verify Master reliably blocks an immediate threat while Seedling can slip
const threatBoard = [1, 1, 0, 0, 2, 0, 0, 0, 0];
const masterBlock = chooseAIMove(threatBoard, 2, "master");
assert.equal(masterBlock?.to, 2, "Master always blocks immediate X threat");

// AI relocates when it already has 3 coins
const full = {
  ...initialState(),
  board: [1, 1, 0, 2, 2, 0, 1, 2, 0],
};
const aiMove = chooseAIMove(full.board, 1, "master");
assert.ok(aiMove?.from !== null, "AI relocates an existing coin when at 3");
assert.equal(playerCoins(applyMove(full, aiMove).board, 1).length, 3);

console.log("All rule and AI checks passed.");
