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

type ScoreCapsule = {
  capsule: THREE.Group;
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  shown: number;
  displayed: number;
  bumpAt: number;
};

const ELEVATION = (60 * Math.PI) / 180;
const BASE_AZIMUTH = Math.PI / 4;
const CAMERA_DISTANCE = 26;
const CAMERA_TARGET = new THREE.Vector3(0, 0.35, 0);
const HALF_PI = Math.PI / 2;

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
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(128, 128, 88, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
    ctx.font = "700 116px Fredoka, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = 10;
    ctx.strokeStyle = PALETTE.ink;
    ctx.strokeText(String(value), 128, 138);
    ctx.fillText(String(value), 128, 138);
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
    const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
    let targetAzimuth = BASE_AZIMUTH + propsRef.current.viewAngle * HALF_PI;
    let azimuth = targetAzimuth;
    let targetZoom = 1;
    let zoom = 1;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "board-canvas";
    renderer.domElement.setAttribute("aria-label", "3D toy tic-tac-toe board");
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x86c97e, 0.9));
    const keyLight = new THREE.DirectionalLight(0xfff8ec, 2.05);
    keyLight.position.set(7, 14, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 36;
    keyLight.shadow.bias = -0.0006;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd9f0ff, 0.7);
    fillLight.position.set(-8, 9, -6);
    scene.add(fillLight);

    const worldRoot = new THREE.Group();
    const boardRoot = new THREE.Group();
    worldRoot.add(boardRoot);
    scene.add(worldRoot);

    // Miniature green world island + scattered props
    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(7.6, 7.2, 0.55, 56),
      new THREE.MeshStandardMaterial({ color: PALETTE.grass, roughness: 0.92 })
    );
    island.position.y = -0.88;
    island.receiveShadow = true;
    worldRoot.add(island);
    const islandRim = new THREE.Mesh(
      new THREE.CylinderGeometry(7.72, 7.34, 0.18, 56),
      new THREE.MeshStandardMaterial({ color: PALETTE.grassDeep, roughness: 0.95 })
    );
    islandRim.position.y = -1.18;
    islandRim.receiveShadow = true;
    worldRoot.add(islandRim);

    // Cell pads & highlights
    const pads = new Map<Cell, THREE.Group>();
    const hoverRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.038, 10, 32),
      new THREE.MeshBasicMaterial({ color: PALETTE.yellow, transparent: true, opacity: 0.9 })
    );
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.visible = false;
    boardRoot.add(hoverRing);

    const selectedRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.045, 10, 32),
      new THREE.MeshBasicMaterial({ color: PALETTE.yellow, transparent: true, opacity: 0.95 })
    );
    selectedRing.rotation.x = -Math.PI / 2;
    selectedRing.visible = false;
    boardRoot.add(selectedRing);

    const winRings: THREE.Mesh[] = [0, 1, 2].map(
      () =>
        new THREE.Mesh(
          new THREE.TorusGeometry(0.7, 0.05, 10, 32),
          new THREE.MeshBasicMaterial({
            color: PALETTE.yellow,
            transparent: true,
            opacity: 0.85,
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
    const hitGeometry = new THREE.BoxGeometry(1.46, 0.8, 1.46);
    const hitBoxes: THREE.Mesh[] = [];
    for (let cell = 0; cell < 9; cell++) {
      const [x, , z] = cellWorldPosition(cell);
      const box = new THREE.Mesh(hitGeometry, hitMaterial);
      box.position.set(x, 0.3, z);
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
    const swayProps: { group: THREE.Group; phase: number }[] = [];
    let scoreX: ScoreCapsule | null = null;
    let scoreO: ScoreCapsule | null = null;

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
      const halfH = VIEW_SIZE / 2 / zoom;
      const halfW = halfH * aspect;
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
          azimuth = dragStart.azimuth + (dx / 220) * HALF_PI;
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

    // --- Load toy-world GLB models ---------------------------------------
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
        for (const ghost of [ghostX, ghostO]) {
          setGroupOpacity(ghost, 0.48);
          eachMaterial(ghost, (mat) => {
            mat.depthWrite = false;
            mat.transparent = true;
          });
          ghost.visible = false;
          boardRoot.add(ghost);
        }

        // Floating score capsules
        const makeScore = (x: number, color: string, accent: string) => {
          const capsule = cloneModel(models!["score-capsule.glb"]);
          capsule.position.set(x, 1.35, -0.9);
          capsule.scale.setScalar(0.92);
          eachMaterial(capsule, (mat) => {
            if (mat.name === "white") (mat as THREE.MeshStandardMaterial).color.set(color);
          });
          worldRoot.add(capsule);
          const initial = makeNumberTexture(0, accent);
          const sprite = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: initial, transparent: true, depthTest: false })
          );
          sprite.scale.setScalar(0.66);
          sprite.position.set(x, 1.4, -0.55);
          worldRoot.add(sprite);
          return {
            capsule,
            sprite,
            texture: initial,
            shown: 0,
            displayed: 0,
            bumpAt: -10,
          };
        };
        scoreX = makeScore(-4.45, PALETTE.blue, PALETTE.blue);
        scoreO = makeScore(4.45, PALETTE.pink, PALETTE.pink);

        // Miniature plants, stones and flowers around the board
        const propLayout: [string, number, number, number][] = [
          ["plant", -5.3, -3.7, 1.05],
          ["plant", 5.4, -3.2, 0.92],
          ["plant", -4.9, 4.3, 0.85],
          ["plant", 4.8, 4.5, 1.1],
          ["plant", 0.6, -5.6, 0.8],
          ["plant", -6.2, 0.7, 0.95],
          ["stone", -4.1, -4.8, 1],
          ["stone", 5.9, 0.9, 0.85],
          ["stone", 2.4, 5.4, 1.1],
          ["stone", -5.8, 2.8, 0.9],
          ["flower", -3.2, -5.0, 1],
          ["flower", 3.9, -4.7, 0.9],
          ["flower", 6.0, 3.1, 1.05],
          ["flower", -2.1, 5.5, 0.95],
          ["flower", 6.3, -1.8, 0.85],
        ];
        for (const [kind, x, z, scale] of propLayout) {
          const prop = cloneModel(models![`${kind}.glb`]);
          prop.position.set(x, -0.6, z);
          prop.rotation.y = (x + z) * 0.5;
          prop.scale.setScalar(scale);
          worldRoot.add(prop);
          if (kind === "plant" || kind === "flower") {
            swayProps.push({ group: prop, phase: x * 0.7 + z * 0.4 });
          }
        }

        let firstSparkle: THREE.BufferGeometry | null = null;
        models["sparkle.glb"].traverse((obj) => {
          if (obj instanceof THREE.Mesh && !firstSparkle) firstSparkle = obj.geometry;
        });
        sparkleGeometry = firstSparkle;
        if (sparkleGeometry) {
          const colors = [PALETTE.yellow, PALETTE.white, PALETTE.blue, PALETTE.pink];
          for (let i = 0; i < 64; i++) {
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

    // --- Frame loop ------------------------------------------------------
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
        burst(center, 26, PALETTE.yellow, now);
        burst(center, 18, p.winner === 1 ? PALETTE.blue : PALETTE.pink, now);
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

      // Gentle sway of miniature plants and flowers
      if (!reducedMotion) {
        for (const prop of swayProps) {
          prop.group.rotation.z = Math.sin(now * 1.6 + prop.phase) * 0.06;
        }
      }

      // Hover & selection & win rings
      if (p.canInteract && hoveredCell !== null && !p.winner && !p.draw) {
        const [hx, , hz] = cellWorldPosition(hoveredCell);
        const canPlace =
          p.board[hoveredCell] === 0 &&
          (p.phase === "place" || (p.phase === "target" && p.selected !== null));
        hoverRing.visible = true;
        hoverRing.position.set(hx, 0.22, hz);
        hoverRing.scale.setScalar(reducedMotion ? 1 : 1 + Math.sin(now * 6) * 0.04);
        if (canPlace && ghostX && ghostO) {
          ghostX.visible = p.turn === 1;
          ghostO.visible = p.turn === 2;
          const ghost = p.turn === 1 ? ghostX : ghostO;
          const bob = reducedMotion ? 0 : Math.sin(now * 4) * 0.05;
          ghost.position.set(hx, 0.3 + bob, hz);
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
        selectedRing.position.set(sx, 0.22, sz);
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
          ring.position.set(wx, 0.22, wz);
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
      boardRoot.scale.setScalar(1 + celebration + (rippleElapsed < 0.6 ? Math.sin(rippleElapsed * 10) * Math.exp(-rippleElapsed * 4) * 0.025 : 0));

      // Floating score capsules + count-up numbers
      const updateScore = (
        entry: ScoreCapsule | null,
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
          nextTexture.userData.value = displayedInt;
          (entry.sprite.material as THREE.SpriteMaterial).map = nextTexture;
          (entry.sprite.material as THREE.SpriteMaterial).needsUpdate = true;
          entry.texture.dispose();
          entry.texture = nextTexture;
        }
        const bumpElapsed = Math.max(0, now - entry.bumpAt);
        const bump = reducedMotion
          ? 0
          : bumpElapsed < 0.55
            ? Math.sin((bumpElapsed / 0.55) * Math.PI) * 0.16
            : 0;
        entry.capsule.scale.setScalar(0.92 + bump);
        entry.capsule.position.y =
          1.35 + (reducedMotion ? 0 : Math.sin(now * 1.9 + phaseOffset) * 0.09);
        entry.sprite.position.y = entry.capsule.position.y + 0.05;
      };
      updateScore(scoreX, p.score.x, PALETTE.blue, 0);
      updateScore(scoreO, p.score.o, PALETTE.pink, 1.4);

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
      island.geometry.dispose();
      (island.material as THREE.Material).dispose();
      islandRim.geometry.dispose();
      (islandRim.material as THREE.Material).dispose();
      for (const ring of [hoverRing, selectedRing, ...winRings]) {
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
      }
      particles.forEach((pt) => (pt.mesh.material as THREE.Material).dispose());
      scoreX?.texture.dispose();
      scoreO?.texture.dispose();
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
          Could not load the 3D toy models. Refresh to try again.
        </div>
      )}
    </div>
  );
}
