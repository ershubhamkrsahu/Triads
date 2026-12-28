"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  WIN_LINES,
  type Board,
  type Cell,
  type Move,
  type Phase,
  type Player,
} from "@/lib/game";
import { FigurineAnimator, type MicroEmoteKind } from "@/lib/figurine-animator";
import {
  GROUND_Y,
  MARK_Y,
  MODEL_FILES,
  PAD_Y,
  PALETTE,
  VIEW_SIZE,
  cellWorldPosition,
  getGardenTheme,
} from "@/lib/scene-config";
import type { Season, TimeOfDay } from "@/lib/atmosphere";
import { useAtmosphere } from "@/providers/AtmosphereProvider";
import { useAudio } from "@/providers/AudioProvider";

export interface BoardViewProps {
  board: Board;
  turn: Player;
  phase: Phase;
  selected: Cell | null;
  winningLine: Cell[] | null;
  winner: Player | null;
  draw: boolean;
  moveCount: number;
  round: number;
  lastMove: Move | null;
  lastMovePlayer: Player | null;
  score: { x: number; o: number };
  invalidSignal: number;
  invalidCell: Cell | null;
  restartSignal: number;
  canInteract: boolean;
  viewAngle: number;
  resetViewSignal?: number;
  /** "menu" gives a full-bleed cinematic orbit; "play" starts with a 700ms camera push-in. */
  variant?: "play" | "menu";
  onCellClick: (cell: Cell) => void;
  onHoverCell: (cell: Cell | null) => void;
  onViewAngleChange: (angle: number) => void;
  /** Fired when a figurine is poked (raycast click), with its side. */
  onFigurinePoke?: (player: Player) => void;
  /** Fired when the user drags to rotate the board. */
  onBoardDrag?: () => void;
  /** Fired for contextual gameplay Foley (hop landing, threat alert, threat blocked, tile hover). */
  onGameChime?: (kind: "hop" | "threat" | "blocked" | "hover") => void;
  /** True while the pointer rests on the Rematch / Play again button. */
  rematchHover?: boolean;
  /** Controls whether the Player X / O 3D companion models are shown (hidden when an online seat is empty). */
  showFigurineX?: boolean;
  showFigurineO?: boolean;
}

type MarkEntry = {
  group: THREE.Group;
  shadow: THREE.Mesh;
  player: Player;
  spawnAt: number;
  fromCell: Cell | null;
  landed: boolean;
  lift: number;
  curX: number;
  curY: number;
  curZ: number;
};

type LeavingMark = { group: THREE.Group; shadow: THREE.Mesh; leaveAt: number };

type Particle = {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  born: number;
  life: number;
  active: boolean;
};

type ConfettiPiece = {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  born: number;
  life: number;
  active: boolean;
  phase: number;
};

type Models = Record<string, THREE.Group>;

type ScoreFigurine = {
  group: THREE.Group;
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  emoteSprite: THREE.Sprite;
  shown: number;
  displayed: number;
  phase: number;
  spriteBaseY: number;
  side: Player;
  posX: number;
  posZ: number;
  animator: FigurineAnimator;
  body: THREE.Group | null;
  leftArm: THREE.Group | null;
  rightArm: THREE.Group | null;
  leftFoot: THREE.Group | null;
  rightFoot: THREE.Group | null;
  face: THREE.Group | null;
  eyeLeft: THREE.Group | null;
  eyeRight: THREE.Group | null;
  topper: THREE.Group | null;
  emoteAnchor: THREE.Group | null;
  sibling: ScoreFigurine | null;
  wasThreatened: boolean;
  wasSelected: boolean;
  wasRematchHover: boolean;
  lastEmoteKind: MicroEmoteKind | null;
};

type InstancedSway = {
  mesh: THREE.InstancedMesh;
  partMatrix: THREE.Matrix4;
  index: number;
  x: number;
  z: number;
  rotY: number;
  scale: number;
  phase: number;
  amount: number;
};

type FairyProp = {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  glows: THREE.Sprite[];
  phase: number;
};

type LanternGlow = {
  sprite: THREE.Sprite;
  phase: number;
};

type ButterflyActor = {
  group: THREE.Group;
  leftWing: THREE.Group | null;
  rightWing: THREE.Group | null;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  baseY: number;
  speed: number;
  phase: number;
  posX: number;
  posY: number;
  posZ: number;
};

type PropKind =
  | "plant"
  | "succulent"
  | "bush"
  | "flower"
  | "stone"
  | "fence"
  | "fairy"
  | "flagstone"
  | "lantern"
  | "trellis"
  | "tree"
  | "bench"
  | "watering-can"
  | "pine-tree"
  | "arch"
  | "birdbath"
  | "planter"
  | "mushrooms"
  | "log-pile"
  | "lamppost"
  | "grass-tuft";

type PropEntry = {
  kind: PropKind;
  u: number;
  v: number;
  s?: number;
  rot?: number;
};

type DriftSeed = {
  angle: number;
  radius: number;
  y: number;
  phase: number;
  speed: number;
  amp: number;
  scale: number;
};

const ELEVATION = (60 * Math.PI) / 180;
const SCENIC_ELEVATION = (49 * Math.PI) / 180;
const SCENIC_AZIMUTH_OFFSET = -0.55;
const SCENIC_ZOOM = 0.85;
const BASE_AZIMUTH = Math.PI / 4;
const CAMERA_DISTANCE = 30;
const CAMERA_TARGET = new THREE.Vector3(0, -0.2, 0);
const HALF_PI = Math.PI / 2;
const ROT_U = Math.PI / 4;
const POLLEN_COUNT = 34;
const PETAL_COUNT = 16;
const CONFETTI_COUNT = 44;

function groundToWorld(u: number, v: number): [number, number] {
  const k = Math.SQRT1_2;
  return [(u - v) * k, (-u - v) * k];
}

function makeRandom(seed: number) {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/**
 * Curved perimeter fences + clean outward stepping paths + zero-overlap multi-ring garden
 * reaching r = 16.5 so every corner on desktop (1440x900) & mobile (390x844) feels lush.
 */
function radialTan(u: number, v: number): number {
  return Math.atan2(u, v) - ROT_U;
}

const FENCE_ARCS: PropEntry[] = [
  [-6.2, 2.35],
  [-4.95, 4.35],
  [-2.6, 5.9],
  [2.6, 5.9],
  [4.95, 4.35],
  [6.2, 2.35],
  [-6.2, -2.35],
  [-4.95, -4.35],
  [-2.6, -5.9],
  [2.6, -5.9],
  [4.95, -4.35],
  [6.2, -2.35],
].map(([u, v]) => ({ kind: "fence" as const, u, v, rot: radialTan(u, v), s: 0.96 }));

const PATH_STONES: PropEntry[] = [
  // North path
  { kind: "flagstone", u: 0.12, v: 5.75, s: 1.04, rot: 0.18 },
  { kind: "flagstone", u: -0.22, v: 7.1, s: 0.98, rot: -0.32 },
  { kind: "flagstone", u: 0.18, v: 8.45, s: 1.02, rot: 0.25 },
  { kind: "flagstone", u: -0.2, v: 9.85, s: 0.96, rot: -0.15 },
  { kind: "flagstone", u: 0.16, v: 11.25, s: 1.0, rot: 0.4 },
  { kind: "flagstone", u: -0.18, v: 12.65, s: 0.94, rot: -0.28 },
  // South path
  { kind: "flagstone", u: -0.12, v: -5.75, s: 1.04, rot: -0.2 },
  { kind: "flagstone", u: 0.24, v: -7.1, s: 0.98, rot: 0.35 },
  { kind: "flagstone", u: -0.16, v: -8.45, s: 1.0, rot: -0.22 },
  { kind: "flagstone", u: 0.2, v: -9.85, s: 0.96, rot: 0.18 },
  { kind: "flagstone", u: -0.15, v: -11.25, s: 0.94, rot: -0.36 },
  // East & West paths extending into wings
  { kind: "flagstone", u: 5.75, v: 0.15, s: 1.02, rot: 1.1 },
  { kind: "flagstone", u: 7.1, v: -0.2, s: 0.96, rot: 0.65 },
  { kind: "flagstone", u: 8.45, v: 0.18, s: 1.0, rot: 1.25 },
  { kind: "flagstone", u: 9.85, v: -0.16, s: 0.95, rot: 0.72 },
  { kind: "flagstone", u: -5.75, v: 0.15, s: 1.02, rot: -0.95 },
  { kind: "flagstone", u: -7.1, v: -0.18, s: 0.96, rot: -0.4 },
  { kind: "flagstone", u: -8.45, v: 0.2, s: 1.0, rot: -1.1 },
  { kind: "flagstone", u: -9.85, v: -0.14, s: 0.94, rot: -0.5 },
];

const PROP_LAYOUT: PropEntry[] = [
  ...PATH_STONES,
  ...FENCE_ARCS,

  // --- Ring 1: Inside stone patio bays (strictly r <= 4.65, clear of board & curb) ---
  { kind: "lantern", u: -2.0, v: -3.65, s: 1.05, rot: 0.35 },
  { kind: "lantern", u: 2.0, v: 3.65, s: 1.05, rot: -0.35 },
  { kind: "lantern", u: 3.45, v: 2.0, s: 1.05, rot: -0.55 },
  { kind: "lantern", u: -3.45, v: -2.0, s: 1.05, rot: 0.55 },
  { kind: "bench", u: -2.2, v: 3.45, rot: -0.62, s: 0.88 },
  { kind: "watering-can", u: 2.45, v: -3.55, rot: -0.65, s: 0.98 },
  { kind: "succulent", u: 3.35, v: -3.15, s: 1.05 },
  { kind: "succulent", u: -3.35, v: -3.15, s: 1.05 },
  { kind: "plant", u: 3.35, v: 3.2, s: 0.98 },
  { kind: "stone", u: -2.45, v: -2.55, s: 0.68, rot: 0.4 },
  { kind: "stone", u: 2.55, v: 2.45, s: 0.68, rot: 1.7 },

  // --- Ring 2: Courtyard Perimeter Gateways, String Lights & Cozy Hubs (r = 5.6 .. 9.0) ---
  { kind: "arch", u: 0, v: 5.95, rot: 0, s: 1.0 },
  { kind: "fairy", u: -3.75, v: 5.35, rot: radialTan(-3.75, 5.35), s: 0.92 },
  { kind: "fairy", u: 3.75, v: 5.35, rot: radialTan(3.75, 5.35), s: 0.92 },
  { kind: "trellis", u: -5.45, v: 5.55, rot: 0.78, s: 0.96 },
  { kind: "trellis", u: 5.45, v: 5.55, rot: -0.78, s: 0.96 },
  { kind: "trellis", u: -5.5, v: -5.45, rot: 2.35, s: 0.92 },
  { kind: "trellis", u: 5.5, v: -5.45, rot: -2.35, s: 0.92 },
  { kind: "birdbath", u: -7.4, v: 3.65, rot: 0.4, s: 1.02 },
  { kind: "birdbath", u: 7.45, v: -3.55, rot: -0.8, s: 0.98 },
  { kind: "planter", u: -2.15, v: 7.25, rot: 0.15, s: 1.02 },
  { kind: "planter", u: 2.15, v: 7.25, rot: -0.15, s: 1.02 },
  { kind: "planter", u: -7.55, v: 1.95, rot: 1.38, s: 1.0 },
  { kind: "planter", u: 7.55, v: -1.95, rot: 1.38, s: 1.0 },
  { kind: "log-pile", u: 7.05, v: 4.95, rot: -0.55, s: 1.04 },
  { kind: "log-pile", u: -7.6, v: -4.6, rot: 0.65, s: 1.0 },
  { kind: "mushrooms", u: -5.3, v: -7.1, rot: 0.4, s: 1.05 },
  { kind: "mushrooms", u: 8.65, v: 2.95, rot: -0.7, s: 1.02 },
  { kind: "mushrooms", u: -3.2, v: 8.6, rot: 1.1, s: 1.0 },
  { kind: "lamppost", u: 1.45, v: 8.4, rot: -2.5, s: 1.0 },
  { kind: "lamppost", u: -1.45, v: -8.4, rot: 0.6, s: 1.0 },
  { kind: "lamppost", u: -8.2, v: -1.35, rot: 1.6, s: 0.98 },
  { kind: "lamppost", u: 8.2, v: 1.35, rot: -1.5, s: 0.98 },
  { kind: "succulent", u: -3.65, v: 6.95, s: 0.95 },
  { kind: "succulent", u: 3.65, v: 6.95, s: 0.95 },
  { kind: "plant", u: -7.35, v: -2.65, s: 1.08 },
  { kind: "plant", u: 7.35, v: 2.65, s: 1.08 },
  { kind: "plant", u: 3.6, v: -6.95, s: 1.04 },
  { kind: "plant", u: -3.6, v: -6.95, s: 1.04 },

  // --- Ring 2b: Shrubs & Wildflower beds tucked safely between hubs ---
  { kind: "bush", u: -6.15, v: 3.9, s: 0.92 },
  { kind: "bush", u: 6.15, v: 3.9, s: 0.92 },
  { kind: "bush", u: -6.15, v: -3.9, s: 0.92 },
  { kind: "bush", u: 6.15, v: -3.9, s: 0.92 },
  { kind: "bush", u: -3.95, v: 4.45, s: 0.8 },
  { kind: "bush", u: 3.95, v: 4.45, s: 0.8 },
  { kind: "bush", u: -2.25, v: -7.25, s: 0.92 },
  { kind: "bush", u: 2.25, v: -7.25, s: 0.92 },
  { kind: "flower", u: -3.7, v: 5.55, s: 0.94 },
  { kind: "flower", u: 3.7, v: 5.55, s: 0.94 },
  { kind: "flower", u: -5.65, v: 1.2, s: 0.94 },
  { kind: "flower", u: 5.65, v: -1.2, s: 0.94 },
  { kind: "flower", u: -5.65, v: -1.15, s: 0.92 },
  { kind: "flower", u: 5.65, v: 1.15, s: 0.92 },
  { kind: "flower", u: -1.35, v: 6.3, s: 0.88 },
  { kind: "flower", u: 1.35, v: 6.3, s: 0.88 },
  { kind: "flower", u: -1.35, v: -6.3, s: 0.88 },
  { kind: "flower", u: 1.35, v: -6.3, s: 0.88 },
  { kind: "flower", u: -3.85, v: -5.45, s: 0.92 },
  { kind: "flower", u: 3.85, v: -5.45, s: 0.92 },

  // --- Ring 3: Expanded Screen-Filling Grove, Pines, Hedges, Wings & Corners (r = 8.5 .. 16.5) ---
  { kind: "lamppost", u: -8.6, v: 5.2, rot: -1.0, s: 1.0 },
  { kind: "lamppost", u: 8.6, v: 5.2, rot: 1.0, s: 1.0 },
  { kind: "bush", u: -8.8, v: 3.4, s: 1.24 },
  { kind: "bush", u: 8.8, v: 3.4, s: 1.24 },
  { kind: "bush", u: -9.2, v: -3.2, s: 1.22 },
  { kind: "bush", u: 9.2, v: -3.2, s: 1.22 },
  { kind: "bush", u: -5.4, v: 8.4, s: 1.18 },
  { kind: "bush", u: 5.4, v: 8.4, s: 1.18 },
  { kind: "bush", u: -5.6, v: -8.2, s: 1.18 },
  { kind: "bush", u: 5.6, v: -8.2, s: 1.18 },
  { kind: "bush", u: 1.6, v: 10.6, s: 1.22 },
  { kind: "bush", u: -1.8, v: -10.8, s: 1.24 },
  { kind: "pine-tree", u: -9.2, v: 7.4, s: 1.32, rot: 0.3 },
  { kind: "pine-tree", u: 9.2, v: 7.2, s: 1.35, rot: -0.5 },
  { kind: "pine-tree", u: -11.4, v: 0.8, s: 1.28, rot: 0.8 },
  { kind: "pine-tree", u: 11.4, v: -0.8, s: 1.3, rot: -0.9 },
  { kind: "pine-tree", u: -9.6, v: -7.2, s: 1.3, rot: 1.4 },
  { kind: "pine-tree", u: 9.6, v: -7.2, s: 1.34, rot: -1.1 },
  { kind: "pine-tree", u: -4.2, v: 12.2, s: 1.36, rot: 0.2 },
  { kind: "pine-tree", u: 4.4, v: -12.2, s: 1.32, rot: 2.1 },
  { kind: "tree", u: -6.8, v: 9.8, s: 1.36, rot: 0.4 },
  { kind: "tree", u: 6.8, v: 9.6, s: 1.4, rot: -0.7 },
  { kind: "tree", u: -11.2, v: 4.2, s: 1.34, rot: 1.2 },
  { kind: "tree", u: 11.2, v: 4.0, s: 1.36, rot: 2.1 },
  { kind: "tree", u: -11.0, v: -3.6, s: 1.32, rot: 0.8 },
  { kind: "tree", u: 11.0, v: -3.8, s: 1.34, rot: -1.3 },
  { kind: "tree", u: -6.8, v: -10.2, s: 1.32, rot: 2.4 },
  { kind: "tree", u: 6.8, v: -10.2, s: 1.35, rot: -0.5 },
  { kind: "tree", u: -2.6, v: 13.8, s: 1.42, rot: 1.8 },
  { kind: "tree", u: 3.2, v: 13.4, s: 1.34, rot: 0.2 },
  { kind: "tree", u: -2.4, v: -13.6, s: 1.36, rot: 0.9 },
  { kind: "tree", u: 3.4, v: -13.2, s: 1.38, rot: -1.4 },
  // Outer ground flowers & grass tufts across left/right wings & far corners
  { kind: "flower", u: -8.6, v: 1.6, s: 1.0 },
  { kind: "flower", u: 8.6, v: -1.6, s: 1.0 },
  { kind: "flower", u: -9.8, v: -1.8, s: 0.96 },
  { kind: "flower", u: 9.8, v: 1.8, s: 0.96 },
  { kind: "flower", u: -7.4, v: 6.2, s: 1.0 },
  { kind: "flower", u: 7.4, v: 6.2, s: 1.0 },
  { kind: "flower", u: -7.4, v: -6.2, s: 1.0 },
  { kind: "flower", u: 7.4, v: -6.2, s: 1.0 },
  { kind: "flower", u: -2.8, v: 10.6, s: 0.98 },
  { kind: "flower", u: 2.8, v: 10.6, s: 0.98 },
  { kind: "flower", u: -2.8, v: -10.4, s: 0.98 },
  { kind: "flower", u: 2.8, v: -10.4, s: 0.98 },
  { kind: "stone", u: -7.8, v: 2.8, s: 0.96 },
  { kind: "stone", u: 7.8, v: -2.8, s: 0.96 },
  { kind: "stone", u: -4.4, v: 7.6, s: 0.94 },
  { kind: "stone", u: 4.4, v: 7.6, s: 0.94 },
  { kind: "stone", u: -4.6, v: -7.8, s: 0.94 },
  { kind: "stone", u: 4.6, v: -7.8, s: 0.94 },
  { kind: "grass-tuft", u: -9.4, v: 5.4, s: 1.1 },
  { kind: "grass-tuft", u: 9.4, v: 5.4, s: 1.1 },
  { kind: "grass-tuft", u: -9.6, v: -5.2, s: 1.1 },
  { kind: "grass-tuft", u: 9.6, v: -5.2, s: 1.1 },
  { kind: "grass-tuft", u: -10.6, v: 2.4, s: 1.05 },
  { kind: "grass-tuft", u: 10.6, v: 2.4, s: 1.05 },
  { kind: "grass-tuft", u: -10.6, v: -2.2, s: 1.05 },
  { kind: "grass-tuft", u: 10.6, v: -2.2, s: 1.05 },
  { kind: "grass-tuft", u: -7.2, v: 4.2, s: 0.98 },
  { kind: "grass-tuft", u: 7.2, v: 4.2, s: 0.98 },
  { kind: "grass-tuft", u: -7.2, v: -4.2, s: 0.98 },
  { kind: "grass-tuft", u: 7.2, v: -4.2, s: 0.98 },
  { kind: "grass-tuft", u: -4.2, v: 9.4, s: 1.05 },
  { kind: "grass-tuft", u: 4.2, v: 9.4, s: 1.05 },
  { kind: "grass-tuft", u: -4.2, v: -9.4, s: 1.05 },
  { kind: "grass-tuft", u: 4.2, v: -9.4, s: 1.05 },
  { kind: "grass-tuft", u: -1.4, v: 12.2, s: 1.1 },
  { kind: "grass-tuft", u: 1.4, v: 12.2, s: 1.1 },
  { kind: "grass-tuft", u: -1.4, v: -12.0, s: 1.1 },
  { kind: "grass-tuft", u: 1.4, v: -12.0, s: 1.1 },
  { kind: "grass-tuft", u: -6.4, v: 7.8, s: 1.05 },
  { kind: "grass-tuft", u: 6.4, v: 7.8, s: 1.05 },
  { kind: "grass-tuft", u: -6.4, v: -7.8, s: 1.05 },
  { kind: "grass-tuft", u: 6.4, v: -7.8, s: 1.05 },
];

function cloneModel(template: THREE.Object3D): THREE.Group {
  const clone = template.clone(true);
  const cache = new Map<THREE.Material, THREE.Material>();
  clone.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const copyMat = (mat: THREE.Material): THREE.Material => {
      let cached = cache.get(mat);
      if (!cached) {
        cached = mat.clone();
        cached.userData.baseOpacity = cached.opacity;
        cached.userData.baseColor = (cached as THREE.MeshStandardMaterial).color?.clone();
        cached.userData.baseEmissiveIntensity =
          (cached as THREE.MeshStandardMaterial).emissiveIntensity ?? 0;
        if (mat.name === "blue") {
          const physical = new THREE.MeshPhysicalMaterial({
            name: mat.name,
            color: new THREE.Color(PALETTE.blue),
            roughness: 0.12,
            metalness: 0.06,
            clearcoat: 0.9,
            clearcoatRoughness: 0.12,
          });
          physical.userData.baseOpacity = physical.opacity;
          physical.userData.baseColor = physical.color.clone();
          physical.userData.baseEmissiveIntensity = 0;
          cached = physical;
        } else if (mat.name === "pink") {
          const physical = new THREE.MeshPhysicalMaterial({
            name: mat.name,
            color: new THREE.Color(PALETTE.pink),
            roughness: 0.18,
            metalness: 0.02,
            clearcoat: 0.85,
            clearcoatRoughness: 0.14,
            sheen: 0.45,
            sheenRoughness: 0.5,
            sheenColor: new THREE.Color(0xffc0cf),
          });
          physical.userData.baseOpacity = physical.opacity;
          physical.userData.baseColor = physical.color.clone();
          physical.userData.baseEmissiveIntensity = 0;
          cached = physical;
        } else if (mat instanceof THREE.MeshStandardMaterial) {
          const surfaces = getSurfaceTextures();
          if (
            surfaces &&
            (mat.name === "ivory" ||
              mat.name === "ivory-shade" ||
              mat.name === "ivory-ao" ||
              mat.name === "pad")
          ) {
            const ceramic = new THREE.MeshPhysicalMaterial({
              name: mat.name,
              color: mat.color.clone(),
              roughness: mat.roughness,
              metalness: 0,
              clearcoat: 0.36,
              clearcoatRoughness: 0.28,
              map: surfaces.ivory,
              roughnessMap: surfaces.ivory,
              bumpMap: surfaces.ivory,
              bumpScale: 0.014,
            });
            ceramic.userData.baseOpacity = ceramic.opacity;
            ceramic.userData.baseColor = ceramic.color.clone();
            ceramic.userData.baseEmissiveIntensity = 0;
            cached = ceramic;
          } else if (
            surfaces &&
            (mat.name === "wood" || mat.name === "wood-dark" || mat.name === "wood-light")
          ) {
            const standard = cached as THREE.MeshStandardMaterial;
            standard.map = surfaces.wood;
            standard.bumpMap = surfaces.wood;
            standard.bumpScale = 0.022;
            standard.needsUpdate = true;
          } else if (mat.name === "brass" || mat.name === "brass-light") {
            const standard = cached as THREE.MeshStandardMaterial;
            standard.metalness = 0.85;
            standard.roughness = 0.24;
          }
        }
        cache.set(mat, cached);
      }
      return cached;
    };
    obj.material = Array.isArray(obj.material) ? obj.material.map(copyMat) : copyMat(obj.material);
  });
  return clone as THREE.Group;
}

function eachMaterial(root: THREE.Object3D, fn: (mat: THREE.Material) => void) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material)) obj.material.forEach(fn);
    else fn(obj.material);
  });
}

function setGroupOpacity(root: THREE.Object3D, factor: number) {
  eachMaterial(root, (mat) => {
    const base = (mat.userData.baseOpacity as number | undefined) ?? 1;
    mat.opacity = base * factor;
    mat.transparent = mat.opacity < 0.999;
    mat.depthWrite = mat.opacity > 0.85;
  });
}

function setEmissive(root: THREE.Object3D, color: string, intensity: number) {
  eachMaterial(root, (mat) => {
    if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
      mat.emissive.set(color);
      mat.emissiveIntensity = intensity;
    }
  });
}

function shortestTarget(current: number, desired: number): number {
  const twoPi = Math.PI * 2;
  const delta = (((desired - current + Math.PI) % twoPi) + twoPi) % twoPi - Math.PI;
  return current + delta;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function makeNumberTexture(value: number, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.save();
    ctx.shadowColor = "rgba(58, 40, 28, 0.25)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = "#FFFDF7";
    ctx.beginPath();
    ctx.arc(128, 122, 94, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#FFFDF7";
    ctx.beginPath();
    ctx.arc(128, 122, 94, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(128, 122, 82, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
    ctx.beginPath();
    ctx.ellipse(112, 86, 52, 28, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '400 104px "Darumadrop One", "Mochiy Pop One", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(value), 128, 129);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.value = value;
  return texture;
}

const EMOTE_GLYPH: Record<MicroEmoteKind, { text: string; bg: string; fg: string; ring: string }> = {
  alert: { text: "!", bg: "#FFEAD0", fg: "#C64512", ring: "#D96A27" },
  note: { text: "♪", bg: "#E7F4EB", fg: "#3F7854", ring: "#6B9E78" },
  zzz: { text: "zzZ", bg: "#F4EFE6", fg: "#6B452E", ring: "#8E6C54" },
  sparkle: { text: "✦", bg: "#FFF6D8", fg: "#C07B0D", ring: "#E2A43B" },
  heart: { text: "♥", bg: "#FFE8EE", fg: "#D63E5B", ring: "#F05D74" },
  star: { text: "★", bg: "#FFF2CC", fg: "#B9750E", ring: "#E2A43B" },
};

function makeEmoteTexture(kind: MicroEmoteKind): THREE.CanvasTexture {
  const spec = EMOTE_GLYPH[kind];
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 160, 160);
    ctx.save();
    ctx.shadowColor = "rgba(44, 28, 18, 0.34)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = "#FFFDF8";
    ctx.beginPath();
    ctx.arc(80, 74, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = spec.bg;
    ctx.beginPath();
    ctx.arc(80, 74, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = spec.ring;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.font =
      kind === "zzz"
        ? '700 42px "Plus Jakarta Sans", sans-serif'
        : '400 64px "Darumadrop One", "Mochiy Pop One", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = spec.fg;
    ctx.fillText(spec.text, 80, 76);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, "rgba(42, 28, 18, 0.44)");
    grad.addColorStop(0.55, "rgba(42, 28, 18, 0.18)");
    grad.addColorStop(1, "rgba(42, 28, 18, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeIvoryTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 256);
    const rand = makeRandom(9182);
    for (let i = 0; i < 1200; i++) {
      const a = 0.03 + rand() * 0.085;
      ctx.fillStyle =
        rand() > 0.5 ? `rgba(166, 134, 92, ${a})` : `rgba(255, 252, 244, ${a + 0.04})`;
      ctx.beginPath();
      ctx.arc(rand() * 256, rand() * 256, 0.6 + rand() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(0.45, 0.45);
  texture.anisotropy = 4;
  return texture;
}

function makeWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 256);
    const rand = makeRandom(4417);
    for (let i = 0; i < 48; i++) {
      const y = rand() * 256;
      const amp = 2 + rand() * 5;
      const dark = rand() > 0.42;
      ctx.strokeStyle = dark
        ? `rgba(84, 52, 30, ${0.06 + rand() * 0.12})`
        : `rgba(255, 240, 214, ${0.06 + rand() * 0.1})`;
      ctx.lineWidth = 0.8 + rand() * 2.4;
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 16) {
        const yy = y + Math.sin((x / 256) * Math.PI * 2 + i) * amp;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(0.6, 0.6);
  texture.anisotropy = 4;
  return texture;
}

function makeGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Neutral luminance turf base so seasonal & day/night tints multiply cleanly
    const grad = ctx.createRadialGradient(256, 256, 40, 256, 256, 256);
    grad.addColorStop(0, "#FAFAFA");
    grad.addColorStop(0.55, "#ECECEC");
    grad.addColorStop(1, "#D6D6D6");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    const rand = makeRandom(7311);
    for (let i = 0; i < 5800; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const light = rand() > 0.5;
      ctx.strokeStyle = light
        ? `rgba(255, 255, 255, ${0.14 + rand() * 0.22})`
        : `rgba(182, 182, 182, ${0.12 + rand() * 0.2})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 3, y - 2 - rand() * 4);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeStoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#6B7C54";
    ctx.fillRect(0, 0, 512, 512);
    const rand = makeRandom(2059);
    const tones = ["#C2B7A1", "#B0A487", "#CEC4AE", "#A99C82", "#BCAF97", "#BEB296"];
    for (let i = 0; i < 165; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const rx = 25 + rand() * 30;
      const ry = rx * (0.62 + rand() * 0.3);
      const rot = rand() * Math.PI;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 252, 240, 0.2)";
      ctx.beginPath();
      ctx.ellipse(-rx * 0.22, -ry * 0.34, rx * 0.52, ry * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 760; i++) {
      ctx.fillStyle = `rgba(84, 102, 62, ${0.08 + rand() * 0.16})`;
      ctx.beginPath();
      ctx.arc(rand() * 512, rand() * 512, 1 + rand() * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

let sharedSurfaceTextures: { ivory: THREE.CanvasTexture; wood: THREE.CanvasTexture } | null = null;
function getSurfaceTextures() {
  if (typeof document === "undefined") return null;
  if (!sharedSurfaceTextures) {
    sharedSurfaceTextures = { ivory: makeIvoryTexture(), wood: makeWoodTexture() };
  }
  return sharedSurfaceTextures;
}

function makeGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255, 244, 196, 1)");
    grad.addColorStop(0.32, "rgba(255, 214, 120, 0.58)");
    grad.addColorStop(1, "rgba(255, 190, 80, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export default function ToyBoard(props: BoardViewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  const apiRef = useRef<{
    setViewAngle: (angle: number) => void;
    resetView: () => void;
    setAtmosphere: (time: TimeOfDay, season: Season) => void;
  } | null>(null);
  const [loadError, setLoadError] = useState(false);

  const { timeOfDay, season } = useAtmosphere();
  const atmosphereRef = useRef({ timeOfDay, season });
  const { getBeatState } = useAudio();
  const beatRef = useRef(getBeatState);

  const { onCellClick, onHoverCell, onViewAngleChange, onFigurinePoke, onBoardDrag, onGameChime } =
    props;
  const callbacksRef = useRef({
    onCellClick,
    onHoverCell,
    onViewAngleChange,
    onFigurinePoke,
    onBoardDrag,
    onGameChime,
  });

  useEffect(() => {
    propsRef.current = props;
    atmosphereRef.current = { timeOfDay, season };
    beatRef.current = getBeatState;
    callbacksRef.current = {
      onCellClick,
      onHoverCell,
      onViewAngleChange,
      onFigurinePoke,
      onBoardDrag,
      onGameChime,
    };
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const isMenu = propsRef.current.variant === "menu";
    let disposed = false;
    let raf = 0;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 130);
    const scenicStart = BASE_AZIMUTH + SCENIC_AZIMUTH_OFFSET;
    let targetAzimuth = isMenu ? scenicStart : BASE_AZIMUTH + propsRef.current.viewAngle * HALF_PI;
    let azimuth = scenicStart;
    let targetZoom = isMenu ? SCENIC_ZOOM : 1;
    let zoom = SCENIC_ZOOM;
    let elevation = SCENIC_ELEVATION;
    let introDone = isMenu;
    const introStartedAt = performance.now() / 1000;
    let orbitResumeAt = 0;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    const compactDevice =
      window.matchMedia("(max-width: 1080px)").matches ||
      window.matchMedia("(pointer: coarse)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compactDevice ? 1.5 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "board-canvas";
    renderer.domElement.setAttribute("aria-label", "3D garden game board");
    host.appendChild(renderer.domElement);

    // Atmosphere fog + gradient sky dome
    const skyFog = new THREE.FogExp2(0xe8e5c3, 0.0115);
    scene.fog = skyFog;
    const skyGeometry = new THREE.SphereGeometry(62, 32, 20);
    const skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0xcde6ef) },
        horizonColor: { value: new THREE.Color(0xe8e5c3) },
        groundColor: { value: new THREE.Color(0xb4c798) },
        sunColor: { value: new THREE.Color(0xfff1d4) },
        sunStrength: { value: 0.42 },
        sunDir: { value: new THREE.Vector3(6.5, 14, 7.5).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldDirection;
        void main() {
          vWorldDirection = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        uniform vec3 sunColor;
        uniform float sunStrength;
        uniform vec3 sunDir;
        varying vec3 vWorldDirection;
        void main() {
          vec3 dir = normalize(vWorldDirection);
          float h = dir.y;
          vec3 col = h > 0.0
            ? mix(horizonColor, topColor, pow(h, 0.65))
            : mix(horizonColor, groundColor, pow(-h, 0.7));
          float sun = pow(max(dot(dir, sunDir), 0.0), 7.0);
          col += sunColor * sun * sunStrength;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeometry, skyMaterial);
    skyDome.renderOrder = -1;
    scene.add(skyDome);

    // 3-point seasonal rig + warm night lantern point pools
    const hemiLight = new THREE.HemisphereLight(0xd9efff, 0x7b9b60, 0.94);
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight(0xffefd0, 2.25);
    keyLight.position.set(6.5, 14, 7.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(compactDevice ? 1024 : 2048, compactDevice ? 1024 : 2048);
    keyLight.shadow.camera.left = -16.5;
    keyLight.shadow.camera.right = 16.5;
    keyLight.shadow.camera.top = 16.5;
    keyLight.shadow.camera.bottom = -16.5;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 48;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.03;
    keyLight.shadow.radius = 4;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd6eeff, 0.52);
    fillLight.position.set(-8, 9, -6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffe3b3, 0.48);
    rimLight.position.set(-2, 7, -10);
    scene.add(rimLight);

    const [lx1, lz1] = groundToWorld(-3.6, -2.0);
    const [lx2, lz2] = groundToWorld(3.6, 2.0);
    const lanternLight1 = new THREE.PointLight(0xffbf66, 0.2, 13, 1.5);
    lanternLight1.position.set(lx1, GROUND_Y + 1.05, lz1);
    scene.add(lanternLight1);
    const lanternLight2 = new THREE.PointLight(0xffbf66, 0.2, 13, 1.5);
    lanternLight2.position.set(lx2, GROUND_Y + 1.05, lz2);
    scene.add(lanternLight2);

    const worldRoot = new THREE.Group();
    const boardRoot = new THREE.Group();
    worldRoot.add(boardRoot);
    scene.add(worldRoot);

    // --- Seamless expansive lawn & carved stone patio -------------------------
    const grassTexture = makeGrassTexture();
    const lawnMat = new THREE.MeshStandardMaterial({
      map: grassTexture,
      color: 0xffffff,
      roughness: 0.96,
    });
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(58, 72), lawnMat);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.y = GROUND_Y - 0.002;
    lawn.receiveShadow = true;
    worldRoot.add(lawn);

    // Carved stone patio curbing + cobblestone surface
    const patioTexture = makeStoneTexture();
    const patioSlabMat = new THREE.MeshStandardMaterial({ color: 0xb7ab93, roughness: 0.9 });
    const patioSlab = new THREE.Mesh(new THREE.CylinderGeometry(5.12, 5.36, 0.12, 56), patioSlabMat);
    patioSlab.position.y = GROUND_Y + 0.005;
    patioSlab.receiveShadow = true;
    worldRoot.add(patioSlab);

    const patioCurbMat = new THREE.MeshStandardMaterial({ color: 0xd4cbb8, roughness: 0.86 });
    const patioCurb = new THREE.Mesh(new THREE.TorusGeometry(5.12, 0.11, 8, 56), patioCurbMat);
    patioCurb.rotation.x = -Math.PI / 2;
    patioCurb.position.y = GROUND_Y + 0.05;
    patioCurb.receiveShadow = true;
    patioCurb.castShadow = true;
    worldRoot.add(patioCurb);

    const patioMat = new THREE.MeshStandardMaterial({
      map: patioTexture,
      bumpMap: patioTexture,
      bumpScale: 0.03,
      roughness: 0.9,
    });
    const patio = new THREE.Mesh(new THREE.CircleGeometry(5.06, 56), patioMat);
    patio.rotation.x = -Math.PI / 2;
    patio.position.y = GROUND_Y + 0.064;
    patio.receiveShadow = true;
    worldRoot.add(patio);

    // Subtle volumetric sun-shaft halo sprite in the warm key-light direction
    const sunHaloTex = makeGlowTexture();
    const sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunHaloTex,
        color: 0xfff3cb,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sunHalo.position.set(7.5, 5.8, 7.5);
    sunHalo.scale.set(16, 16, 1);
    worldRoot.add(sunHalo);

    // --- Ambient pollen & petals (instanced drift) ------------------------
    const ambientRandom = makeRandom(73129);
    const driftDummy = new THREE.Object3D();
    const pollenGeo = new THREE.IcosahedronGeometry(0.055, 0);
    const pollenMat = new THREE.MeshBasicMaterial({
      color: 0xfff0b8,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    });
    const pollenMesh = new THREE.InstancedMesh(pollenGeo, pollenMat, POLLEN_COUNT);
    pollenMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pollenMesh.frustumCulled = false;
    pollenMesh.renderOrder = 3;
    pollenMesh.visible = !reducedMotion;
    worldRoot.add(pollenMesh);
    const pollenSeeds: DriftSeed[] = Array.from({ length: POLLEN_COUNT }, () => ({
      angle: ambientRandom() * Math.PI * 2,
      radius: 2.5 + ambientRandom() * 7.2,
      y: GROUND_Y + 0.8 + ambientRandom() * 3.8,
      phase: ambientRandom() * Math.PI * 2,
      speed: 0.22 + ambientRandom() * 0.34,
      amp: 0.35 + ambientRandom() * 0.75,
      scale: 0.55 + ambientRandom() * 0.9,
    }));
    pollenSeeds.forEach((seed, index) => {
      driftDummy.position.set(
        Math.cos(seed.angle) * seed.radius,
        seed.y,
        Math.sin(seed.angle) * seed.radius
      );
      driftDummy.rotation.set(0, seed.angle, 0);
      driftDummy.scale.setScalar(seed.scale);
      driftDummy.updateMatrix();
      pollenMesh.setMatrixAt(index, driftDummy.matrix);
    });
    pollenMesh.instanceMatrix.needsUpdate = true;

    const petalGeo = new THREE.CircleGeometry(0.12, 5);
    petalGeo.scale(1, 0.58, 1);
    const petalMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
    petalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    petalMesh.frustumCulled = false;
    petalMesh.renderOrder = 3;
    petalMesh.visible = !reducedMotion;
    worldRoot.add(petalMesh);
    const petalColors = [PALETTE.pink, "#FFD0DC", "#F7E3B8", PALETTE.cream, "#FF9BB6"];
    const petalSeeds: DriftSeed[] = Array.from({ length: PETAL_COUNT }, (_, index) => {
      petalMesh.setColorAt(index, new THREE.Color(petalColors[index % petalColors.length]));
      return {
        angle: ambientRandom() * Math.PI * 2,
        radius: 2.2 + ambientRandom() * 6.0,
        y: GROUND_Y + 1.5 + ambientRandom() * 3.1,
        phase: ambientRandom() * Math.PI * 2,
        speed: 0.18 + ambientRandom() * 0.26,
        amp: 0.3 + ambientRandom() * 0.55,
        scale: 0.72 + ambientRandom() * 0.65,
      };
    });
    if (petalMesh.instanceColor) petalMesh.instanceColor.needsUpdate = true;
    petalSeeds.forEach((seed, index) => {
      driftDummy.position.set(
        Math.cos(seed.angle) * seed.radius,
        seed.y,
        Math.sin(seed.angle) * seed.radius
      );
      driftDummy.rotation.set(seed.phase, seed.angle, seed.phase * 0.5);
      driftDummy.scale.setScalar(seed.scale);
      driftDummy.updateMatrix();
      petalMesh.setMatrixAt(index, driftDummy.matrix);
    });
    petalMesh.instanceMatrix.needsUpdate = true;

    // --- Cell pads, hover glow & hop-target concentric ripples -----------
    const pads = new Map<Cell, THREE.Group>();
    const hoverRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.045, 10, 36),
      new THREE.MeshBasicMaterial({ color: 0xffe49c, transparent: true, opacity: 0.94 })
    );
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.visible = false;
    boardRoot.add(hoverRing);

    const selectedRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.048, 10, 36),
      new THREE.MeshBasicMaterial({ color: PALETTE.yellow, transparent: true, opacity: 0.95 })
    );
    selectedRing.rotation.x = -Math.PI / 2;
    selectedRing.visible = false;
    boardRoot.add(selectedRing);

    // Concentric valid-hop destination rings (pooled for up to 9 cells)
    const hopDestRingGeo = new THREE.TorusGeometry(0.54, 0.028, 8, 32);
    const hopDestRings: THREE.Mesh[] = Array.from({ length: 9 }, () => {
      const m = new THREE.Mesh(
        hopDestRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffebad,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        })
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      boardRoot.add(m);
      return m;
    });

    const winRings: THREE.Mesh[] = [0, 1, 2].map(
      () =>
        new THREE.Mesh(
          new THREE.TorusGeometry(0.7, 0.052, 10, 36),
          new THREE.MeshBasicMaterial({
            color: PALETTE.yellow,
            transparent: true,
            opacity: 0.88,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
    );
    winRings.forEach((r) => {
      r.rotation.x = -Math.PI / 2;
      r.visible = false;
      boardRoot.add(r);
    });

    const hitMaterial = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    const hitGeometry = new THREE.BoxGeometry(1.5, 0.9, 1.5);
    const hitBoxes: THREE.Mesh[] = [];
    for (let cell = 0; cell < 9; cell++) {
      const [x, , z] = cellWorldPosition(cell);
      const box = new THREE.Mesh(hitGeometry, hitMaterial);
      box.position.set(x, 0.52, z);
      box.userData.cell = cell;
      boardRoot.add(box);
      hitBoxes.push(box);
    }

    const pieceShadowTexture = makeShadowTexture();
    const pieceShadowGeo = new THREE.PlaneGeometry(1.16, 1.16);
    const pieceShadowBaseMat = new THREE.MeshBasicMaterial({
      map: pieceShadowTexture,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });

    const emoteTextures: Record<MicroEmoteKind, THREE.CanvasTexture> = {
      alert: makeEmoteTexture("alert"),
      note: makeEmoteTexture("note"),
      zzz: makeEmoteTexture("zzz"),
      sparkle: makeEmoteTexture("sparkle"),
      heart: makeEmoteTexture("heart"),
      star: makeEmoteTexture("star"),
    };

    let models: Models | null = null;
    let sparkleGeometry: THREE.BufferGeometry | null = null;
    let ghostX: THREE.Group | null = null;
    let ghostO: THREE.Group | null = null;
    const marks = new Map<Cell, MarkEntry>();
    const leaving: LeavingMark[] = [];
    const particles: Particle[] = [];
    const confetti: ConfettiPiece[] = [];
    const instancedSway: InstancedSway[] = [];
    const instancedSwayMeshes: THREE.InstancedMesh[] = [];
    const fairyProps: FairyProp[] = [];
    const lanternGlows: LanternGlow[] = [];
    const butterflies: ButterflyActor[] = [];
    const themeMaterials: THREE.MeshStandardMaterial[] = [];

    let activeLanternGlowBase = 0.38;
    let activeFairyBaseOpacity = 0.44;
    let activeBulbEmissive = 1.15;
    let activePollenScale = 1;
    let activePetalScale = 1;

    const FOLIAGE_KEY: Record<string, keyof ReturnType<typeof getGardenTheme>["foliage"]> = {
      green: "green",
      "green-deep": "greenDeep",
      leaf: "leaf",
      "leaf-light": "leafLight",
      olive: "olive",
      moss: "moss",
    };

    const BLOSSOM_KEY: Record<string, keyof ReturnType<typeof getGardenTheme>["blossoms"]> = {
      "petal-pink": "pink",
      "petal-soft": "soft",
      "petal-daisy": "daisy",
      lavender: "lavender",
      yellow: "yellow",
    };

    const applyAtmosphere = (tDay: TimeOfDay, ssn: Season) => {
      const theme = getGardenTheme(tDay, ssn);
      skyFog.color.set(theme.fog.color);
      skyFog.density = theme.fog.density;

      skyMaterial.uniforms.topColor.value.set(theme.sky.top);
      skyMaterial.uniforms.horizonColor.value.set(theme.sky.horizon);
      skyMaterial.uniforms.groundColor.value.set(theme.sky.ground);
      skyMaterial.uniforms.sunColor.value.set(theme.sky.sun);
      skyMaterial.uniforms.sunStrength.value = theme.sky.sunStrength;
      skyMaterial.uniforms.sunDir.value.set(...theme.lighting.keyPos).normalize();

      renderer.toneMappingExposure = theme.lighting.exposure;
      hemiLight.color.set(theme.lighting.hemiSky);
      hemiLight.groundColor.set(theme.lighting.hemiGround);
      hemiLight.intensity = theme.lighting.hemiIntensity;

      keyLight.color.set(theme.lighting.keyColor);
      keyLight.intensity = theme.lighting.keyIntensity;
      keyLight.position.set(...theme.lighting.keyPos);

      fillLight.color.set(theme.lighting.fillColor);
      fillLight.intensity = theme.lighting.fillIntensity;

      rimLight.color.set(theme.lighting.rimColor);
      rimLight.intensity = theme.lighting.rimIntensity;

      lanternLight1.color.set(theme.lighting.lanternPointColor);
      lanternLight1.intensity = theme.lighting.lanternPointIntensity;
      lanternLight2.color.set(theme.lighting.lanternPointColor);
      lanternLight2.intensity = theme.lighting.lanternPointIntensity;

      (sunHalo.material as THREE.SpriteMaterial).color.set(theme.lighting.haloColor);
      (sunHalo.material as THREE.SpriteMaterial).opacity = theme.lighting.haloOpacity;

      lawnMat.color.set(theme.surfaces.lawnTint);
      patioMat.color.set(theme.surfaces.patioTint);
      patioCurbMat.color.set(theme.surfaces.patioCurb);
      patioSlabMat.color.set(theme.surfaces.patioSlab);

      pollenMat.color.set(theme.particles.pollenColor);
      pollenMat.opacity = theme.particles.pollenOpacity;
      petalMat.opacity = theme.particles.petalOpacity;
      activePollenScale = theme.particles.pollenScale;
      activePetalScale = theme.particles.petalScale;
      activeLanternGlowBase = theme.lighting.lanternGlowBase;
      activeFairyBaseOpacity = theme.lighting.fairyBaseOpacity;
      activeBulbEmissive = theme.lighting.bulbEmissive;

      for (let i = 0; i < PETAL_COUNT; i++) {
        petalMesh.setColorAt(
          i,
          new THREE.Color(theme.particles.petals[i % theme.particles.petals.length])
        );
      }
      if (petalMesh.instanceColor) petalMesh.instanceColor.needsUpdate = true;

      for (const bf of butterflies) {
        bf.group.visible = theme.particles.butterfliesVisible && !reducedMotion;
      }

      for (const lantern of lanternGlows) {
        (lantern.sprite.material as THREE.SpriteMaterial).opacity = activeLanternGlowBase;
      }

      for (const fairy of fairyProps) {
        for (const mat of fairy.materials) {
          mat.emissiveIntensity = activeBulbEmissive;
        }
        for (const glow of fairy.glows) {
          (glow.material as THREE.SpriteMaterial).opacity = activeFairyBaseOpacity;
        }
      }

      for (const mat of themeMaterials) {
        const key = mat.userData.themeMatName as string | undefined;
        if (!key) continue;
        const foliageField = FOLIAGE_KEY[key];
        if (foliageField) {
          mat.color.set(theme.foliage[foliageField]);
          continue;
        }
        const blossomField = BLOSSOM_KEY[key];
        if (blossomField) {
          mat.color.set(theme.blossoms[blossomField]);
          continue;
        }
        if (key === "lantern-core") {
          mat.emissiveIntensity = tDay === "night" ? 2.85 : 1.15;
        }
      }
    };

    applyAtmosphere(atmosphereRef.current.timeOfDay, atmosphereRef.current.season);

    // Hoisted temporaries: zero allocations inside tick().
    const swayMatrix = new THREE.Matrix4();
    const swayQuat = new THREE.Quaternion();
    const swayEuler = new THREE.Euler();
    const swayPos = new THREE.Vector3();
    const swayScaleVec = new THREE.Vector3();
    const tmpBurstPos = new THREE.Vector3();
    const tmpHopPos = new THREE.Vector3();
    const tmpConfettiOffset = new THREE.Vector3();
    const tmpEmoteWorld = new THREE.Vector3();
    const threatProbe: { cell: number } = { cell: -1 };

    let scoreX: ScoreFigurine | null = null;
    let scoreO: ScoreFigurine | null = null;
    let hoveredCell: Cell | null = null;
    let shake: { cell: Cell; at: number } | null = null;
    let lastInvalidSignal = propsRef.current.invalidSignal;
    let lastRestartSignal = propsRef.current.restartSignal;
    let rippleAt = -10;
    let winAt = -10;
    let lastWinKey = "";
    let drawAt = -10;
    let lastDraw = false;
    let lastTurn: Player = propsRef.current.turn;
    let lastMoveAt = performance.now() / 1000;
    let lastSeenMoveCount = propsRef.current.moveCount;
    let prevWinner: Player | null = null;
    let activeHopTracker: { cell: Cell; born: number; duration: number } | null = null;

    const findThreatCell = (board: Board, player: Player, out: { cell: number }): boolean => {
      out.cell = -1;
      for (const line of WIN_LINES) {
        let mine = 0;
        let empty = -1;
        let blocked = false;
        for (const cell of line) {
          if (board[cell] === player) mine++;
          else if (board[cell] === 0) empty = cell;
          else blocked = true;
        }
        if (mine === 2 && empty >= 0 && !blocked) {
          out.cell = empty;
          return true;
        }
      }
      return false;
    };

    const burst = (x: number, y: number, z: number, count: number, color: string, time: number) => {
      if (!sparkleGeometry || reducedMotion) return;
      tmpBurstPos.set(x, y, z);
      let spawned = 0;
      for (const particle of particles) {
        if (particle.active) continue;
        particle.active = true;
        particle.mesh.visible = true;
        particle.mesh.position.copy(tmpBurstPos);
        particle.mesh.scale.setScalar(0.65 + Math.random() * 0.7);
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.4 + Math.random() * 2.6;
        particle.velocity.set(
          Math.cos(angle) * speed,
          2.4 + Math.random() * 3,
          Math.sin(angle) * speed
        );
        particle.spin.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
        particle.born = time;
        particle.life = 0.5 + Math.random() * 0.45;
        (particle.mesh.material as THREE.MeshBasicMaterial).color.set(color);
        if (++spawned >= count) break;
      }
    };

    const burstConfetti = (x: number, y: number, z: number, count: number, time: number) => {
      if (reducedMotion) return;
      tmpBurstPos.set(x, y, z);
      let spawned = 0;
      for (const piece of confetti) {
        if (piece.active) continue;
        piece.active = true;
        piece.mesh.visible = true;
        tmpConfettiOffset.set(
          (Math.random() - 0.5) * 2.2,
          Math.random() * 0.45,
          (Math.random() - 0.5) * 2.2
        );
        piece.mesh.position.copy(tmpBurstPos).add(tmpConfettiOffset);
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.2 + Math.random() * 3.2;
        piece.velocity.set(
          Math.cos(angle) * speed,
          2.6 + Math.random() * 3.4,
          Math.sin(angle) * speed
        );
        piece.spin.set(2 + Math.random() * 6, 2 + Math.random() * 7, (Math.random() - 0.5) * 5);
        piece.born = time;
        piece.life = 1.6 + Math.random() * 1.1;
        piece.phase = Math.random() * Math.PI * 2;
        piece.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        piece.mesh.scale.setScalar(0.75 + Math.random() * 0.7);
        (piece.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
        if (++spawned >= count) break;
      }
    };

    const syncMarks = (board: Board, now: number, lastMove: Move | null) => {
      if (!models) return;
      const removed: Cell[] = [];
      const added: Cell[] = [];
      for (let cell = 0; cell < 9; cell++) {
        const player = board[cell];
        const current = marks.get(cell);
        if (player !== 0 && (!current || current.player !== player)) {
          if (current) {
            marks.delete(cell);
            leaving.push({ group: current.group, shadow: current.shadow, leaveAt: now });
            removed.push(cell);
          }
          added.push(cell);
        } else if (player === 0 && current) {
          marks.delete(cell);
          leaving.push({ group: current.group, shadow: current.shadow, leaveAt: now });
          removed.push(cell);
        }
      }

      const relocatedFrom =
        lastMove?.from !== null && lastMove?.from !== undefined && removed.includes(lastMove.from)
          ? lastMove.from
          : null;
      const pairedTarget = relocatedFrom !== null && added.length === 1 ? added[0] : null;

      for (const cell of added) {
        const player = board[cell];
        if (player === 0) continue;
        const template = player === 1 ? models["mark-x.glb"] : models["mark-o.glb"];
        const group = cloneModel(template);
        const shadow = new THREE.Mesh(pieceShadowGeo, pieceShadowBaseMat.clone());
        shadow.rotation.x = -Math.PI / 2;
        shadow.renderOrder = 1;

        const [x, , z] = cellWorldPosition(cell);
        const from = pairedTarget === cell ? relocatedFrom : null;
        let initX = x;
        let initY = MARK_Y + 2.5;
        let initZ = z;
        if (from !== null) {
          const [fx, , fz] = cellWorldPosition(from);
          initX = fx;
          initY = MARK_Y + 0.45;
          initZ = fz;
          burst(fx, 0.5, fz, 5, PALETTE.yellow, now);
          activeHopTracker = { cell, born: now, duration: reducedMotion ? 0.14 : 0.62 };
          callbacksRef.current.onGameChime?.("hop");
        }
        group.position.set(initX, initY, initZ);
        group.scale.setScalar(0.65);
        group.userData.cell = cell;
        shadow.position.set(initX, MARK_Y + 0.008, initZ);

        boardRoot.add(shadow);
        boardRoot.add(group);
        marks.set(cell, {
          group,
          shadow,
          player,
          spawnAt: now,
          fromCell: from,
          landed: false,
          lift: 0,
          curX: initX,
          curY: initY,
          curZ: initZ,
        });
      }
    };

    const updateCamera = (aspect: number) => {
      let halfH = VIEW_SIZE / 2 / zoom;
      let halfW = halfH * aspect;
      const minHalfW = 5.5 / zoom;
      if (halfW < minHalfW) {
        const fit = minHalfW / halfW;
        halfW = minHalfW;
        halfH *= fit;
      }
      camera.left = -halfW;
      camera.right = halfW;
      camera.top = halfH;
      camera.bottom = -halfH;
      camera.updateProjectionMatrix();
      camera.position.set(
        CAMERA_TARGET.x + CAMERA_DISTANCE * Math.cos(elevation) * Math.sin(azimuth),
        CAMERA_TARGET.y + CAMERA_DISTANCE * Math.sin(elevation),
        CAMERA_TARGET.z + CAMERA_DISTANCE * Math.cos(elevation) * Math.cos(azimuth)
      );
      camera.lookAt(CAMERA_TARGET);
    };

    const resize = () => {
      const width = Math.max(host.clientWidth, 1);
      const height = Math.max(host.clientHeight, 1);
      renderer.setSize(width, height, false);
      updateCamera(width / height);
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const pickCell = (clientX: number, clientY: number): Cell | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitBoxes, false);
      return hits.length > 0 ? (hits[0].object.userData.cell as Cell) : null;
    };

    let dragStart: { x: number; y: number; azimuth: number } | null = null;
    let dragMoved = false;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      dragStart = { x: e.clientX, y: e.clientY, azimuth };
      dragMoved = false;
      renderer.domElement.setPointerCapture(e.pointerId);
      if (isMenu) renderer.domElement.style.cursor = "grabbing";
    };

    const onPointerMove = (e: PointerEvent) => {
      if (dragStart) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        if (Math.hypot(dx, dy) > 7) {
          dragMoved = true;
          azimuth = dragStart.azimuth + (dx / 240) * HALF_PI;
          targetAzimuth = azimuth;
          callbacksRef.current.onBoardDrag?.();
          if (!isMenu && hoveredCell !== null) {
            hoveredCell = null;
            callbacksRef.current.onHoverCell(null);
          }
        }
        return;
      }
      if (isMenu) {
        renderer.domElement.style.cursor = "grab";
        return;
      }
      const cell = pickCell(e.clientX, e.clientY);
      if (cell !== hoveredCell) {
        hoveredCell = cell;
        callbacksRef.current.onHoverCell(cell);
        if (cell !== null) {
          const cur = propsRef.current;
          const validHover =
            cur.canInteract &&
            !cur.winner &&
            !cur.draw &&
            (cur.phase === "place" || cur.phase === "target"
              ? cur.board[cell] === 0
              : cur.board[cell] === cur.turn);
          if (validHover) callbacksRef.current.onGameChime?.("hover");
        }
      }
      renderer.domElement.style.cursor = cell === null ? "grab" : "pointer";
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragStart) return;
      const wasDrag = dragMoved;
      dragStart = null;
      if (renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
      if (wasDrag) {
        if (isMenu) {
          orbitResumeAt = performance.now() / 1000 + 2.4;
          renderer.domElement.style.cursor = "grab";
          return;
        }
        const quarter = Math.round((azimuth - BASE_AZIMUTH) / HALF_PI);
        const angle = ((quarter % 4) + 4) % 4;
        targetAzimuth = BASE_AZIMUTH + quarter * HALF_PI;
        callbacksRef.current.onViewAngleChange(angle);
        return;
      }
      if (scoreX || scoreO) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const targets = [scoreX?.group, scoreO?.group].filter((g): g is THREE.Group =>
          Boolean(g && g.visible)
        );
        const hits = raycaster.intersectObjects(targets, true);
        if (hits.length > 0) {
          let cursor: THREE.Object3D | null = hits[0].object;
          let poked: ScoreFigurine | null = null;
          while (cursor) {
            if (scoreX && cursor === scoreX.group) poked = scoreX;
            else if (scoreO && cursor === scoreO.group) poked = scoreO;
            if (poked) break;
            cursor = cursor.parent;
          }
          if (poked) {
            poked.animator.notify("poke");
            callbacksRef.current.onFigurinePoke?.(poked.side);
            burst(poked.posX, GROUND_Y + 1.38, poked.posZ, 7, PALETTE.yellow, performance.now() / 1000);
            if (isMenu) orbitResumeAt = performance.now() / 1000 + 2.4;
            return;
          }
        }
      }
      if (isMenu) {
        orbitResumeAt = performance.now() / 1000 + 2.4;
        renderer.domElement.style.cursor = "grab";
        return;
      }
      const cell = pickCell(e.clientX, e.clientY);
      if (cell !== null) callbacksRef.current.onCellClick(cell);
      if (e.pointerType !== "mouse" && hoveredCell !== null) {
        hoveredCell = null;
        callbacksRef.current.onHoverCell(null);
      }
    };

    const onPointerLeave = () => {
      if (dragStart || isMenu) return;
      if (hoveredCell !== null) {
        hoveredCell = null;
        callbacksRef.current.onHoverCell(null);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (isMenu) return;
      targetZoom = THREE.MathUtils.clamp(targetZoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.78, 1.55);
    };

    const canvas = renderer.domElement;
    canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    apiRef.current = {
      setViewAngle: (angle: number) => {
        if (!isMenu) targetAzimuth = shortestTarget(targetAzimuth, BASE_AZIMUTH + angle * HALF_PI);
      },
      resetView: () => {
        if (!isMenu) {
          targetAzimuth = shortestTarget(targetAzimuth, BASE_AZIMUTH);
          targetZoom = 1;
        }
      },
      setAtmosphere: (nextTime, nextSeason) => {
        applyAtmosphere(nextTime, nextSeason);
      },
    };

    // --- Load miniature-garden GLB models ---------------------------------
    const loader = new GLTFLoader();
    Promise.all(
      MODEL_FILES.map(async (file) => {
        const gltf = await loader.loadAsync(`/models/${file}`);
        return [file, gltf.scene] as const;
      })
    )
      .then((entries) => {
        if (disposed) return;
        models = Object.fromEntries(entries) as Models;

        const board = cloneModel(models["board.glb"]);
        boardRoot.add(board);

        for (let cell = 0; cell < 9; cell++) {
          const [x, y, z] = cellWorldPosition(cell);
          const pad = cloneModel(models["cell-pad.glb"]);
          pad.position.set(x, y, z);
          boardRoot.add(pad);
          pads.set(cell, pad);
        }

        ghostX = cloneModel(models["mark-x.glb"]);
        ghostO = cloneModel(models["mark-o.glb"]);
        ghostO.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
            if (mat?.name !== "pink") obj.visible = false;
          }
        });
        for (const ghost of [ghostX, ghostO]) {
          setGroupOpacity(ghost, 0.44);
          eachMaterial(ghost, (mat) => {
            mat.depthWrite = false;
            mat.transparent = true;
          });
          ghost.visible = false;
          boardRoot.add(ghost);
        }

        // Scorekeeper mascots: Pip (figurine-x) and Momo (figurine-o)
        const makeScoreFigurine = (
          u: number,
          v: number,
          side: Player,
          modelFile: "figurine-x.glb" | "figurine-o.glb",
          accent: string,
          phase: number
        ): ScoreFigurine => {
          const [x, z] = groundToWorld(u, v);
          const group = cloneModel(models![modelFile]);
          const findPivot = (name: string): THREE.Group | null =>
            (group.getObjectByName(name) as THREE.Group | undefined) ?? null;
          group.position.set(x, GROUND_Y, z);
          group.scale.setScalar(1.04);
          worldRoot.add(group);

          const texture = makeNumberTexture(0, accent);
          const sprite = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
          );
          const spriteBaseY = GROUND_Y + 1.88;
          sprite.position.set(x, spriteBaseY, z);
          sprite.scale.setScalar(0.68);
          worldRoot.add(sprite);

          const emoteSprite = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: emoteTextures.sparkle,
              transparent: true,
              opacity: 0,
              depthWrite: false,
            })
          );
          emoteSprite.visible = false;
          emoteSprite.renderOrder = 4;
          worldRoot.add(emoteSprite);

          const animator = new FigurineAnimator(side);
          if (isMenu) animator.notify("menuWelcome");

          return {
            group,
            sprite,
            texture,
            emoteSprite,
            shown: 0,
            displayed: 0,
            phase,
            spriteBaseY,
            side,
            posX: x,
            posZ: z,
            animator,
            body: findPivot("body"),
            leftArm: findPivot("leftArm"),
            rightArm: findPivot("rightArm"),
            leftFoot: findPivot("leftFoot"),
            rightFoot: findPivot("rightFoot"),
            face: findPivot("faceGroup"),
            eyeLeft: findPivot("eyeLeft"),
            eyeRight: findPivot("eyeRight"),
            topper: findPivot("topper"),
            emoteAnchor: findPivot("emoteAnchor"),
            sibling: null,
            wasThreatened: false,
            wasSelected: false,
            wasRematchHover: false,
            lastEmoteKind: null,
          };
        };

        scoreX = makeScoreFigurine(-3.45, 2.05, 1, "figurine-x.glb", PALETTE.blue, 0);
        scoreO = makeScoreFigurine(3.45, -2.05, 2, "figurine-o.glb", PALETTE.pink, 1.7);
        scoreX.sibling = scoreO;
        scoreO.sibling = scoreX;
        scoreX.animator.onIdleWaveStart = () => {
          if (scoreO?.group.visible) scoreO.animator.notify("siblingWave");
        };
        scoreO.animator.onIdleWaveStart = () => {
          if (scoreX?.group.visible) scoreX.animator.notify("siblingWave");
        };

        // Instanced batching for all garden props across the 3 rings & wings
        const swayAmounts: Partial<Record<PropKind, number>> = {
          flower: 0.075,
          plant: 0.045,
          succulent: 0.028,
          bush: 0.022,
          tree: 0.016,
          "pine-tree": 0.014,
          "grass-tuft": 0.06,
        };
        const instancedKinds: PropKind[] = [
          "flagstone",
          "stone",
          "lantern",
          "lamppost",
          "arch",
          "birdbath",
          "planter",
          "mushrooms",
          "log-pile",
          "trellis",
          "bench",
          "watering-can",
          "fence",
          "plant",
          "succulent",
          "bush",
          "flower",
          "tree",
          "pine-tree",
          "grass-tuft",
        ];

        for (const kind of instancedKinds) {
          const entries = PROP_LAYOUT.filter((entry) => entry.kind === kind);
          const template = models[`${kind}.glb`];
          if (!template || entries.length === 0) continue;
          template.updateMatrixWorld(true);

          const matCache = new Map<THREE.Material, THREE.Material>();
          const clonePropMaterial = (source: THREE.Material): THREE.Material => {
            let cached = matCache.get(source);
            if (!cached) {
              cached = source.clone();
              const surfaces = getSurfaceTextures();
              if (surfaces && cached instanceof THREE.MeshStandardMaterial) {
                if (
                  source.name === "wood" ||
                  source.name === "wood-dark" ||
                  source.name === "wood-light"
                ) {
                  cached.map = surfaces.wood;
                  cached.bumpMap = surfaces.wood;
                  cached.bumpScale = 0.02;
                  cached.needsUpdate = true;
                }
              }
              if (cached instanceof THREE.MeshStandardMaterial && source.name) {
                if (FOLIAGE_KEY[source.name] || BLOSSOM_KEY[source.name] || source.name === "lantern-core") {
                  cached.userData.themeMatName = source.name;
                  themeMaterials.push(cached);
                }
              }
              matCache.set(source, cached);
            }
            return cached;
          };

          const parts: Array<{
            geometry: THREE.BufferGeometry;
            material: THREE.Material;
            matrix: THREE.Matrix4;
          }> = [];
          template.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            const material = Array.isArray(obj.material) ? obj.material[0] : obj.material;
            if (!material) return;
            parts.push({
              geometry: obj.geometry,
              material: clonePropMaterial(material),
              matrix: obj.matrixWorld.clone(),
            });
          });

          const placements = entries.map((entry) => {
            const [x, z] = groundToWorld(entry.u, entry.v);
            const yOffset = kind === "flagstone" ? 0.01 : 0;
            return {
              x,
              yOffset,
              z,
              rotY:
                kind === "fence" ||
                kind === "trellis" ||
                kind === "bench" ||
                kind === "arch" ||
                kind === "planter" ||
                kind === "log-pile" ||
                kind === "lamppost"
                  ? ROT_U + (entry.rot ?? 0)
                  : entry.rot !== undefined
                    ? entry.rot
                    : (entry.u + entry.v) * 0.7,
              scale: entry.s ?? 1,
              phase: entry.u * 0.7 + entry.v * 0.4,
            };
          });

          // Warm glow halos for lanterns, lampposts & archways
          if (kind === "lantern" || kind === "lamppost") {
            const hGlow = kind === "lamppost" ? 1.36 : 0.31;
            const sGlow = kind === "lamppost" ? 1.7 : 1.3;
            for (const pl of placements) {
              const sprite = new THREE.Sprite(
                new THREE.SpriteMaterial({
                  map: sunHaloTex,
                  color: 0xffdf8e,
                  transparent: true,
                  opacity: activeLanternGlowBase,
                  blending: THREE.AdditiveBlending,
                  depthWrite: false,
                })
              );
              const fwd = kind === "lamppost" ? 0.18 * pl.scale : 0;
              sprite.position.set(
                pl.x + Math.sin(pl.rotY) * fwd,
                GROUND_Y + hGlow * pl.scale,
                pl.z + Math.cos(pl.rotY) * fwd
              );
              sprite.scale.setScalar(sGlow * pl.scale);
              worldRoot.add(sprite);
              lanternGlows.push({ sprite, phase: pl.phase });
            }
          } else if (kind === "arch") {
            for (const pl of placements) {
              for (const side of [-1, 1]) {
                const lx = Math.cos(-pl.rotY) * (side * 0.78 * pl.scale);
                const lz = Math.sin(-pl.rotY) * (side * 0.78 * pl.scale);
                const sprite = new THREE.Sprite(
                  new THREE.SpriteMaterial({
                    map: sunHaloTex,
                    color: 0xffdf8e,
                    transparent: true,
                    opacity: activeLanternGlowBase,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                  })
                );
                sprite.position.set(pl.x + lx, GROUND_Y + 1.35 * pl.scale, pl.z + lz);
                sprite.scale.setScalar(1.15 * pl.scale);
                worldRoot.add(sprite);
                lanternGlows.push({ sprite, phase: pl.phase + side });
              }
            }
          }

          const amount = swayAmounts[kind];
          for (const part of parts) {
            const mesh = new THREE.InstancedMesh(part.geometry, part.material, placements.length);
            mesh.castShadow = kind !== "flagstone";
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            placements.forEach((placement, index) => {
              const entryMatrix = new THREE.Matrix4().compose(
                new THREE.Vector3(placement.x, GROUND_Y + placement.yOffset, placement.z),
                new THREE.Quaternion().setFromEuler(new THREE.Euler(0, placement.rotY, 0)),
                new THREE.Vector3().setScalar(placement.scale)
              );
              mesh.setMatrixAt(index, entryMatrix.multiply(part.matrix));
              if (amount) {
                instancedSway.push({
                  mesh,
                  partMatrix: part.matrix,
                  index,
                  x: placement.x,
                  z: placement.z,
                  rotY: placement.rotY,
                  scale: placement.scale,
                  phase: placement.phase,
                  amount,
                });
              }
            });
            mesh.instanceMatrix.needsUpdate = true;
            if (amount && !instancedSwayMeshes.includes(mesh)) instancedSwayMeshes.push(mesh);
            worldRoot.add(mesh);
          }
        }

        // Fairy light strings (warm animated pulse + bokeh halos)
        for (const entry of PROP_LAYOUT) {
          if (entry.kind !== "fairy") continue;
          const template = models["fairy-lights.glb"];
          if (!template) continue;
          const prop = cloneModel(template);
          const [x, z] = groundToWorld(entry.u, entry.v);
          const scale = entry.s ?? 1;
          prop.scale.setScalar(scale);
          prop.position.set(x, GROUND_Y, z);
          prop.rotation.y = ROT_U + (entry.rot ?? 0);
          worldRoot.add(prop);

          const materials: THREE.MeshStandardMaterial[] = [];
          const glows: THREE.Sprite[] = [];
          const bulbMeshes: THREE.Mesh[] = [];
          prop.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            const list = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of list) {
              if (mat.name === "bulb" && mat instanceof THREE.MeshStandardMaterial) {
                if (!materials.includes(mat)) materials.push(mat);
                bulbMeshes.push(obj);
              }
            }
          });
          for (const bulb of bulbMeshes) {
            const glow = new THREE.Sprite(
              new THREE.SpriteMaterial({
                map: sunHaloTex,
                transparent: true,
                opacity: 0.58,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              })
            );
            glow.position.copy(bulb.position).add(new THREE.Vector3(0, 0.02, 0));
            glow.scale.setScalar(0.98);
            prop.add(glow);
            glows.push(glow);
          }
          fairyProps.push({
            group: prop,
            materials,
            glows,
            phase: entry.u * 0.9 + entry.v * 0.4,
          });
        }

        // 3 Ambient garden butterflies fluttering in figure-8 arcs over the flowers
        const butterflyTemplate = models["butterfly.glb"];
        if (butterflyTemplate && !reducedMotion) {
          const butterflyConfigs = [
            { u: -3.8, v: 3.4, rx: 1.5, rz: 1.1, y: GROUND_Y + 1.45, speed: 0.52, phase: 0.4 },
            { u: 3.6, v: -3.2, rx: 1.35, rz: 1.25, y: GROUND_Y + 1.55, speed: 0.44, phase: 2.3 },
            { u: -3.4, v: -3.2, rx: 1.6, rz: 1.0, y: GROUND_Y + 1.35, speed: 0.48, phase: 4.1 },
          ];
          for (const cfg of butterflyConfigs) {
            const [cx, cz] = groundToWorld(cfg.u, cfg.v);
            const b = cloneModel(butterflyTemplate);
            b.scale.setScalar(1.15);
            b.position.set(cx, cfg.y, cz);
            worldRoot.add(b);
            butterflies.push({
              group: b,
              leftWing: (b.getObjectByName("leftWing") as THREE.Group | undefined) ?? null,
              rightWing: (b.getObjectByName("rightWing") as THREE.Group | undefined) ?? null,
              centerX: cx,
              centerZ: cz,
              radiusX: cfg.rx,
              radiusZ: cfg.rz,
              baseY: cfg.y,
              speed: cfg.speed,
              phase: cfg.phase,
              posX: cx,
              posY: cfg.y,
              posZ: cz,
            });
          }
        }

        let firstSparkle: THREE.BufferGeometry | null = null;
        models["sparkle.glb"].traverse((obj) => {
          if (obj instanceof THREE.Mesh && !firstSparkle) firstSparkle = obj.geometry;
        });
        sparkleGeometry = firstSparkle;
        if (sparkleGeometry) {
          const colors = [PALETTE.yellow, PALETTE.white, PALETTE.blue, PALETTE.pink];
          for (let i = 0; i < 72; i++) {
            const mesh = new THREE.Mesh(
              sparkleGeometry,
              new THREE.MeshBasicMaterial({
                color: colors[i % colors.length],
                transparent: true,
                opacity: 1,
                side: THREE.DoubleSide,
              })
            );
            mesh.visible = false;
            boardRoot.add(mesh);
            particles.push({
              mesh,
              velocity: new THREE.Vector3(),
              spin: new THREE.Vector3(),
              born: 0,
              life: 1,
              active: false,
            });
          }
        }

        const confettiGeo = new THREE.CircleGeometry(0.12, 5);
        confettiGeo.scale(1, 0.6, 1);
        const confettiPalette = [
          PALETTE.blue,
          PALETTE.pink,
          PALETTE.yellow,
          PALETTE.cream,
          PALETTE.sage,
          PALETTE.pinkGlow,
        ];
        for (let i = 0; i < CONFETTI_COUNT; i++) {
          const mesh = new THREE.Mesh(
            confettiGeo,
            new THREE.MeshBasicMaterial({
              color: confettiPalette[i % confettiPalette.length],
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 1,
            })
          );
          mesh.visible = false;
          worldRoot.add(mesh);
          confetti.push({
            mesh,
            velocity: new THREE.Vector3(),
            spin: new THREE.Vector3(),
            born: 0,
            life: 1,
            active: false,
            phase: 0,
          });
        }

        syncMarks(propsRef.current.board, performance.now() / 1000, propsRef.current.lastMove);
        applyAtmosphere(atmosphereRef.current.timeOfDay, atmosphereRef.current.season);
      })
      .catch(() => {
        if (!disposed) setLoadError(true);
      });

    // --- Frame loop --------------------------------------------------------
    let lastFrame = performance.now() / 1000;

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = performance.now() / 1000;
      const dt = Math.min(now - lastFrame, 0.05);
      lastFrame = now;

      if (isMenu) {
        if (!reducedMotion) {
          if (!dragStart && now >= orbitResumeAt) {
            azimuth += dt * 0.058;
            targetAzimuth = azimuth;
          }
          elevation = SCENIC_ELEVATION + Math.sin(now * 0.22) * 0.03;
        }
        zoom = SCENIC_ZOOM;
      } else if (!introDone) {
        const t = Math.min(1, Math.max(0, (now - introStartedAt) / 0.7));
        const eased = easeOutCubic(t);
        azimuth = scenicStart + (BASE_AZIMUTH - scenicStart) * eased;
        targetAzimuth = BASE_AZIMUTH + propsRef.current.viewAngle * HALF_PI;
        elevation = SCENIC_ELEVATION + (ELEVATION - SCENIC_ELEVATION) * eased;
        zoom = SCENIC_ZOOM + (1 - SCENIC_ZOOM) * eased;
        targetZoom = 1;
        if (t >= 1) {
          introDone = true;
          azimuth = targetAzimuth;
          elevation = ELEVATION;
          zoom = 1;
        }
      } else {
        if (!dragStart) azimuth += (targetAzimuth - azimuth) * Math.min(1, dt * 8);
        zoom += (targetZoom - zoom) * Math.min(1, dt * 10);
      }
      updateCamera(host.clientWidth / Math.max(host.clientHeight, 1));

      if (!models) return;
      const p = propsRef.current;
      syncMarks(p.board, now, p.lastMove);

      // Turn change: eager anticipation hop
      if (p.turn !== lastTurn) {
        if (!p.winner && !p.draw) {
          const figurine = p.turn === 1 ? scoreX : scoreO;
          figurine?.animator.notify("turnStart");
        }
        lastTurn = p.turn;
      }

      // Move landed
      if (p.moveCount !== lastSeenMoveCount) {
        lastSeenMoveCount = p.moveCount;
        lastMoveAt = now;
        const mover = p.lastMovePlayer === 1 ? scoreX : p.lastMovePlayer === 2 ? scoreO : null;
        const watcher = mover === scoreX ? scoreO : scoreX;
        mover?.animator.notify("ownMove");
        watcher?.animator.notify("opponentMove");
        if (mover) {
          burst(
            mover.posX,
            GROUND_Y + 1.5,
            mover.posZ,
            5,
            mover.side === 1 ? PALETTE.blue : PALETTE.pink,
            now
          );
        }
      }

      // Round outcomes
      if (p.winner && p.winner !== prevWinner) {
        const champ = p.winner === 1 ? scoreX : scoreO;
        const runnerUp = p.winner === 1 ? scoreO : scoreX;
        champ?.animator.notify("victory");
        runnerUp?.animator.notify("defeat");
      } else if (!p.winner && prevWinner) {
        scoreX?.animator.notify("reset");
        scoreO?.animator.notify("reset");
      }
      prevWinner = p.winner;

      if (p.invalidSignal !== lastInvalidSignal) {
        lastInvalidSignal = p.invalidSignal;
        shake = p.invalidCell !== null ? { cell: p.invalidCell, at: now } : null;
      }
      if (p.restartSignal !== lastRestartSignal) {
        lastRestartSignal = p.restartSignal;
        rippleAt = now;
        burst(0, 0.6, 0, 18, PALETTE.yellow, now);
      }
      const winKey = `${p.round}-${p.moveCount}-${p.winner ?? "none"}`;
      if (p.winningLine && winKey !== lastWinKey) {
        lastWinKey = winKey;
        winAt = now;
        burst(0, 0.7, 0, 28, PALETTE.yellow, now);
        burst(0, 0.7, 0, 20, p.winner === 1 ? PALETTE.blue : PALETTE.pink, now);
        burstConfetti(0, 0.7, 0, CONFETTI_COUNT, now);
      }
      if (!p.winningLine) lastWinKey = "";
      if (p.draw && !lastDraw) drawAt = now;
      lastDraw = p.draw;

      // Ambient instanced pollen & petals
      if (!reducedMotion && (pollenMesh.visible || petalMesh.visible)) {
        for (let i = 0; i < POLLEN_COUNT; i++) {
          const seed = pollenSeeds[i];
          const t = now * seed.speed + seed.phase;
          const x =
            Math.cos(seed.angle) * seed.radius +
            Math.sin(t) * seed.amp +
            Math.sin(t * 0.5 + 1) * 0.2;
          const y = seed.y + Math.sin(t * 0.8 + 0.4) * 0.32;
          const z = Math.sin(seed.angle) * seed.radius + Math.cos(t * 0.8) * seed.amp;
          const s = seed.scale * activePollenScale * (0.74 + 0.26 * Math.sin(t * 1.7));
          driftDummy.position.set(x, y, z);
          driftDummy.rotation.set(0, t, 0);
          driftDummy.scale.setScalar(s);
          driftDummy.updateMatrix();
          pollenMesh.setMatrixAt(i, driftDummy.matrix);
        }
        pollenMesh.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < PETAL_COUNT; i++) {
          const seed = petalSeeds[i];
          const t = now * seed.speed + seed.phase;
          const x = Math.cos(seed.angle) * seed.radius + Math.sin(t) * seed.amp * 1.35;
          const y = seed.y + Math.sin(t * 0.9 + 0.8) * 0.42 - ((t * 0.12) % 0.6);
          const z = Math.sin(seed.angle) * seed.radius + Math.cos(t * 0.7) * seed.amp;
          driftDummy.position.set(x, y, z);
          driftDummy.rotation.set(t * 0.7, t * 0.45, t * 1.1);
          driftDummy.scale.setScalar(seed.scale * activePetalScale);
          driftDummy.updateMatrix();
          petalMesh.setMatrixAt(i, driftDummy.matrix);
        }
        petalMesh.instanceMatrix.needsUpdate = true;
      }

      // Figure-8 butterflies
      if (!reducedMotion) {
        for (const bf of butterflies) {
          const t = now * bf.speed + bf.phase;
          const nx = bf.centerX + Math.sin(t) * bf.radiusX;
          const nz = bf.centerZ + Math.sin(t * 2) * bf.radiusZ * 0.55;
          const ny = bf.baseY + Math.sin(t * 2.4) * 0.22;
          const dx = nx - bf.posX;
          const dz = nz - bf.posZ;
          bf.posX = nx;
          bf.posY = ny;
          bf.posZ = nz;
          bf.group.position.set(nx, ny, nz);
          if (Math.abs(dx) + Math.abs(dz) > 0.0002) {
            bf.group.rotation.y = Math.atan2(dx, dz);
          }
          const flap = Math.sin(now * 14 + bf.phase) * 0.78;
          if (bf.leftWing) bf.leftWing.rotation.z = -flap;
          if (bf.rightWing) bf.rightWing.rotation.z = flap;
        }
      }

      // Cell pads
      const rippleElapsed = now - rippleAt;
      for (const [cell, pad] of pads) {
        const [x, , z] = cellWorldPosition(cell);
        const canHover =
          p.canInteract && hoveredCell === cell && p.board[cell] === 0 && !p.winner && !p.draw;
        let lift = canHover ? 0.15 : 0;
        let shakeX = 0;
        if (rippleElapsed >= 0 && rippleElapsed < 1.05) {
          const dist = Math.hypot(x, z);
          const wave = Math.sin(rippleElapsed * 8 - dist * 0.85);
          lift += Math.max(0, wave) * Math.exp(-rippleElapsed * 2.1) * 0.34;
        }
        if (shake && shake.cell === cell) {
          const t = (now - shake.at) / 0.42;
          if (t >= 1) shake = null;
          else shakeX = Math.sin(t * 58) * 0.14 * (1 - t);
          eachMaterial(pad, (mat) => {
            if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
              mat.emissive.set("#FF7A7A");
              mat.emissiveIntensity = (1 - t) * 0.45;
            }
          });
        } else {
          eachMaterial(pad, (mat) => {
            if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
              mat.emissiveIntensity = 0;
            }
          });
        }
        const speed = reducedMotion ? 18 : 14;
        pad.position.x = x + shakeX;
        pad.position.y += (PAD_Y + lift - pad.position.y) * Math.min(1, dt * speed);
        const s = 1 + lift * 0.12;
        pad.scale.set(s, 1, s);
      }

      // Marks: squash-stretch drop, parabolic hop, contact shadow & hop tracking
      const winSet = new Set(p.winningLine ?? []);
      let hopTrackActive = false;
      for (const [cell, entry] of marks) {
        const [x, , z] = cellWorldPosition(cell);
        const age = now - entry.spawnAt;
        const duration = reducedMotion ? 0.14 : entry.fromCell !== null ? 0.62 : 0.56;
        const t = Math.min(1, age / duration);
        const fallEnd = 0.72;
        let px = x;
        let pz = z;
        let py = MARK_Y;
        let scaleXZ = 1;
        let scaleY = 1;
        let spin = 0;
        let tiltX = 0;
        let tiltZ = 0;
        let landedNow = false;

        if (entry.fromCell !== null) {
          const [fx, , fz] = cellWorldPosition(entry.fromCell);
          const eased = easeInOutCubic(t);
          px = THREE.MathUtils.lerp(fx, x, eased);
          pz = THREE.MathUtils.lerp(fz, z, eased);
          const arc = Math.sin(t * Math.PI);
          const hopHeight = reducedMotion ? 0.18 : 1.55;
          py += arc * hopHeight;
          spin = Math.sin(t * Math.PI) * 0.28;
          tiltZ = arc * (reducedMotion ? 0.04 : 0.38) * (x >= fx ? 1 : -1);
          tiltX = arc * (reducedMotion ? 0.03 : 0.22) * (z >= fz ? 1 : -1);
          scaleY *= 1 + arc * (reducedMotion ? 0 : 0.14);
          scaleXZ *= 1 - arc * (reducedMotion ? 0 : 0.06);
          if (t < 1 && activeHopTracker?.cell === cell) {
            hopTrackActive = true;
            tmpHopPos.set(px, py + 0.2, pz);
          }
          if (!entry.landed && t >= 0.9) landedNow = true;
        } else if (t < fallEnd) {
          const f = t / fallEnd;
          const fall = 1 - f * f;
          py += fall * (reducedMotion ? 0.25 : 2.5);
          scaleY *= 1 + fall * (reducedMotion ? 0.05 : 0.28);
          scaleXZ *= 1 - fall * (reducedMotion ? 0.02 : 0.11);
        } else {
          const b = Math.min(1, (t - fallEnd) / (1 - fallEnd));
          const squash = Math.sin(b * Math.PI);
          scaleXZ *= 1 + squash * 0.18;
          scaleY *= 1 - squash * 0.22;
          py += Math.sin(b * Math.PI) * (reducedMotion ? 0 : 0.1);
          if (!entry.landed && t >= 0.74) landedNow = true;
        }

        if (landedNow) {
          entry.landed = true;
          const color = entry.player === 1 ? PALETTE.blue : PALETTE.pink;
          burst(x, 0.45, z, entry.fromCell !== null ? 8 : 6, color, now);
          if (entry.fromCell !== null) {
            const mover = entry.player === 1 ? scoreX : scoreO;
            mover?.animator.notify("hopLand");
            if (activeHopTracker?.cell === cell) activeHopTracker = null;
          }
        }

        const isSelected = p.phase === "target" && p.selected === cell;
        const isWin = winSet.has(cell);
        const isLoser = Boolean(p.winner) && p.winner !== entry.player;

        const targetLift = isSelected && !p.winner ? 0.5 : 0;
        entry.lift += (targetLift - entry.lift) * Math.min(1, dt * 12);
        py += entry.lift;

        if (isLoser) {
          scaleXZ *= 0.93;
          scaleY *= 0.72;
          py -= 0.04;
        } else if (!reducedMotion && t >= 1) {
          if (isSelected) {
            spin = Math.sin(now * 1.5 + cell) * 0.5;
            tiltZ += Math.sin(now * 1.6 + cell) * 0.08;
            scaleXZ *= 1.08;
            scaleY *= 1.08;
            if (Math.random() < dt * 5) {
              burst(x, py + 0.35, z, 1, PALETTE.yellow, now);
            }
          } else if (!isWin && !p.winner) {
            py += Math.sin(now * 2.3 + cell * 0.8) * 0.032;
            tiltZ += Math.sin(now * 1.8 + cell) * 0.04;
          }
        }

        if (isWin && !reducedMotion) {
          const idx = p.winningLine?.indexOf(cell) ?? 0;
          const hop = Math.abs(Math.sin((now - winAt - idx * 0.13) * 5)) * 0.42;
          py += hop;
          spin += Math.sin(now * 4.8 + idx) * 0.14;
          tiltZ += Math.sin(now * 5.2 + idx) * 0.1;
          const pulse = 1.06 + Math.sin(now * 5.5 + idx) * 0.04;
          scaleXZ *= pulse + hop * 0.24;
          scaleY *= 1.02 - hop * 0.1 + Math.sin(now * 5.5 + idx) * 0.03;
        }
        if (shake && shake.cell === cell) {
          const st = (now - shake.at) / 0.42;
          px += Math.sin(st * 58) * 0.12 * (1 - st);
        }

        entry.curX = px;
        entry.curY = py;
        entry.curZ = pz;
        entry.group.position.set(px, py, pz);
        entry.group.scale.set(scaleXZ, scaleY, scaleXZ);
        entry.group.rotation.set(tiltX, spin, tiltZ);

        // Grounded contact shadow tracks piece XZ and fades/shrinks with elevation
        const heightAboveWell = Math.max(0, py - MARK_Y);
        const shadowScale = Math.max(0.45, 1.04 - heightAboveWell * 0.22);
        entry.shadow.position.set(px, MARK_Y + 0.006, pz);
        entry.shadow.scale.setScalar(shadowScale);
        (entry.shadow.material as THREE.MeshBasicMaterial).opacity =
          0.38 * Math.max(0.18, 1 - heightAboveWell * 0.4);

        setEmissive(
          entry.group,
          isWin
            ? p.winner === 1
              ? PALETTE.blue
              : PALETTE.pink
            : isSelected
              ? PALETTE.yellow
              : "#000000",
          isWin ? 0.28 : isSelected ? 0.3 : 0
        );
      }

      // Leaving marks pop away
      for (let i = leaving.length - 1; i >= 0; i--) {
        const item = leaving[i];
        const t = (now - item.leaveAt) / (reducedMotion ? 0.12 : 0.3);
        if (t >= 1) {
          boardRoot.remove(item.group);
          boardRoot.remove(item.shadow);
          item.group.traverse((obj) => {
            if (obj instanceof THREE.Mesh && !Array.isArray(obj.material)) obj.material.dispose();
          });
          (item.shadow.material as THREE.Material).dispose();
          leaving.splice(i, 1);
        } else {
          item.group.position.y += dt * 2.8;
          item.group.scale.setScalar(Math.max(0.01, 1 - t));
          setGroupOpacity(item.group, 1 - t);
          (item.shadow.material as THREE.MeshBasicMaterial).opacity = 0.34 * (1 - t);
        }
      }

      // Sparkle particles
      for (const particle of particles) {
        if (!particle.active) continue;
        const t = (now - particle.born) / particle.life;
        if (t >= 1) {
          particle.active = false;
          particle.mesh.visible = false;
          continue;
        }
        particle.velocity.y -= 7.5 * dt;
        particle.mesh.position.addScaledVector(particle.velocity, dt);
        particle.mesh.rotation.x += particle.spin.x * dt;
        particle.mesh.rotation.y += particle.spin.y * dt;
        particle.mesh.rotation.z += particle.spin.z * dt;
        (particle.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
      }

      // Victory petals / confetti
      for (const piece of confetti) {
        if (!piece.active) continue;
        const t = (now - piece.born) / piece.life;
        if (t >= 1) {
          piece.active = false;
          piece.mesh.visible = false;
          continue;
        }
        piece.velocity.y -= 3.1 * dt;
        piece.velocity.x += Math.sin(now * 4.4 + piece.phase) * 0.7 * dt;
        piece.velocity.z += Math.cos(now * 3.9 + piece.phase) * 0.6 * dt;
        piece.mesh.position.addScaledVector(piece.velocity, dt);
        if (piece.mesh.position.y < 0.18) {
          piece.mesh.position.y = 0.18;
          piece.velocity.y = Math.abs(piece.velocity.y) * 0.22;
          piece.velocity.x *= 0.62;
          piece.velocity.z *= 0.62;
        }
        piece.mesh.rotation.x += piece.spin.x * dt;
        piece.mesh.rotation.y += piece.spin.y * dt;
        piece.mesh.rotation.z += piece.spin.z * dt;
        (piece.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - t) * 2.4);
      }

      // Garden sway, lantern shimmer & fairy lights
      if (!reducedMotion) {
        for (const record of instancedSway) {
          const swayAngle = Math.sin(now * 1.55 + record.phase) * record.amount;
          swayEuler.set(0, record.rotY, swayAngle);
          swayQuat.setFromEuler(swayEuler);
          swayPos.set(record.x, GROUND_Y, record.z);
          swayScaleVec.setScalar(record.scale);
          swayMatrix.compose(swayPos, swayQuat, swayScaleVec);
          record.mesh.setMatrixAt(record.index, swayMatrix.multiply(record.partMatrix));
        }
        for (const mesh of instancedSwayMeshes) mesh.instanceMatrix.needsUpdate = true;
        for (const lantern of lanternGlows) {
          const flicker =
            activeLanternGlowBase +
            Math.sin(now * 3.2 + lantern.phase) * 0.09 +
            Math.sin(now * 7.1 + lantern.phase) * 0.05;
          (lantern.sprite.material as THREE.SpriteMaterial).opacity = Math.min(0.95, flicker);
        }
        for (const fairy of fairyProps) {
          const pulse = 0.5 + Math.sin(now * 2.1 + fairy.phase) * 0.5;
          for (const mat of fairy.materials) {
            mat.emissiveIntensity = activeBulbEmissive * (0.88 + pulse * 0.32);
          }
          for (const glow of fairy.glows) {
            (glow.material as THREE.SpriteMaterial).opacity = Math.min(
              0.95,
              activeFairyBaseOpacity * (0.82 + pulse * 0.36)
            );
          }
          fairy.group.rotation.z = Math.sin(now * 1.15 + fairy.phase) * 0.03;
        }
      }

      // Concentric valid-hop destination ripples when aiming a hop
      const showHopTargets =
        !isMenu &&
        p.canInteract &&
        p.phase === "target" &&
        p.selected !== null &&
        !p.winner &&
        !p.draw;
      for (let cell = 0; cell < 9; cell++) {
        const ring = hopDestRings[cell];
        if (showHopTargets && p.board[cell] === 0 && cell !== hoveredCell) {
          const [hx, , hz] = cellWorldPosition(cell);
          const pulse = reducedMotion ? 0.5 : (now * 1.1 + cell * 0.12) % 1;
          ring.visible = true;
          ring.position.set(hx, 0.415, hz);
          ring.scale.setScalar(0.84 + pulse * 0.28);
          (ring.material as THREE.MeshBasicMaterial).opacity =
            (reducedMotion ? 0.45 : (1 - pulse) * 0.65) * 0.85;
        } else {
          ring.visible = false;
        }
      }

      // Hover & selection & win rings
      if (
        p.canInteract &&
        hoveredCell !== null &&
        !p.winner &&
        !p.draw &&
        (p.board[hoveredCell] === 0 || (p.phase === "select" && p.board[hoveredCell] === p.turn))
      ) {
        const [hx, , hz] = cellWorldPosition(hoveredCell);
        const canPlace =
          p.board[hoveredCell] === 0 &&
          (p.phase === "place" || (p.phase === "target" && p.selected !== null));
        hoverRing.visible = true;
        hoverRing.position.set(hx, 0.43, hz);
        hoverRing.scale.setScalar(reducedMotion ? 1 : 1 + Math.sin(now * 6) * 0.04);
        if (canPlace && ghostX && ghostO) {
          ghostX.visible = p.turn === 1;
          ghostO.visible = p.turn === 2;
          const ghost = p.turn === 1 ? ghostX : ghostO;
          const bob = reducedMotion ? 0 : Math.sin(now * 4) * 0.05;
          ghost.position.set(hx, 0.4 + bob, hz);
          ghost.rotation.z = reducedMotion ? 0 : Math.sin(now * 3) * 0.07;
        } else {
          if (ghostX) ghostX.visible = false;
          if (ghostO) ghostO.visible = false;
        }
      } else {
        hoverRing.visible = false;
        if (ghostX) ghostX.visible = false;
        if (ghostO) ghostO.visible = false;
      }

      if (p.phase === "target" && p.selected !== null) {
        const [sx, , sz] = cellWorldPosition(p.selected);
        selectedRing.visible = true;
        selectedRing.position.set(sx, 0.43, sz);
        (selectedRing.material as THREE.MeshBasicMaterial).color.set(
          p.turn === 1 ? PALETTE.blue : PALETTE.pink
        );
      } else {
        selectedRing.visible = false;
      }

      if (p.winningLine) {
        p.winningLine.forEach((cell, idx) => {
          const [wx, , wz] = cellWorldPosition(cell);
          const ring = winRings[idx];
          ring.position.set(wx, 0.43, wz);
          (ring.material as THREE.MeshBasicMaterial).color.set(
            p.winner === 1 ? PALETTE.blueGlow : PALETTE.pinkGlow
          );
          const pulse = reducedMotion ? 0 : Math.sin(now * 6.5 - idx * 0.7);
          ring.scale.setScalar(1 + pulse * 0.12);
          (ring.material as THREE.MeshBasicMaterial).opacity = reducedMotion
            ? 0.85
            : 0.68 + pulse * 0.25;
          ring.visible = true;
        });
      } else {
        winRings.forEach((r) => (r.visible = false));
      }

      // Draw wobble, win bounce, restart pulse
      const winElapsed = Math.max(0, now - winAt);
      const drawElapsed = Math.max(0, now - drawAt);
      const celebration =
        !reducedMotion && p.winningLine
          ? Math.exp(-winElapsed * 2.4) * Math.sin(winElapsed * 16) * 0.05
          : 0;
      const wobble =
        !reducedMotion && p.draw && drawElapsed < 1.6
          ? Math.exp(-drawElapsed * 2) * Math.sin(drawElapsed * 14) * 0.075
          : 0;
      boardRoot.rotation.z = wobble;
      boardRoot.rotation.x = wobble * 0.6;
      boardRoot.scale.setScalar(
        1 +
          celebration +
          (rippleElapsed < 0.6 ? Math.sin(rippleElapsed * 10) * Math.exp(-rippleElapsed * 4) * 0.025 : 0)
      );

      // Beat state for gentle mascot head-bob & jig eligibility
      const beat = beatRef.current();

      // Scorekeeper mascots: update reactions, idle life, look-at, micro-emotes
      const updateScore = (
        entry: ScoreFigurine | null,
        target: number,
        accent: string,
        visible: boolean
      ) => {
        if (!entry) return;
        const justAppeared = !entry.group.visible && visible;
        entry.group.visible = visible;
        entry.sprite.visible = visible;
        if (!visible) {
          entry.emoteSprite.visible = false;
          return;
        }
        if (justAppeared) {
          entry.animator.notify("menuWelcome");
        }
        const anim = entry.animator;
        const inp = anim.input;
        if (target > entry.shown) {
          anim.notify("score");
          burst(entry.posX, GROUND_Y + 1.5, entry.posZ, 7, accent, now);
        }
        entry.shown = target;
        entry.displayed += (target - entry.displayed) * Math.min(1, dt * 6);
        const displayedInt = Math.round(entry.displayed);
        const currentInt = Number(entry.texture.userData.value ?? -1);
        if (displayedInt !== currentInt) {
          const nextTexture = makeNumberTexture(displayedInt, accent);
          (entry.sprite.material as THREE.SpriteMaterial).map = nextTexture;
          (entry.sprite.material as THREE.SpriteMaterial).needsUpdate = true;
          entry.texture.dispose();
          entry.texture = nextTexture;
        }

        const opponent: Player = entry.side === 1 ? 2 : 1;
        const gameOver = Boolean(p.winner || p.draw);
        inp.reducedMotion = reducedMotion;
        inp.myTurn = !isMenu && !gameOver && p.turn === entry.side;
        inp.selectedByMe = inp.myTurn && p.phase === "target" && p.selected !== null;
        inp.selectedByOpponent =
          !isMenu && !gameOver && !inp.selectedByMe && p.phase === "target" && p.selected !== null;
        const sinceMove = now - lastMoveAt;
        inp.thinking = !gameOver && inp.myTurn ? (sinceMove > 8 ? 1 : sinceMove > 2.5 ? 0.55 : 0) : 0;
        if (inp.selectedByMe && !entry.wasSelected) anim.notify("pieceSelected");
        entry.wasSelected = inp.selectedByMe;

        inp.musicPlaying = beat.active;
        inp.musicBeatPhase = beat.phase;
        inp.musicPulse = beat.pulse;
        inp.idleEnabled = isMenu || (!gameOver && !inp.selectedByMe && sinceMove > 2.5);

        // Relative yaw to sibling figurine for friendly idle waves
        if (entry.sibling && entry.sibling.group.visible) {
          const sdx = entry.sibling.posX - entry.posX;
          const sdz = entry.sibling.posZ - entry.posZ;
          let sibYaw = Math.atan2(sdx, sdz) - azimuth;
          while (sibYaw > Math.PI) sibYaw -= Math.PI * 2;
          while (sibYaw < -Math.PI) sibYaw += Math.PI * 2;
          inp.siblingYaw = THREE.MathUtils.clamp(sibYaw, -0.85, 0.85);
        }

        // Nearest butterfly look-at target for butterfly idle emote
        if (butterflies.length > 0) {
          const bf = butterflies[entry.side === 1 ? 0 : 1] ?? butterflies[0];
          const bdx = bf.posX - entry.posX;
          const bdz = bf.posZ - entry.posZ;
          let bYaw = Math.atan2(bdx, bdz) - azimuth;
          while (bYaw > Math.PI) bYaw -= Math.PI * 2;
          while (bYaw < -Math.PI) bYaw += Math.PI * 2;
          inp.butterflyActive = true;
          inp.butterflyYaw = THREE.MathUtils.clamp(bYaw, -0.7, 0.7);
          inp.butterflyPitch = 0.28;
        } else {
          inp.butterflyActive = false;
        }

        // Threat detection: reserve panic "!" strictly for the side facing an immediate winning threat on its turn
        const threatenedNow = !gameOver && findThreatCell(p.board, opponent, threatProbe);
        const threatCell = threatProbe.cell;
        const immediateThreat = threatenedNow && p.turn === entry.side;
        const threateningNow = !gameOver && findThreatCell(p.board, entry.side, threatProbe);
        inp.threatened = immediateThreat;
        inp.threatening = threateningNow;
        if (immediateThreat && !entry.wasThreatened) {
          burst(entry.posX, GROUND_Y + 1.6, entry.posZ, 6, PALETTE.yellow, now);
          callbacksRef.current.onGameChime?.("threat");
        }
        if (!threatenedNow && entry.wasThreatened && !gameOver && p.lastMovePlayer === entry.side) {
          anim.notify("threatBlocked");
          entry.sibling?.animator.notify("opponentBlocked");
          burst(entry.posX, GROUND_Y + 1.5, entry.posZ, 8, accent, now);
          callbacksRef.current.onGameChime?.("blocked");
        }
        entry.wasThreatened = immediateThreat;

        const rematchHoverNow = Boolean(propsRef.current.rematchHover);
        if (rematchHoverNow && !entry.wasRematchHover) anim.notify("rematchHoverStart");
        else if (!rematchHoverNow && entry.wasRematchHover) anim.notify("rematchHoverEnd");
        entry.wasRematchHover = rematchHoverNow;

        // LookAt: mid-air hopping piece > danger square > hovered cell > last move
        let lookTx = 0;
        let lookTz = 0;
        let lookTy = 0.45;
        let hasLook = false;
        if (hopTrackActive) {
          lookTx = tmpHopPos.x;
          lookTy = tmpHopPos.y;
          lookTz = tmpHopPos.z;
          hasLook = true;
        } else if (threatenedNow && threatCell >= 0) {
          const [cx, , cz] = cellWorldPosition(threatCell as Cell);
          lookTx = cx;
          lookTz = cz;
          hasLook = true;
        } else if (!isMenu && hoveredCell !== null) {
          const [cx, , cz] = cellWorldPosition(hoveredCell);
          lookTx = cx;
          lookTz = cz;
          hasLook = true;
        } else if (!isMenu && p.lastMove && now - lastMoveAt < 1.4) {
          const [cx, , cz] = cellWorldPosition(p.lastMove.to);
          lookTx = cx;
          lookTz = cz;
          lookTy = 0.9;
          hasLook = true;
        }
        inp.lookActive = hasLook;
        if (hasLook) {
          const dx = lookTx - entry.posX;
          const dz = lookTz - entry.posZ;
          const worldYaw = Math.atan2(dx, dz);
          let relYaw = worldYaw - azimuth;
          while (relYaw > Math.PI) relYaw -= Math.PI * 2;
          while (relYaw < -Math.PI) relYaw += Math.PI * 2;
          inp.lookYawTarget = THREE.MathUtils.clamp(relYaw, -0.68, 0.68);
          const dist = Math.max(0.001, Math.hypot(dx, dz));
          inp.lookPitchTarget = THREE.MathUtils.clamp(
            Math.atan2(GROUND_Y + 1.5 - lookTy, dist),
            -0.32,
            0.45
          );
        }

        const pose = anim.update(dt);
        const base = 1.04;
        const yawWorld = azimuth + pose.spin;
        const fwdX = Math.sin(yawWorld) * pose.forwardZ;
        const fwdZ = Math.cos(yawWorld) * pose.forwardZ;

        entry.group.position.set(entry.posX + fwdX, GROUND_Y + pose.hopY, entry.posZ + fwdZ);
        entry.group.scale.set(
          base * pose.rootScaleXZ,
          base * pose.rootScaleY,
          base * pose.rootScaleXZ
        );
        entry.group.rotation.set(0, yawWorld, 0);

        if (entry.body) {
          entry.body.rotation.set(pose.bodyPitch, pose.bodyYaw, pose.bodyRoll);
          entry.body.scale.set(pose.bodyScaleXZ, pose.bodyScaleY, pose.bodyScaleXZ);
        }
        if (entry.leftArm) {
          entry.leftArm.rotation.z = pose.armLeftZ;
          entry.leftArm.rotation.x = pose.armLeftPitch;
        }
        if (entry.rightArm) {
          entry.rightArm.rotation.z = pose.armRightZ;
          entry.rightArm.rotation.x = pose.armRightPitch;
        }
        if (entry.leftFoot) {
          entry.leftFoot.position.y = 0.085 + pose.footLeftY;
          entry.leftFoot.rotation.x = pose.footLeftPitch;
        }
        if (entry.rightFoot) {
          entry.rightFoot.position.y = 0.085 + pose.footRightY;
          entry.rightFoot.rotation.x = pose.footRightPitch;
        }
        if (entry.face) entry.face.rotation.set(pose.facePitch, pose.faceYaw, 0);
        if (entry.eyeLeft) entry.eyeLeft.scale.set(pose.eyeScaleX, pose.eyeScaleY, 1);
        if (entry.eyeRight) entry.eyeRight.scale.set(pose.eyeScaleX, pose.eyeScaleY, 1);
        if (entry.topper) entry.topper.rotation.set(pose.topperPitch, 0, pose.topperRoll);

        entry.sprite.position.set(
          entry.posX + fwdX,
          entry.spriteBaseY + pose.hopY * 1.15,
          entry.posZ + fwdZ
        );
        entry.sprite.scale.setScalar(0.68);

        // Micro-emote billboard pop above mascot
        const em = pose.emote;
        if (em.active && em.kind) {
          if (entry.lastEmoteKind !== em.kind) {
            entry.lastEmoteKind = em.kind;
            (entry.emoteSprite.material as THREE.SpriteMaterial).map = emoteTextures[em.kind];
            (entry.emoteSprite.material as THREE.SpriteMaterial).needsUpdate = true;
          }
          const progress = Math.min(1, em.age / Math.max(0.2, em.duration));
          const popScale =
            progress < 0.18
              ? 0.55 + 0.45 * easeOutBack(progress / 0.18)
              : progress > 0.78
                ? 1 - (progress - 0.78) * 0.6
                : 1;
          const alpha = progress < 0.1 ? progress / 0.1 : progress > 0.75 ? (1 - progress) / 0.25 : 1;
          if (entry.emoteAnchor) {
            entry.emoteAnchor.getWorldPosition(tmpEmoteWorld);
          } else {
            tmpEmoteWorld.set(entry.posX, GROUND_Y + 1.65, entry.posZ);
          }
          entry.emoteSprite.visible = true;
          entry.emoteSprite.position.set(
            tmpEmoteWorld.x + 0.38,
            tmpEmoteWorld.y + 0.12 + progress * 0.16,
            tmpEmoteWorld.z
          );
          entry.emoteSprite.scale.setScalar(0.64 * popScale);
          (entry.emoteSprite.material as THREE.SpriteMaterial).opacity = Math.max(0, Math.min(1, alpha));
        } else {
          entry.emoteSprite.visible = false;
        }
      };

      updateScore(scoreX, p.score.x, PALETTE.blue, propsRef.current.showFigurineX !== false);
      updateScore(scoreO, p.score.o, PALETTE.pink, propsRef.current.showFigurineO !== false);

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("wheel", onWheel);
      apiRef.current = null;
      hitGeometry.dispose();
      hitMaterial.dispose();
      lawn.geometry.dispose();
      lawnMat.dispose();
      grassTexture.dispose();
      skyGeometry.dispose();
      skyMaterial.dispose();
      patioSlab.geometry.dispose();
      patioSlabMat.dispose();
      patioCurb.geometry.dispose();
      patioCurbMat.dispose();
      patio.geometry.dispose();
      patioMat.dispose();
      patioTexture.dispose();
      for (const ring of [hoverRing, selectedRing, ...winRings, ...hopDestRings]) {
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
      }
      pollenGeo.dispose();
      pollenMat.dispose();
      petalGeo.dispose();
      petalMat.dispose();
      pieceShadowGeo.dispose();
      pieceShadowBaseMat.dispose();
      pieceShadowTexture.dispose();
      Object.values(emoteTextures).forEach((tex) => tex.dispose());
      particles.forEach((pt) => (pt.mesh.material as THREE.Material).dispose());
      confetti.forEach((piece) => (piece.mesh.material as THREE.Material).dispose());
      scoreX?.texture.dispose();
      scoreO?.texture.dispose();
      (scoreX?.emoteSprite.material as THREE.Material | undefined)?.dispose();
      (scoreO?.emoteSprite.material as THREE.Material | undefined)?.dispose();
      sunHaloTex.dispose();
      (sunHalo.material as THREE.Material).dispose();
      renderer.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };
  }, []);

  useEffect(() => {
    apiRef.current?.setViewAngle(props.viewAngle);
  }, [props.viewAngle]);

  useEffect(() => {
    if (props.resetViewSignal) apiRef.current?.resetView();
  }, [props.resetViewSignal]);

  useEffect(() => {
    apiRef.current?.setAtmosphere(timeOfDay, season);
  }, [timeOfDay, season]);

  return (
    <div
      className={`board-host${props.variant === "menu" ? " board-host--menu" : ""}`}
      ref={hostRef}
      data-figurine-x={props.showFigurineX !== false}
      data-figurine-o={props.showFigurineO !== false}
    >
      {loadError && (
        <div className="board-error" role="alert">
          Could not load the 3D garden models. Refresh to try again.
        </div>
      )}
    </div>
  );
}
