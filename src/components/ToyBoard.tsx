"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  type Board,
  type Cell,
  type Move,
  type Phase,
  type Player,
} from "@/lib/game";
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
  onCellClick: (cell: Cell) => void;
  onHoverCell: (cell: Cell | null) => void;
  onViewAngleChange: (angle: number) => void;
}

type MarkEntry = {
  group: THREE.Group;
  player: Player;
  spawnAt: number;
  fromCell: Cell | null;
  landed: boolean;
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

type Models = Record<string, THREE.Group>;

type ScoreFigurine = {
  group: THREE.Group;
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  shown: number;
  displayed: number;
  bumpAt: number;
  phase: number;
  spriteBaseY: number;
};

type SwayProp = { group: THREE.Group; phase: number; amount: number };

type FairyProp = {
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

const ELEVATION = (60 * Math.PI) / 180;
const BASE_AZIMUTH = Math.PI / 4;
const CAMERA_DISTANCE = 30;
const CAMERA_TARGET = new THREE.Vector3(0, -0.2, 0);
const HALF_PI = Math.PI / 2;
const ROT_U = Math.PI / 4;

/** Ground-plane screen coordinates (u = right, v = away from camera) → world x/z. */
function groundToWorld(u: number, v: number): [number, number] {
  const k = Math.SQRT1_2;
  return [(u - v) * k, (-u - v) * k];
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
            color: (cached as THREE.MeshStandardMaterial).color.clone(),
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
            color: (cached as THREE.MeshStandardMaterial).color.clone(),
            roughness: 0.34,
            metalness: 0,
            clearcoat: 0.55,
            clearcoatRoughness: 0.3,
            sheen: 0.6,
            sheenRoughness: 0.5,
            sheenColor: new THREE.Color(0xffc3da),
          });
          physical.userData.baseOpacity = physical.opacity;
          physical.userData.baseColor = physical.color.clone();
          physical.userData.baseEmissiveIntensity = 0;
          cached = physical;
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

function easeOutBounce(t: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function makeNumberTexture(value: number, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    // Soft drop shadow behind the badge
    ctx.save();
    ctx.shadowColor = "rgba(24, 48, 32, 0.28)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(128, 122, 94, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // White sticker rim
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(128, 122, 94, 0, Math.PI * 2);
    ctx.fill();
    // Accent face with a soft top sheen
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

  const { onCellClick, onHoverCell, onViewAngleChange } = props;
  const callbacksRef = useRef({ onCellClick, onHoverCell, onViewAngleChange });

  useEffect(() => {
    propsRef.current = props;
    callbacksRef.current = { onCellClick, onHoverCell, onViewAngleChange };
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let raf = 0;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 120);
    let targetAzimuth = BASE_AZIMUTH + propsRef.current.viewAngle * HALF_PI;
    let azimuth = targetAzimuth;
    let targetZoom = 1;
    let zoom = 1;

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
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "board-canvas";
    renderer.domElement.setAttribute("aria-label", "3D garden game board");
    host.appendChild(renderer.domElement);

    // Soft natural daylight
    scene.add(new THREE.HemisphereLight(0xfffbf0, 0x8ccf84, 1.05));
    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.15);
    keyLight.position.set(6.5, 14, 7.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(compactDevice ? 1024 : 2048, compactDevice ? 1024 : 2048);
    keyLight.shadow.camera.left = -11;
    keyLight.shadow.camera.right = 11;
    keyLight.shadow.camera.top = 11;
    keyLight.shadow.camera.bottom = -11;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 40;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd8ecff, 0.62);
    fillLight.position.set(-8, 9, -6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfff0d2, 0.4);
    rimLight.position.set(-2, 7, -10);
    scene.add(rimLight);

    const worldRoot = new THREE.Group();
    const boardRoot = new THREE.Group();
    worldRoot.add(boardRoot);
    scene.add(worldRoot);

    // --- Lush miniature lawn ------------------------------------------------
    const lawnMat = new THREE.MeshStandardMaterial({ color: PALETTE.grass, roughness: 0.94 });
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
    const swayProps: SwayProp[] = [];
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
        marks.set(cell, { group, player, spawnAt: now, fromCell: from, landed: false });
      }
    };

    const updateCamera = (aspect: number) => {
      let halfH = VIEW_SIZE / 2 / zoom;
      let halfW = halfH * aspect;
      // Keep the whole diamond board visible on narrow / portrait canvases.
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
        CAMERA_TARGET.x + CAMERA_DISTANCE * Math.cos(ELEVATION) * Math.sin(azimuth),
        CAMERA_TARGET.y + CAMERA_DISTANCE * Math.sin(ELEVATION),
        CAMERA_TARGET.z + CAMERA_DISTANCE * Math.cos(ELEVATION) * Math.cos(azimuth)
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
    };

    const onPointerMove = (e: PointerEvent) => {
      if (dragStart) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        if (Math.hypot(dx, dy) > 7) {
          dragMoved = true;
          azimuth = dragStart.azimuth + (dx / 240) * HALF_PI;
          targetAzimuth = azimuth;
          if (hoveredCell !== null) {
            hoveredCell = null;
            callbacksRef.current.onHoverCell(null);
          }
        }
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
        const quarter = Math.round((azimuth - BASE_AZIMUTH) / HALF_PI);
        const angle = ((quarter % 4) + 4) % 4;
        targetAzimuth = BASE_AZIMUTH + quarter * HALF_PI;
        callbacksRef.current.onViewAngleChange(angle);
        return;
      }
      const cell = pickCell(e.clientX, e.clientY);
      if (cell !== null) callbacksRef.current.onCellClick(cell);
    };

    const onPointerLeave = () => {
      if (dragStart) return;
      if (hoveredCell !== null) {
        hoveredCell = null;
        callbacksRef.current.onHoverCell(null);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetZoom = THREE.MathUtils.clamp(targetZoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.78, 1.55);
    };

    const canvas = renderer.domElement;
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    apiRef.current = {
      setViewAngle: (angle: number) => {
        targetAzimuth = shortestTarget(targetAzimuth, BASE_AZIMUTH + angle * HALF_PI);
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

        // Scorekeeper mascots (blue upper-left, pink lower-right)
        const makeScoreFigurine = (
          u: number,
          v: number,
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
            bumpAt: -10,
            phase,
            spriteBaseY,
          };
        };
        scoreX = makeScoreFigurine(-3.05, 3.05, "#3b82ff", "#1d55c9", "#fff6e8", "#2e7bff", 0);
        scoreO = makeScoreFigurine(3.05, -3.05, "#ff6fa5", "#d94480", "#fff6f0", "#ff5f9c", 1.7);

        // Garden props
        for (const entry of PROP_LAYOUT) {
          const file = entry.kind === "fairy" ? "fairy-lights.glb" : `${entry.kind}.glb`;
          const template = models[file];
          if (!template) continue;
          const prop = cloneModel(template);
          const [x, z] = groundToWorld(entry.u, entry.v);
          const scale = entry.s ?? 1;
          prop.scale.setScalar(scale);
          prop.position.set(x, GROUND_Y, z);
          if (entry.kind === "fence" || entry.kind === "fairy") {
            prop.rotation.y = ROT_U + (entry.rot ?? 0);
          } else {
            prop.rotation.y = (entry.u + entry.v) * 0.7;
          }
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
            fairyProps.push({ materials, glows, phase: entry.u * 0.9 + entry.v * 0.4 });
          } else if (entry.kind !== "fence" && entry.kind !== "stone") {
            const amount =
              entry.kind === "flower" ? 0.07 : entry.kind === "plant" ? 0.045 : entry.kind === "succulent" ? 0.028 : 0.02;
            swayProps.push({ group: prop, phase: entry.u * 0.7 + entry.v * 0.4, amount });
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

      if (!dragStart) azimuth += (targetAzimuth - azimuth) * Math.min(1, dt * 8);
      zoom += (targetZoom - zoom) * Math.min(1, dt * 10);
      updateCamera(host.clientWidth / Math.max(host.clientHeight, 1));

      if (!models) return;
      const p = propsRef.current;
      syncMarks(p.board, now, p.lastMove);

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
      }
      if (!p.winningLine) lastWinKey = "";
      if (p.draw && !lastDraw) drawAt = now;
      lastDraw = p.draw;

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
              mat.emissive.set("#ff6b6b");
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

      // Marks: drop + squash bounce, relocation hop, idle, selected, win/lose
      const winSet = new Set(p.winningLine ?? []);
      for (const [cell, entry] of marks) {
        const [x, , z] = cellWorldPosition(cell);
        const age = now - entry.spawnAt;
        const duration = reducedMotion ? 0.14 : 0.58;
        const t = Math.min(1, age / duration);
        let px = x;
        let pz = z;
        let py = MARK_Y;
        let scaleXZ = 1;
        let scaleY = 1;
        let spin = 0;

        if (entry.fromCell !== null) {
          const [fx, , fz] = cellWorldPosition(entry.fromCell);
          const eased = easeInOutCubic(t);
          px = THREE.MathUtils.lerp(fx, x, eased);
          pz = THREE.MathUtils.lerp(fz, z, eased);
          py += Math.sin(t * Math.PI) * (reducedMotion ? 0.18 : 1.5);
          spin = (1 - t) * Math.PI * 2;
        } else {
          py += (1 - easeOutBounce(t)) * (reducedMotion ? 0.25 : 2.5);
        }

        if (t >= 0.78 && t < 1 && !reducedMotion) {
          const squash = Math.sin(((t - 0.78) / 0.22) * Math.PI);
          scaleXZ = 1 + squash * 0.24;
          scaleY = 1 - squash * 0.3;
        }
        if (!entry.landed && t >= 1) {
          entry.landed = true;
          burst(
            new THREE.Vector3(x, 0.45, z),
            entry.fromCell !== null ? 7 : 6,
            entry.player === 1 ? PALETTE.blue : PALETTE.pink,
            now
          );
        }

        const isSelected = p.phase === "target" && p.selected === cell;
        const isWin = winSet.has(cell);
        const isLoser = Boolean(p.winner) && p.winner !== entry.player;

        if (isLoser) {
          // Losing symbols subtly deflate
          scaleXZ *= 0.93;
          scaleY *= 0.72;
          py -= 0.04;
        } else if (!reducedMotion && t >= 1) {
          py += Math.sin(now * 2.3 + cell * 0.8) * 0.032;
          entry.group.rotation.z = Math.sin(now * 1.8 + cell) * 0.04;
        }

        if (isSelected) {
          entry.group.position.y = THREE.MathUtils.lerp(entry.group.position.y, py + 0.5, Math.min(1, dt * 12));
          py = entry.group.position.y;
          spin += now * 1.2;
          scaleXZ *= 1.08;
          scaleY *= 1.08;
          if (!reducedMotion && Math.random() < dt * 5) {
            burst(new THREE.Vector3(x, py + 0.35, z), 1, PALETTE.yellow, now);
          }
        }

        if (isWin && t >= 1) {
          const idx = p.winningLine?.indexOf(cell) ?? 0;
          const hop = reducedMotion ? 0.1 : Math.abs(Math.sin((now - winAt - idx * 0.13) * 5)) * 0.42;
          py += hop;
          spin += Math.sin(now * 4.8 + idx) * 0.14;
          scaleXZ *= 1 + hop * 0.24;
          scaleY *= 1 - hop * 0.1;
        }
        if (shake && shake.cell === cell) {
          const st = (now - shake.at) / 0.42;
          px += Math.sin(st * 58) * 0.12 * (1 - st);
        }

        entry.group.position.set(px, py, pz);
        entry.group.scale.set(scaleXZ, scaleY, scaleXZ);
        entry.group.rotation.y = spin;
        setEmissive(
          entry.group,
          isWin ? (p.winner === 1 ? PALETTE.blue : PALETTE.pink) : isSelected ? PALETTE.yellow : "#000000",
          isWin ? 0.28 : isSelected ? 0.3 : 0
        );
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

      // Gentle sway of garden plants and flowers
      if (!reducedMotion) {
        for (const prop of swayProps) {
          prop.group.rotation.z = Math.sin(now * 1.6 + prop.phase) * prop.amount;
        }
        for (const fairy of fairyProps) {
          const pulse = 0.5 + Math.sin(now * 2.1 + fairy.phase) * 0.5;
          for (const mat of fairy.materials) mat.emissiveIntensity = 1.25 + pulse * 0.75;
          for (const glow of fairy.glows) {
            (glow.material as THREE.SpriteMaterial).opacity = 0.44 + pulse * 0.3;
          }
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

      // Scorekeeper mascots: count up, jump for joy, face the camera
      const updateScore = (
        entry: ScoreFigurine | null,
        target: number,
        accent: string,
        phaseOffset: number
      ) => {
        if (!entry) return;
        if (target > entry.shown) entry.bumpAt = now;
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
        const bumpElapsed = now - entry.bumpAt;
        const progress = reducedMotion ? 1 : Math.min(1, bumpElapsed / 0.62);
        const jump = progress < 1 ? Math.sin(progress * Math.PI) * 0.55 : 0;
        const squash = progress < 1 ? Math.sin(progress * Math.PI * 2) * 0.08 : 0;
        const idle = reducedMotion ? 0 : Math.sin(now * 2.1 + phaseOffset) * 0.018;
        entry.group.position.y = GROUND_Y + jump;
        entry.group.scale.set(1.04 * (1 - squash), 1.04 * (1 + idle + squash), 1.04 * (1 - squash));
        entry.group.rotation.y = azimuth + (progress < 1 ? Math.sin(progress * Math.PI) * 0.9 : 0);
        entry.sprite.position.y = entry.spriteBaseY + jump + idle * 0.5;
        entry.sprite.scale.setScalar(0.68 + (progress < 1 ? Math.sin(progress * Math.PI) * 0.08 : 0));
      };
      updateScore(scoreX, p.score.x, PALETTE.blue, 0.2);
      updateScore(scoreO, p.score.o, PALETTE.pink, 1.7);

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
      lawnRim.geometry.dispose();
      lawnRimMat.dispose();
      patchGeometry.dispose();
      patchMaterials.forEach((m) => m.dispose());
      for (const ring of [hoverRing, selectedRing, ...winRings]) {
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
      }
      particles.forEach((pt) => (pt.mesh.material as THREE.Material).dispose());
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
    <div className="board-host" ref={hostRef}>
      {loadError && (
        <div className="board-error" role="alert">
          Could not load the 3D garden models. Refresh to try again.
        </div>
      )}
    </div>
  );
}
