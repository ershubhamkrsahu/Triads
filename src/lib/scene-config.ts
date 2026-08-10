import { cellCoords, type Cell } from "./game";

export const PALETTE = {
  ink: "#243352",
  cream: "#fff5e1",
  pad: "#fffaf0",
  tan: "#e3cba6",
  blue: "#2e7bff",
  blueGlow: "#7db6ff",
  pink: "#ff6fa5",
  pinkGlow: "#ffabd0",
  purple: "#9b6bff",
  yellow: "#ffd166",
  grass: "#b5dfa0",
  grassDeep: "#8ccf8a",
  white: "#ffffff",
} as const;

export const CELL_SPACING = 1.55;
export const PAD_Y = -0.02;
export const MARK_Y = 0.05;
export const VIEW_SIZE = 9.8;

export function cellWorldPosition(cell: Cell): [number, number, number] {
  const [col, row] = cellCoords(cell);
  return [(col - 1) * CELL_SPACING, PAD_Y, (row - 1) * CELL_SPACING];
}

export const MODEL_FILES = [
  "board.glb",
  "cell-pad.glb",
  "mark-x.glb",
  "mark-o.glb",
  "score-capsule.glb",
  "plant.glb",
  "stone.glb",
  "flower.glb",
  "sparkle.glb",
] as const;
