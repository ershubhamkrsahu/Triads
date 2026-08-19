import { cellCoords, type Cell } from "./game";

export const PALETTE = {
  ink: "#243352",
  inkSoft: "#5b6d86",
  cream: "#fbf4e4",
  pad: "#fffbf2",
  tan: "#e9dcc7",
  wood: "#b98255",
  brass: "#caa351",
  blue: "#2e7bff",
  blueGlow: "#7db6ff",
  pink: "#ff6fa5",
  pinkGlow: "#ffabd0",
  purple: "#8f6bff",
  yellow: "#ffd166",
  grass: "#b0dd9b",
  grassLight: "#c3e9ae",
  grassDeep: "#96cf88",
  white: "#ffffff",
} as const;

export const CELL_SPACING = 1.55;
export const PAD_Y = 0.325;
export const MARK_Y = 0.36;
/** Garden ground surface height (top of the lawn). */
export const GROUND_Y = -0.6;
export const VIEW_SIZE = 12.0;

export function cellWorldPosition(cell: Cell): [number, number, number] {
  const [col, row] = cellCoords(cell);
  return [(col - 1) * CELL_SPACING, PAD_Y, (row - 1) * CELL_SPACING];
}

export const MODEL_FILES = [
  "board.glb",
  "cell-pad.glb",
  "mark-x.glb",
  "mark-o.glb",
  "figurine.glb",
  "plant.glb",
  "succulent.glb",
  "bush.glb",
  "fence.glb",
  "fairy-lights.glb",
  "stone.glb",
  "flower.glb",
  "sparkle.glb",
] as const;
