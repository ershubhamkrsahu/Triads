import { cellCoords, type Cell } from "./game";

/**
 * Triad palette: sunlit ivory, walnut, sage, cobalt X and coral-pink O.
 * Keep these values in sync with the CSS custom properties in globals.css.
 */
export const PALETTE = {
  ink: "#3D2B22",
  inkSoft: "#7C6758",
  cream: "#FAF8F3",
  pad: "#FFFDF8",
  tan: "#E9DDCE",
  wood: "#5C4033",
  brass: "#D8B36A",
  blue: "#2B7FFF",
  blueGlow: "#8FC0FF",
  pink: "#FF5C8D",
  pinkGlow: "#FFB4C9",
  sage: "#6B9E78",
  purple: "#7B6CA8",
  yellow: "#F4C765",
  grass: "#A9CE9B",
  grassLight: "#C4DFB4",
  grassDeep: "#8EBC8A",
  white: "#FFFFFF",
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
