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
import { FigurineAnimator } from "@/lib/figurine-animator";
import {
  GROUND_Y,
  MARK_Y,
  MODEL_FILES,
  PAD_Y,
  PALETTE,
  VIEW_SIZE,
  cellWorldPosition,
} from "@/lib/scene-config";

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
  /** "menu" gives a full-bleed cinematic orbit; "play" starts with a 700ms camera push-in. */
  variant?: "play" | "menu";
  onCellClick: (cell: Cell) => void;
  onHoverCell: (cell: Cell | null) => void;
  onViewAngleChange: (angle: number) => void;
  /** Fired when a figurine is poked (raycast click), with its side. */
  onFigurinePoke?: (player: Player) => void;
  /** True while the pointer rests on the Rematch / Play again button. */
  rematchHover?: boolean;
}

type MarkEntry = {
  group: THREE.Group;
  player: Player;
  spawnAt: number;
  fromCell: Cell | null;
  landed: boolean;
  lift: number;
};

type LeavingMark = { group: THREE.Group; leaveAt: number };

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

type LandingRing = {
  mesh: THREE.Mesh;
  born: number;
  active: boolean;
};

type Models = Record<string, THREE.Group>;

type ScoreFigurine = {
  group: THREE.Group;
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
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
  face: THREE.Group | null;
  eyeLeft: THREE.Group | null;
  eyeRight: THREE.Group | null;
  topper: THREE.Group | null;
  sibling: ScoreFigurine | null;
  wasThreatened: boolean;
  wasSelected: boolean;
  wasRematchHover: boolean;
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

type PropKind = "plant" | "succulent" | "bush" | "flower" | "stone" | "fence" | "fairy";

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
const SCENIC_ELEVATION = (50 * Math.PI) / 180;
const SCENIC_AZIMUTH_OFFSET = -0.55;
const SCENIC_ZOOM = 0.86;
const BASE_AZIMUTH = Math.PI / 4;
const CAMERA_DISTANCE = 30;
const CAMERA_TARGET = new THREE.Vector3(0, -0.2, 0);
const HALF_PI = Math.PI / 2;
const ROT_U = Math.PI / 4;
const POLLEN_COUNT = 26;
const PETAL_COUNT = 14;
const CONFETTI_COUNT = 42;

/** Ground-plane screen coordinates (u = right, v = away from camera) → world x/z. */
function groundToWorld(u: number, v: number): [number, number] {
  const k = Math.SQRT1_2;
  return [(u - v) * k, (-u - v) * k];
}

/** Deterministic pseudo-random sequence so ambient layout stays stable. */
function makeRandom(seed: number) {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Curated garden layout in default-view ground coordinates. */
const PROP_LAYOUT: PropEntry[] = [
  // Low wooden fences framing the back of the garden
  { kind: "fence", u: -4.35, v: 4.78, rot: 0.05 },
  { kind: "fence", u: -2.16, v: 5.02, rot: 0.02 },
  { kind: "fence", u: 2.16, v: 5.02, rot: -0.02 },
  { kind: "fence", u: 4.35, v: 4.78, rot: -0.05 },
  { kind: "fence", u: -4.7, v: -4.3, rot: 0.85, s: 0.92 },
  { kind: "fence", u: 4.7, v: -4.3, rot: -0.85, s: 0.92 },
  // Fairy light strings
  { kind: "fairy", u: 0, v: 4.42, rot: 0, s: 1.05 },
  { kind: "fairy", u: -4.3, v: 3.75, rot: -0.5, s: 0.82 },
  { kind: "fairy", u: 4.3, v: 3.75, rot: 0.5, s: 0.82 },

  // Potted succulents
  { kind: "succulent", u: 3.3, v: 3.3, s: 1.22 },
  { kind: "succulent", u: -3.3, v: -3.3, s: 1.22 },
  { kind: "succulent", u: -5.35, v: 2.95, s: 0.88 },
  { kind: "succulent", u: 5.35, v: 2.95, s: 0.88 },
  // Leafy potted plants
  { kind: "plant", u: -4.3, v: 1.3, s: 1.04 },
  { kind: "plant", u: 4.3, v: -1.3, s: 1.04 },
  { kind: "plant", u: -5.6, v: 0.3, s: 1.22 },
  { kind: "plant", u: 5.6, v: -0.3, s: 1.22 },
  { kind: "plant", u: 5.95, v: 1.55, s: 1.12 },
  { kind: "plant", u: -5.95, v: -1.55, s: 1.12 },
  // Rounded bushes
  { kind: "bush", u: -4.95, v: 3.55, s: 0.92 },
  { kind: "bush", u: 4.95, v: 3.55, s: 0.92 },
  { kind: "bush", u: -4.95, v: -3.55, s: 0.92 },
  { kind: "bush", u: 4.95, v: -3.55, s: 0.92 },
  { kind: "bush", u: -3.75, v: 4.55, s: 0.78 },
  { kind: "bush", u: 3.75, v: 4.55, s: 0.78 },
  { kind: "bush", u: -6.35, v: 2.5, s: 1.12 },
  { kind: "bush", u: 6.35, v: 2.5, s: 1.12 },
  { kind: "bush", u: -6.35, v: -2.5, s: 1.12 },
  { kind: "bush", u: 6.35, v: -2.5, s: 1.12 },
  { kind: "bush", u: -1.9, v: 6.0, s: 1.05 },
  { kind: "bush", u: 1.9, v: 6.0, s: 1.05 },
  // Tiny pink flowers
  { kind: "flower", u: -4.1, v: 4.2, s: 1.0 },
  { kind: "flower", u: -4.35, v: 2.15, s: 0.95 },
  { kind: "flower", u: -2.1, v: 4.4, s: 0.9 },
  { kind: "flower", u: -1.9, v: 3.86, s: 0.8 },
  { kind: "flower", u: 4.1, v: 4.2, s: 1.0 },
  { kind: "flower", u: 4.35, v: 2.15, s: 0.95 },
  { kind: "flower", u: 2.1, v: 4.4, s: 0.9 },
  { kind: "flower", u: 1.9, v: 3.86, s: 0.8 },
  { kind: "flower", u: -4.1, v: -4.2, s: 1.0 },
  { kind: "flower", u: -4.35, v: -2.15, s: 0.95 },
  { kind: "flower", u: -2.1, v: -4.4, s: 0.9 },
  { kind: "flower", u: -2.25, v: -3.85, s: 0.8 },
  { kind: "flower", u: 4.1, v: -4.2, s: 1.0 },
  { kind: "flower", u: 4.35, v: -2.15, s: 0.95 },
  { kind: "flower", u: 2.1, v: -4.4, s: 0.9 },
  { kind: "flower", u: 2.25, v: -3.85, s: 0.8 },
  { kind: "flower", u: -1.0, v: 4.88, s: 0.85 },
  { kind: "flower", u: 1.0, v: 4.88, s: 0.85 },
  { kind: "flower", u: -5.65, v: 2.5, s: 1.0 },
  { kind: "flower", u: 5.65, v: -2.5, s: 1.0 },
  { kind: "flower", u: -5.65, v: -1.2, s: 0.95 },
  { kind: "flower", u: 5.65, v: 1.2, s: 0.95 },
  { kind: "flower", u: -2.75, v: 5.72, s: 1.0 },
  { kind: "flower", u: 2.75, v: 5.72, s: 1.0 },
  { kind: "flower", u: -5.4, v: -4.1, s: 0.95 },
  { kind: "flower", u: 5.4, v: -4.1, s: 0.95 },
  // Smooth garden stones
  { kind: "stone", u: 2.75, v: 3.98, s: 0.9 },
  { kind: "stone", u: -2.75, v: -3.98, s: 0.9 },
  { kind: "stone", u: 5.2, v: 0.6, s: 0.9 },
  { kind: "stone", u: -5.2, v: -0.6, s: 0.9 },
  { kind: "stone", u: -1.45, v: 4.52, s: 0.78 },
  { kind: "stone", u: 1.45, v: -4.52, s: 0.78 },
  { kind: "stone", u: 2.3, v: 5.65, s: 1.0 },
  { kind: "stone", u: -2.3, v: -5.65, s: 1.0 },
  { kind: "stone", u: 5.75, v: 3.1, s: 1.0 },
  { kind: "stone", u: -5.75, v: -3.1, s: 1.0 },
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
            color: new THREE.Color(PALETTE.blue),
            roughness: 0.1,
            metalness: 0.08,
            clearcoat: 1,
            clearcoatRoughness: 0.06,
          });
          physical.userData.baseOpacity = physical.opacity;
          physical.userData.baseColor = physical.color.clone();
          physical.userData.baseEmissiveIntensity = 0;
          cached = physical;
        } else if (mat.name === "pink") {
          const physical = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(PALETTE.pink),
            roughness: 0.32,
            metalness: 0,
            clearcoat: 0.55,
            clearcoatRoughness: 0.28,
            sheen: 0.6,
            sheenRoughness: 0.5,
            sheenColor: new THREE.Color(0xffc0cf),
          });
          physical.userData.baseOpacity = physical.opacity;
          physical.userData.baseColor = physical.color.clone();
          physical.userData.baseEmissiveIntensity = 0;
          cached = physical;
        } else if (mat instanceof THREE.MeshStandardMaterial) {
          // Procedural PBR grain for the ceramic board and walnut timber.
          const standard = cached as THREE.MeshStandardMaterial;
          const surfaces = getSurfaceTextures();
          if (surfaces && (mat.name === "ivory" || mat.name === "ivory-shade" || mat.name === "pad")) {
            standard.map = surfaces.ivory;
            standard.roughnessMap = surfaces.ivory;
            standard.bumpMap = surfaces.ivory;
            standard.bumpScale = 0.015;
            standard.needsUpdate = true;
          } else if (surfaces && (mat.name === "wood" || mat.name === "wood-dark" || mat.name === "wood-light")) {
            standard.map = surfaces.wood;
            standard.bumpMap = surfaces.wood;
            standard.bumpScale = 0.02;
            standard.needsUpdate = true;
          }
          if (mat.name === "brass") {
            standard.metalness = 0.85;
            standard.roughness = 0.25;
          } else if (mat.name === "brass-light") {
            standard.metalness = 0.8;
            standard.roughness = 0.22;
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

function makeNumberTexture(value: number, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.save();
    ctx.shadowColor = "rgba(58, 40, 28, 0.24)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(128, 122, 94, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(128, 122, 94, 0, Math.PI * 2);
    ctx.fill();
    const grad = ctx.createLinearGradient(0, 40, 0, 210);
    grad.addColorStop(0, accent);
    grad.addColorStop(1, accent);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(128, 122, 82, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
    ctx.beginPath();
    ctx.ellipse(112, 86, 52, 28, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "700 116px Fredoka, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(value), 128, 132);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.value = value;
  return texture;
}

/** Seeded canvas texture helper: warm stoneware speckle for ivory ceramic. */
function makeIvoryTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 256);
    const rand = makeRandom(9182);
    for (let i = 0; i < 1100; i++) {
      const a = 0.03 + rand() * 0.09;
      ctx.fillStyle = rand() > 0.5 ? `rgba(166, 134, 92, ${a})` : `rgba(255, 252, 244, ${a + 0.04})`;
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

/** Warm walnut grain: near-white base so material colour carries the tone. */
function makeWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 256);
    const rand = makeRandom(4417);
    for (let i = 0; i < 46; i++) {
      const y = rand() * 256;
      const amp = 2 + rand() * 5;
      const dark = rand() > 0.42;
      ctx.strokeStyle = dark ? `rgba(84, 52, 30, ${0.05 + rand() * 0.12})` : `rgba(255, 240, 214, ${0.06 + rand() * 0.1})`;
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

/** Sunlit lawn: sage-to-olive radial falloff with fine blade speckle. */
function makeGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 40, 256, 256, 256);
    grad.addColorStop(0, "#B9D9A8");
    grad.addColorStop(0.55, "#A9CE9B");
    grad.addColorStop(1, "#8DBB82");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    const rand = makeRandom(7311);
    for (let i = 0; i < 5200; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const light = rand() > 0.52;
      ctx.strokeStyle = light ? `rgba(214, 240, 190, ${0.12 + rand() * 0.22})` : `rgba(96, 140, 84, ${0.1 + rand() * 0.2})`;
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

/** Flagstone patio: warm-grey bevelled cobbles over mossy gaps. */
function makeStoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#6B7C54";
    ctx.fillRect(0, 0, 512, 512);
    const rand = makeRandom(2059);
    const tones = ["#BFB49E", "#B0A487", "#CBC1AB", "#A99C82", "#BCAF97", "#BEB296"];
    for (let i = 0; i < 150; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const rx = 26 + rand() * 30;
      const ry = rx * (0.62 + rand() * 0.3);
      const rot = rand() * Math.PI;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 252, 240, 0.18)";
      ctx.beginPath();
      ctx.ellipse(-rx * 0.22, -ry * 0.34, rx * 0.52, ry * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 700; i++) {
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
    grad.addColorStop(0.3, "rgba(255, 214, 120, 0.62)");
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
  const apiRef = useRef<{ setViewAngle: (angle: number) => void } | null>(null);
  const [loadError, setLoadError] = useState(false);

  const { onCellClick, onHoverCell, onViewAngleChange, onFigurinePoke } = props;
  const callbacksRef = useRef({ onCellClick, onHoverCell, onViewAngleChange, onFigurinePoke });

  useEffect(() => {
    propsRef.current = props;
    callbacksRef.current = { onCellClick, onHoverCell, onViewAngleChange, onFigurinePoke };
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
    const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 120);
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
    // PCFSoftShadowMap was removed in three r188; PCF + radius is the soft path.
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "board-canvas";
    renderer.domElement.setAttribute("aria-label", "3D garden game board");
    host.appendChild(renderer.domElement);

    // Golden-hour atmosphere: exp² haze matched to a gradient sky dome so
    // the horizon melts away instead of cutting against a flat field.
    scene.fog = new THREE.FogExp2(0xeae5c2, 0.011);
    const skyGeometry = new THREE.SphereGeometry(58, 32, 20);
    const skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0xcfe7ef) },
        horizonColor: { value: new THREE.Color(0xeae5c2) },
        groundColor: { value: new THREE.Color(0xb7c99b) },
        sunColor: { value: new THREE.Color(0xfff0d4) },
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
        uniform vec3 sunDir;
        varying vec3 vWorldDirection;
        void main() {
          vec3 dir = normalize(vWorldDirection);
          float h = dir.y;
          vec3 col = h > 0.0
            ? mix(horizonColor, topColor, pow(h, 0.65))
            : mix(horizonColor, groundColor, pow(-h, 0.7));
          float sun = pow(max(dot(dir, sunDir), 0.0), 8.0);
          col += sunColor * sun * 0.35;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeometry, skyMaterial);
    skyDome.renderOrder = -1;
    scene.add(skyDome);

    // 3-point golden-hour rig: warm key, sky/ground hemisphere, warm rim.
    scene.add(new THREE.HemisphereLight(0xd6eeff, 0x7d9b62, 0.92));
    const keyLight = new THREE.DirectionalLight(0xfff0d4, 2.2);
    keyLight.position.set(6.5, 14, 7.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(compactDevice ? 1024 : 2048, compactDevice ? 1024 : 2048);
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 9;
    keyLight.shadow.camera.bottom = -9;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 40;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.03;
    keyLight.shadow.radius = 4;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd6eeff, 0.5);
    fillLight.position.set(-8, 9, -6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffe3b3, 0.45);
    rimLight.position.set(-2, 7, -10);
    scene.add(rimLight);

    const worldRoot = new THREE.Group();
    const boardRoot = new THREE.Group();
    worldRoot.add(boardRoot);
    scene.add(worldRoot);

    // --- Lush miniature lawn ------------------------------------------------
    const grassTexture = makeGrassTexture();
    const lawnMat = new THREE.MeshStandardMaterial({ map: grassTexture, color: 0xffffff, roughness: 0.95 });
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(16, 15.6, 0.5, 72), lawnMat);
    lawn.position.y = GROUND_Y - 0.25;
    lawn.receiveShadow = true;
    worldRoot.add(lawn);

    const lawnRimMat = new THREE.MeshStandardMaterial({ color: PALETTE.grassDeep, roughness: 0.96 });
    const lawnRim = new THREE.Mesh(new THREE.CylinderGeometry(16.15, 15.75, 0.22, 72), lawnRimMat);
    lawnRim.position.y = GROUND_Y - 0.58;
    lawnRim.receiveShadow = true;
    worldRoot.add(lawnRim);

    const patchMaterials: THREE.MeshStandardMaterial[] = [];
    const patchGeometry = new THREE.CircleGeometry(1, 44);
    const patches: [number, number, number, number, string][] = [
      [-9.5, -8.5, 5.6, 3.6, PALETTE.grassLight],
      [9.0, 4.5, 5.2, 3.4, PALETTE.grassLight],
      [8.0, -8.0, 4.6, 3.2, PALETTE.grassDeep],
      [-7.0, 7.5, 4.8, 3.2, PALETTE.grassDeep],
      [0.5, 10.0, 6.4, 2.8, PALETTE.grassLight],
      [1.0, -10.5, 6.0, 2.8, PALETTE.grassDeep],
    ];
    for (const [u, v, rx, rz, color] of patches) {
      const [x, z] = groundToWorld(u, v);
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.95, transparent: true, opacity: 0.85 });
      patchMaterials.push(mat);
      const patch = new THREE.Mesh(patchGeometry, mat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(x, GROUND_Y + 0.004, z);
      patch.scale.set(rx, rz, 1);
      patch.receiveShadow = true;
      worldRoot.add(patch);
    }

    // --- Flagstone patio grounding the board in the miniature courtyard ---
    const patioTexture = makeStoneTexture();
    const patioSlabMat = new THREE.MeshStandardMaterial({ color: 0xb7ab93, roughness: 0.92 });
    const patioSlab = new THREE.Mesh(new THREE.CylinderGeometry(5.08, 5.3, 0.11, 56), patioSlabMat);
    patioSlab.position.y = GROUND_Y + 0.005;
    patioSlab.receiveShadow = true;
    worldRoot.add(patioSlab);
    const patioMat = new THREE.MeshStandardMaterial({
      map: patioTexture,
      bumpMap: patioTexture,
      bumpScale: 0.03,
      roughness: 0.9,
    });
    const patio = new THREE.Mesh(new THREE.CircleGeometry(5.06, 56), patioMat);
    patio.rotation.x = -Math.PI / 2;
    patio.position.y = GROUND_Y + 0.062;
    patio.receiveShadow = true;
    worldRoot.add(patio);

    // --- Ambient pollen & petals (low-count instanced drift) ----------------
    const ambientRandom = makeRandom(73129);
    const driftDummy = new THREE.Object3D();
    const pollenGeo = new THREE.IcosahedronGeometry(0.055, 0);
    const pollenMat = new THREE.MeshBasicMaterial({
      color: 0xfff0b8,
      transparent: true,
      opacity: 0.82,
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
      radius: 2.6 + ambientRandom() * 6.2,
      y: GROUND_Y + 0.9 + ambientRandom() * 3.8,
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
        radius: 2.2 + ambientRandom() * 5.4,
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

    // --- Cell pads & highlights --------------------------------------------
    const pads = new Map<Cell, THREE.Group>();
    const hoverRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.04, 10, 36),
      new THREE.MeshBasicMaterial({ color: PALETTE.yellow, transparent: true, opacity: 0.92 })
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

    // Landing sparkle rings (drop + hop impact)
    const landingRingGeo = new THREE.TorusGeometry(0.6, 0.038, 8, 36);
    const landingRings: LandingRing[] = Array.from({ length: 6 }, () => {
      const mesh = new THREE.Mesh(
        landingRingGeo,
        new THREE.MeshBasicMaterial({
          color: PALETTE.yellow,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      boardRoot.add(mesh);
      return { mesh, born: -10, active: false };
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
    const swayMatrix = new THREE.Matrix4();
    const swayQuat = new THREE.Quaternion();
    const swayEuler = new THREE.Euler();
    const swayPos = new THREE.Vector3();
    const swayScaleVec = new THREE.Vector3();
    const fairyProps: FairyProp[] = [];
    let scoreX: ScoreFigurine | null = null;
    let scoreO: ScoreFigurine | null = null;
    let glowTexture: THREE.CanvasTexture | null = null;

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
    const threatProbe: { cell: number } = { cell: -1 };

    /** First empty cell that completes a line for `player`, or -1. No allocs. */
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

    const spawnLandingRing = (position: THREE.Vector3, color: string, time: number) => {
      if (reducedMotion) return;
      const slot = landingRings.find((ring) => !ring.active);
      if (!slot) return;
      slot.active = true;
      slot.born = time;
      slot.mesh.visible = true;
      slot.mesh.position.set(position.x, 0.435, position.z);
      slot.mesh.scale.setScalar(0.72);
      (slot.mesh.material as THREE.MeshBasicMaterial).color.set(color);
      (slot.mesh.material as THREE.MeshBasicMaterial).opacity = 0.92;
    };

    const burst = (position: THREE.Vector3, count: number, color: string, time: number) => {
      if (!sparkleGeometry || reducedMotion) return;
      let spawned = 0;
      for (const particle of particles) {
        if (particle.active) continue;
        particle.active = true;
        particle.mesh.visible = true;
        particle.mesh.position.copy(position);
        particle.mesh.scale.setScalar(0.65 + Math.random() * 0.7);
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.4 + Math.random() * 2.6;
        particle.velocity.set(Math.cos(angle) * speed, 2.4 + Math.random() * 3, Math.sin(angle) * speed);
        particle.spin.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
        particle.born = time;
        particle.life = 0.5 + Math.random() * 0.45;
        (particle.mesh.material as THREE.MeshBasicMaterial).color.set(color);
        if (++spawned >= count) break;
      }
    };

    const burstConfetti = (position: THREE.Vector3, count: number, time: number) => {
      if (reducedMotion) return;
      let spawned = 0;
      for (const piece of confetti) {
        if (piece.active) continue;
        piece.active = true;
        piece.mesh.visible = true;
        piece.mesh.position.copy(position).add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 2.2,
            Math.random() * 0.45,
            (Math.random() - 0.5) * 2.2
          )
        );
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.2 + Math.random() * 3.2;
        piece.velocity.set(Math.cos(angle) * speed, 2.6 + Math.random() * 3.4, Math.sin(angle) * speed);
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
            leaving.push({ group: current.group, leaveAt: now });
            removed.push(cell);
          }
          added.push(cell);
        } else if (player === 0 && current) {
          marks.delete(cell);
          leaving.push({ group: current.group, leaveAt: now });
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
        const [x, , z] = cellWorldPosition(cell);
        const from = pairedTarget === cell ? relocatedFrom : null;
        if (from !== null) {
          const [fx, , fz] = cellWorldPosition(from);
          group.position.set(fx, MARK_Y + 0.45, fz);
          burst(new THREE.Vector3(fx, 0.5, fz), 5, PALETTE.yellow, now);
        } else {
          group.position.set(x, MARK_Y + 2.5, z);
        }
        group.scale.setScalar(0.65);
        group.userData.cell = cell;
        boardRoot.add(group);
        marks.set(cell, {
          group,
          player,
          spawnAt: now,
          fromCell: from,
          landed: false,
          lift: 0,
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
      // Poke easter egg: figurines are raycast-clickable in both variants.
      if (scoreX || scoreO) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const targets = [scoreX?.group, scoreO?.group].filter((g): g is THREE.Group => Boolean(g));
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
            burst(new THREE.Vector3(poked.posX, GROUND_Y + 1.35, poked.posZ), 6, PALETTE.yellow, performance.now() / 1000);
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
        glowTexture = makeGlowTexture();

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
        for (const ghost of [ghostX, ghostO]) {
          setGroupOpacity(ghost, 0.46);
          eachMaterial(ghost, (mat) => {
            mat.depthWrite = false;
            mat.transparent = true;
          });
          ghost.visible = false;
          boardRoot.add(ghost);
        }

        // Scorekeeper mascots (cobalt upper-left, coral lower-right)
        const makeScoreFigurine = (
          u: number,
          v: number,
          side: Player,
          primary: string,
          foot: string,
          belly: string,
          accent: string,
          phase: number
        ): ScoreFigurine => {
          const [x, z] = groundToWorld(u, v);
          const group = cloneModel(models!["figurine.glb"]);
          eachMaterial(group, (mat) => {
            if (!(mat instanceof THREE.MeshStandardMaterial)) return;
            if (mat.name === "body") mat.color.set(primary);
            else if (mat.name === "foot") mat.color.set(foot);
            else if (mat.name === "belly") mat.color.set(belly);
          });
          // Topper identity: cobalt cross for X, pink leaf bud for O.
          const topper = group.getObjectByName("topper") ?? null;
          if (topper) {
            topper.traverse((obj) => {
              if (!(obj instanceof THREE.Mesh)) return;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const mat of mats) {
                if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
                if (mat.name === "sprout") mat.color.set(side === 1 ? PALETTE.blue : PALETTE.pink);
                else if (mat.name === "sprout-light")
                  mat.color.set(side === 1 ? PALETTE.blueGlow : PALETTE.pinkGlow);
              }
            });
          }
          const findPivot = (name: string): THREE.Group | null =>
            (group.getObjectByName(name) as THREE.Group | undefined) ?? null;
          group.position.set(x, GROUND_Y, z);
          group.scale.setScalar(1.04);
          worldRoot.add(group);

          const texture = makeNumberTexture(0, accent);
          const sprite = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
          );
          const spriteBaseY = GROUND_Y + 2.02;
          sprite.position.set(x, spriteBaseY, z);
          sprite.scale.setScalar(0.68);
          worldRoot.add(sprite);
          return {
            group,
            sprite,
            texture,
            shown: 0,
            displayed: 0,
            phase,
            spriteBaseY,
            side,
            posX: x,
            posZ: z,
            animator: new FigurineAnimator(side),
            body: findPivot("body"),
            leftArm: findPivot("leftArm"),
            rightArm: findPivot("rightArm"),
            face: findPivot("faceGroup"),
            eyeLeft: findPivot("eyeLeft"),
            eyeRight: findPivot("eyeRight"),
            topper: topper as THREE.Group | null,
            sibling: null,
            wasThreatened: false,
            wasSelected: false,
            wasRematchHover: false,
          };
        };
        scoreX = makeScoreFigurine(-3.05, 3.05, 1, PALETTE.blue, "#1D58C4", "#FAF8F3", PALETTE.blue, 0);
        scoreO = makeScoreFigurine(3.05, -3.05, 2, PALETTE.pink, "#D63D6C", "#FFF6F2", PALETTE.pink, 1.7);
        scoreX.sibling = scoreO;
        scoreO.sibling = scoreX;

        // Garden props: static kinds batch into one InstancedMesh per model
        // part (one draw call per part, not per prop). Fairy strings stay
        // cloned because their bulbs pulse and carry glow sprites.
        const swayAmounts: Partial<Record<PropKind, number>> = {
          flower: 0.07,
          plant: 0.045,
          succulent: 0.028,
          bush: 0.02,
        };
        const instancedKinds: PropKind[] = ["fence", "plant", "succulent", "bush", "flower", "stone"];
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
                if (source.name === "wood" || source.name === "wood-dark" || source.name === "wood-light") {
                  cached.map = surfaces.wood;
                  cached.bumpMap = surfaces.wood;
                  cached.bumpScale = 0.02;
                  cached.needsUpdate = true;
                }
              }
              matCache.set(source, cached);
            }
            return cached;
          };
          const parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }> = [];
          template.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            const material = Array.isArray(obj.material) ? obj.material[0] : obj.material;
            if (!material) return;
            parts.push({ geometry: obj.geometry, material: clonePropMaterial(material), matrix: obj.matrixWorld.clone() });
          });
          const placements = entries.map((entry) => {
            const [x, z] = groundToWorld(entry.u, entry.v);
            return {
              x,
              z,
              rotY: kind === "fence" ? ROT_U + (entry.rot ?? 0) : (entry.u + entry.v) * 0.7,
              scale: entry.s ?? 1,
              phase: entry.u * 0.7 + entry.v * 0.4,
            };
          });
          const amount = swayAmounts[kind];
          for (const part of parts) {
            const mesh = new THREE.InstancedMesh(part.geometry, part.material, placements.length);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            placements.forEach((placement, index) => {
              const entryMatrix = new THREE.Matrix4().compose(
                new THREE.Vector3(placement.x, GROUND_Y, placement.z),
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

          if (entry.kind === "fairy") {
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
                  map: glowTexture,
                  transparent: true,
                  opacity: 0.6,
                  blending: THREE.AdditiveBlending,
                  depthWrite: false,
                })
              );
              glow.position.copy(bulb.position).add(new THREE.Vector3(0, 0.02, 0));
              glow.scale.setScalar(0.95);
              prop.add(glow);
              glows.push(glow);
            }
            fairyProps.push({ group: prop, materials, glows, phase: entry.u * 0.9 + entry.v * 0.4 });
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

        // Victory petals / confetti (petal-shaped paper pieces)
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
            azimuth += dt * 0.062;
            targetAzimuth = azimuth;
          }
          elevation = SCENIC_ELEVATION + Math.sin(now * 0.22) * 0.03;
        }
        zoom = SCENIC_ZOOM;
      } else if (!introDone) {
        // 700ms ease-out-cubic scenic → focused gameplay push-in.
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

      // Turn change: the active scorekeeper does an eager anticipation hop.
      if (p.turn !== lastTurn) {
        if (!p.winner && !p.draw) {
          const figurine = p.turn === 1 ? scoreX : scoreO;
          figurine?.animator.notify("turnStart");
        }
        lastTurn = p.turn;
      }

      // Move landed: mover celebrates, opponent pays attention. Also stamps
      // the clock used for thinking/impatient reactions.
      if (p.moveCount !== lastSeenMoveCount) {
        lastSeenMoveCount = p.moveCount;
        lastMoveAt = now;
        const mover = p.lastMovePlayer === 1 ? scoreX : p.lastMovePlayer === 2 ? scoreO : null;
        const watcher = mover === scoreX ? scoreO : scoreX;
        mover?.animator.notify("ownMove");
        watcher?.animator.notify("opponentMove");
        if (mover) {
          burst(
            new THREE.Vector3(mover.posX, GROUND_Y + 1.5, mover.posZ),
            5,
            mover.side === 1 ? PALETTE.blue : PALETTE.pink,
            now
          );
        }
      }

      // Round outcome transitions drive victory/defeat/reset reactions.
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

      // Signals: invalid shake, restart ripple, win, draw
      if (p.invalidSignal !== lastInvalidSignal) {
        lastInvalidSignal = p.invalidSignal;
        shake = p.invalidCell !== null ? { cell: p.invalidCell, at: now } : null;
      }
      if (p.restartSignal !== lastRestartSignal) {
        lastRestartSignal = p.restartSignal;
        rippleAt = now;
        burst(new THREE.Vector3(0, 0.6, 0), 18, PALETTE.yellow, now);
      }
      const winKey = `${p.round}-${p.moveCount}-${p.winner ?? "none"}`;
      if (p.winningLine && winKey !== lastWinKey) {
        lastWinKey = winKey;
        winAt = now;
        const center = new THREE.Vector3(0, 0.7, 0);
        burst(center, 28, PALETTE.yellow, now);
        burst(center, 20, p.winner === 1 ? PALETTE.blue : PALETTE.pink, now);
        burstConfetti(center, CONFETTI_COUNT, now);
      }
      if (!p.winningLine) lastWinKey = "";
      if (p.draw && !lastDraw) drawAt = now;
      lastDraw = p.draw;

      // Ambient instanced pollen & drifting petals
      if (!reducedMotion && (pollenMesh.visible || petalMesh.visible)) {
        for (let i = 0; i < POLLEN_COUNT; i++) {
          const seed = pollenSeeds[i];
          const t = now * seed.speed + seed.phase;
          const x = Math.cos(seed.angle) * seed.radius + Math.sin(t) * seed.amp + Math.sin(t * 0.5 + 1) * 0.2;
          const y = seed.y + Math.sin(t * 0.8 + 0.4) * 0.32;
          const z = Math.sin(seed.angle) * seed.radius + Math.cos(t * 0.8) * seed.amp;
          const s = seed.scale * (0.74 + 0.26 * Math.sin(t * 1.7));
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
          driftDummy.scale.setScalar(seed.scale);
          driftDummy.updateMatrix();
          petalMesh.setMatrixAt(i, driftDummy.matrix);
        }
        petalMesh.instanceMatrix.needsUpdate = true;
      }

      // Cell pads: hover lift, shake, and restart ripple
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
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.emissive.set("#FF7A7A");
              mat.emissiveIntensity = (1 - t) * 0.45;
            }
          });
        } else {
          eachMaterial(pad, (mat) => {
            if (mat instanceof THREE.MeshStandardMaterial) mat.emissiveIntensity = 0;
          });
        }
        const speed = reducedMotion ? 18 : 14;
        pad.position.x = x + shakeX;
        pad.position.y += (PAD_Y + lift - pad.position.y) * Math.min(1, dt * speed);
        const s = 1 + lift * 0.12;
        pad.scale.set(s, 1, s);
      }

      // Marks: squash-stretch drop, parabolic hop + tilt, idle, selected, win pulse
      const winSet = new Set(p.winningLine ?? []);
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
          spawnLandingRing(new THREE.Vector3(x, 0.435, z), color, now);
          burst(new THREE.Vector3(x, 0.45, z), entry.fromCell !== null ? 8 : 6, color, now);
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
              burst(new THREE.Vector3(x, py + 0.35, z), 1, PALETTE.yellow, now);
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

        entry.group.position.set(px, py, pz);
        entry.group.scale.set(scaleXZ, scaleY, scaleXZ);
        entry.group.rotation.set(tiltX, spin, tiltZ);
        setEmissive(
          entry.group,
          isWin ? (p.winner === 1 ? PALETTE.blue : PALETTE.pink) : isSelected ? PALETTE.yellow : "#000000",
          isWin ? 0.28 : isSelected ? 0.3 : 0
        );
      }

      // Landing sparkle rings
      for (const ring of landingRings) {
        if (!ring.active) continue;
        const t = (now - ring.born) / 0.55;
        if (t >= 1) {
          ring.active = false;
          ring.mesh.visible = false;
          continue;
        }
        const eased = easeOutCubic(t);
        ring.mesh.scale.setScalar(0.72 + eased * 1.05);
        (ring.mesh.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - t, 1.5) * 0.92;
      }

      // Leaving marks pop away
      for (let i = leaving.length - 1; i >= 0; i--) {
        const item = leaving[i];
        const t = (now - item.leaveAt) / (reducedMotion ? 0.12 : 0.3);
        if (t >= 1) {
          boardRoot.remove(item.group);
          item.group.traverse((obj) => {
            if (obj instanceof THREE.Mesh && !Array.isArray(obj.material)) obj.material.dispose();
          });
          leaving.splice(i, 1);
        } else {
          item.group.position.y += dt * 2.8;
          item.group.scale.setScalar(Math.max(0.01, 1 - t));
          setGroupOpacity(item.group, 1 - t);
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

      // Victory confetti / petals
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

      // Gentle sway of garden plants, flowers and fairy-light strings
      if (!reducedMotion) {
        for (const record of instancedSway) {
          const swayAngle = Math.sin(now * 1.6 + record.phase) * record.amount;
          swayEuler.set(0, record.rotY, swayAngle);
          swayQuat.setFromEuler(swayEuler);
          swayPos.set(record.x, GROUND_Y, record.z);
          swayScaleVec.setScalar(record.scale);
          swayMatrix.compose(swayPos, swayQuat, swayScaleVec);
          record.mesh.setMatrixAt(record.index, swayMatrix.multiply(record.partMatrix));
        }
        for (const mesh of instancedSwayMeshes) mesh.instanceMatrix.needsUpdate = true;
        for (const fairy of fairyProps) {
          const pulse = 0.5 + Math.sin(now * 2.1 + fairy.phase) * 0.5;
          for (const mat of fairy.materials) mat.emissiveIntensity = 1.25 + pulse * 0.75;
          for (const glow of fairy.glows) {
            (glow.material as THREE.SpriteMaterial).opacity = 0.44 + pulse * 0.3;
          }
          fairy.group.rotation.z = Math.sin(now * 1.15 + fairy.phase) * 0.034;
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
          (ring.material as THREE.MeshBasicMaterial).opacity = reducedMotion ? 0.85 : 0.68 + pulse * 0.25;
          ring.visible = true;
        });
      } else {
        winRings.forEach((r) => (r.visible = false));
      }

      // Draw wobble, win bounce, restart pulse
      const winElapsed = Math.max(0, now - winAt);
      const drawElapsed = Math.max(0, now - drawAt);
      const celebration =
        !reducedMotion && p.winningLine ? Math.exp(-winElapsed * 2.4) * Math.sin(winElapsed * 16) * 0.05 : 0;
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

      // Scorekeeper mascots: count up, then pose from the figurine animator
      // (idle breathing/blink, lookAt tracking, turn/threat/win reactions).
      const updateScore = (entry: ScoreFigurine | null, target: number, accent: string) => {
        if (!entry) return;
        const anim = entry.animator;
        const inp = anim.input;
        if (target > entry.shown) {
          anim.notify("score");
          burst(new THREE.Vector3(entry.posX, GROUND_Y + 1.5, entry.posZ), 7, accent, now);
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

        // Continuous context for the reaction state machine.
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

        // Threat detection: can the opponent win next turn / am I threatening?
        const threatenedNow = !gameOver && findThreatCell(p.board, opponent, threatProbe);
        const threatCell = threatProbe.cell;
        const threateningNow = !gameOver && findThreatCell(p.board, entry.side, threatProbe);
        inp.threatened = threatenedNow;
        inp.threatening = threateningNow;
        if (threatenedNow && !entry.wasThreatened) {
          // Micro sparkle pop on threat detection (pooled particles).
          burst(new THREE.Vector3(entry.posX, GROUND_Y + 1.6, entry.posZ), 6, PALETTE.yellow, now);
        }
        if (!threatenedNow && entry.wasThreatened && !gameOver && p.lastMovePlayer === entry.side) {
          anim.notify("threatBlocked");
          entry.sibling?.animator.notify("opponentBlocked");
          burst(new THREE.Vector3(entry.posX, GROUND_Y + 1.5, entry.posZ), 8, accent, now);
        }
        entry.wasThreatened = threatenedNow;

        // Rematch hover springs the defeated figurine back up eagerly.
        const rematchHoverNow = Boolean(propsRef.current.rematchHover);
        if (rematchHoverNow && !entry.wasRematchHover) anim.notify("rematchHoverStart");
        else if (!rematchHoverNow && entry.wasRematchHover) anim.notify("rematchHoverEnd");
        entry.wasRematchHover = rematchHoverNow;

        // LookAt: danger square beats hovered cell beats the moving piece.
        let lookTx = 0;
        let lookTz = 0;
        let lookTy = 0.45;
        let hasLook = false;
        if (threatenedNow && threatCell >= 0) {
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
          inp.lookYawTarget = THREE.MathUtils.clamp(relYaw, -0.65, 0.65);
          const dist = Math.max(0.001, Math.hypot(dx, dz));
          inp.lookPitchTarget = THREE.MathUtils.clamp(Math.atan2(GROUND_Y + 1.5 - lookTy, dist), -0.1, 0.45);
        }

        const pose = anim.update(dt);
        const base = 1.04;
        entry.group.position.set(entry.posX, GROUND_Y + pose.hopY, entry.posZ);
        entry.group.scale.set(base * pose.rootScaleXZ, base * pose.rootScaleY, base * pose.rootScaleXZ);
        entry.group.rotation.set(0, azimuth + pose.spin, 0);
        if (entry.body) {
          entry.body.rotation.set(pose.bodyPitch, pose.bodyYaw, pose.bodyRoll);
          entry.body.scale.set(pose.bodyScaleXZ, pose.bodyScaleY, pose.bodyScaleXZ);
        }
        if (entry.leftArm) entry.leftArm.rotation.z = pose.armLeftZ;
        if (entry.rightArm) entry.rightArm.rotation.z = pose.armRightZ;
        if (entry.leftArm && entry.rightArm) {
          entry.leftArm.rotation.x = pose.armPitch;
          entry.rightArm.rotation.x = pose.armPitch;
        }
        if (entry.face) entry.face.rotation.set(pose.facePitch, pose.faceYaw, 0);
        if (entry.eyeLeft) entry.eyeLeft.scale.set(pose.eyeScaleX, pose.eyeScaleY, 1);
        if (entry.eyeRight) entry.eyeRight.scale.set(pose.eyeScaleX, pose.eyeScaleY, 1);
        if (entry.topper) entry.topper.rotation.set(pose.topperPitch, 0, pose.topperRoll);

        entry.sprite.position.y = entry.spriteBaseY + pose.hopY * 1.15;
        entry.sprite.scale.setScalar(0.68);
      };
      updateScore(scoreX, p.score.x, PALETTE.blue);
      updateScore(scoreO, p.score.o, PALETTE.pink);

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
      patio.geometry.dispose();
      patioMat.dispose();
      patioTexture.dispose();
      lawnRim.geometry.dispose();
      lawnRimMat.dispose();
      patchGeometry.dispose();
      patchMaterials.forEach((m) => m.dispose());
      for (const ring of [hoverRing, selectedRing, ...winRings]) {
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
      }
      landingRingGeo.dispose();
      landingRings.forEach((ring) => (ring.mesh.material as THREE.Material).dispose());
      pollenGeo.dispose();
      pollenMat.dispose();
      petalGeo.dispose();
      petalMat.dispose();
      particles.forEach((pt) => (pt.mesh.material as THREE.Material).dispose());
      confetti.forEach((piece) => (piece.mesh.material as THREE.Material).dispose());
      scoreX?.texture.dispose();
      scoreO?.texture.dispose();
      glowTexture?.dispose();
      renderer.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };
  }, []);

  useEffect(() => {
    apiRef.current?.setViewAngle(props.viewAngle);
  }, [props.viewAngle]);

  return (
    <div className={`board-host${props.variant === "menu" ? " board-host--menu" : ""}`} ref={hostRef}>
      {loadError && (
        <div className="board-error" role="alert">
          Could not load the 3D garden models. Refresh to try again.
        </div>
      )}
    </div>
  );
}
