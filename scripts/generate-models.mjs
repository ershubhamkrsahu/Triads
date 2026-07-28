/**
 * Generates the playful 3D toy-world GLB model library.
 * Run: node scripts/generate-models.mjs
 */
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// GLTFExporter uses FileReader to assemble the binary chunk; Node only has Blob.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buffer) => {
      this.result = buffer;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((buffer) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString("base64")}`;
      this.onloadend?.();
    });
  }
};

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../public/models");

const mat = (name, color, roughness = 0.45, metalness = 0) =>
  new THREE.MeshStandardMaterial({ name, color, roughness, metalness });

const CREAM = mat("cream", 0xfff5e1, 0.62);
const CREAM_PAD = mat("cream-pad", 0xfffaf0, 0.7);
const TAN = mat("tan", 0xe3cba6, 0.82);
const TAN_DARK = mat("tan-dark", 0xc9ab82, 0.85);
const BLUE = mat("blue", 0x2e7bff, 0.14, 0.06);
const BLUE_DARK = mat("blue-dark", 0x1554c8, 0.2);
const PINK = mat("pink", 0xff6fa5, 0.38);
const PINK_DARK = mat("pink-dark", 0xe04880, 0.42);
const YELLOW = mat("yellow", 0xffd166, 0.45);
const GREEN = mat("green", 0x6fbf73, 0.75);
const LEAF = mat("leaf", 0x4ea862, 0.7);
const LEAF_LIGHT = mat("leaf-light", 0x8fd67c, 0.72);
const STONE = mat("stone", 0xc9c3b6, 0.9);
const STONE_LIGHT = mat("stone-light", 0xe3ddd0, 0.9);
const WHITE = mat("white", 0xffffff, 0.2);
const POT = mat("pot", 0xe8a87c, 0.72);

const group = () => new THREE.Group();
const add = (parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
};

function roundedSquare(size, radius) {
  const h = size / 2;
  const r = Math.min(radius, h);
  const s = new THREE.Shape();
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h);
  s.absarc(h - r, -h + r, r, -Math.PI / 2, 0, false);
  s.lineTo(h, h - r);
  s.absarc(h - r, h - r, r, 0, Math.PI / 2, false);
  s.lineTo(-h + r, h);
  s.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-h, -h + r);
  s.absarc(-h + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

function roundedHole(cx, cy, size, radius) {
  const path = new THREE.Path();
  const h = size / 2;
  const r = Math.min(radius, h);
  path.moveTo(cx - h + r, cy - h);
  path.lineTo(cx + h - r, cy - h);
  path.absarc(cx + h - r, cy - h + r, r, -Math.PI / 2, 0, false);
  path.lineTo(cx + h, cy + h - r);
  path.absarc(cx + h - r, cy + h - r, r, 0, Math.PI / 2, false);
  path.lineTo(cx - h + r, cy + h);
  path.absarc(cx - h + r, cy + h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(cx - h, cy - h + r);
  path.absarc(cx - h + r, cy - h + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

function extrudeFlat(shape, depth, bevel = 0.04) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 5,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

const CELL_SPACING = 1.55;

/** 1. Cream raised board frame with 9 deep recessed, soft-shadowed cells. */
function makeBoard() {
  const g = group();
  g.name = "Board";

  // Solid tan underside forms the deep floor of each recessed cell
  add(g, extrudeFlat(roundedSquare(5.65, 0.72), 0.3, 0.06), TAN, [0, -0.36, 0]);
  add(g, extrudeFlat(roundedSquare(5.75, 0.76), 0.12, 0.04), TAN_DARK, [0, -0.48, 0]);

  // Cream top frame with 9 rounded-square holes
  const frame = roundedSquare(5.65, 0.72);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const x = (col - 1) * CELL_SPACING;
      const z = (row - 1) * CELL_SPACING;
      frame.holes.push(roundedHole(x, -z, 1.34, 0.28));
    }
  }
  add(g, extrudeFlat(frame, 0.36, 0.045), CREAM, [0, -0.02, 0]);

  // Playful corner bumps
  for (const [x, z] of [[-2.35, -2.35], [2.35, -2.35], [2.35, 2.35], [-2.35, 2.35]]) {
    add(g, new THREE.SphereGeometry(0.2, 14, 10), YELLOW, [x, 0.35, z], [0, 0, 0], [1, 0.72, 1]);
  }
  return g;
}

/** 2. Individual raised cell pad that lifts on hover and shakes on invalid moves. */
function makeCellPad() {
  const g = group();
  g.name = "CellPad";
  add(g, extrudeFlat(roundedSquare(1.14, 0.22), 0.06, 0.02), CREAM_PAD, [0, 0, 0]);
  return g;
}

/** 3. Glossy electric-blue X object. */
function makeMarkX() {
  const g = group();
  g.name = "MarkX";
  const barGeo = new THREE.CapsuleGeometry(0.17, 0.98, 8, 16);
  add(g, barGeo, BLUE, [0, 0.26, 0], [Math.PI / 2, 0, 0], [1, 1, 1]);
  add(g, barGeo, BLUE, [0, 0.26, 0], [Math.PI / 2, 0, Math.PI / 2], [1, 1, 1]);
  add(g, new THREE.SphereGeometry(0.22, 16, 12), BLUE_DARK, [0, 0.25, 0], [0, 0, 0], [1, 0.65, 1]);
  // Glossy highlight blobs
  add(g, new THREE.SphereGeometry(0.07, 10, 8), WHITE, [-0.22, 0.44, -0.22], [0, 0, 0], [1.8, 0.45, 0.7]);
  add(g, new THREE.SphereGeometry(0.055, 10, 8), WHITE, [0.24, 0.43, -0.18], [0, 0, 0], [1.6, 0.4, 0.6]);
  return g;
}

/** 4. Pink inflated rubber-like O ring. */
function makeMarkO() {
  const g = group();
  g.name = "MarkO";
  const ring = new THREE.TorusGeometry(0.43, 0.2, 24, 44);
  add(g, ring, PINK, [0, 0.24, 0], [-Math.PI / 2, 0, 0], [1, 1, 0.82]);
  add(g, new THREE.TorusGeometry(0.43, 0.075, 12, 36), PINK_DARK, [0, 0.14, 0], [-Math.PI / 2, 0, 0], [1, 1, 0.82]);
  add(g, new THREE.SphereGeometry(0.11, 12, 8), WHITE, [-0.33, 0.38, -0.28], [0, 0, 0], [1.6, 0.42, 0.8]);
  return g;
}

/** 5. Floating scoreboard capsule (tinted at runtime per player). */
function makeScoreCapsule() {
  const g = group();
  g.name = "ScoreCapsule";
  add(g, new THREE.CapsuleGeometry(0.44, 0.58, 10, 24), WHITE, [0, 0, 0]);
  add(g, new THREE.SphereGeometry(0.12, 12, 8), WHITE, [-0.18, 0.42, 0.3], [0, 0, 0], [1.2, 0.6, 0.6]);
  return g;
}

/** 6. Tiny toy plant in a terracotta pot. */
function makePlant() {
  const g = group();
  g.name = "Plant";
  add(g, new THREE.CylinderGeometry(0.22, 0.17, 0.32, 14), POT, [0, 0.16, 0]);
  add(g, new THREE.TorusGeometry(0.225, 0.035, 8, 18), YELLOW, [0, 0.31, 0], [-Math.PI / 2, 0, 0]);
  add(g, new THREE.CylinderGeometry(0.035, 0.045, 0.28, 8), LEAF, [0, 0.42, 0]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    add(
      g,
      new THREE.SphereGeometry(0.16, 12, 8),
      i % 2 ? LEAF_LIGHT : GREEN,
      [Math.cos(a) * 0.16, 0.55 + (i % 2) * 0.07, Math.sin(a) * 0.16],
      [0, -a, 0.35],
      [1.4, 0.55, 0.9]
    );
  }
  add(g, new THREE.SphereGeometry(0.13, 12, 8), LEAF_LIGHT, [0, 0.68, 0], [0, 0, 0], [1, 1.25, 1]);
  return g;
}

/** 7. Rounded miniature stones. */
function makeStone() {
  const g = group();
  g.name = "Stone";
  add(g, new THREE.SphereGeometry(0.26, 12, 8), STONE, [0, 0.11, 0], [0, 0.4, 0], [1.3, 0.65, 1]);
  add(g, new THREE.SphereGeometry(0.16, 10, 8), STONE_LIGHT, [0.25, 0.07, 0.14], [0, 0, 0], [1.2, 0.6, 1]);
  return g;
}

/** 8. Playful miniature flower. */
function makeFlower() {
  const g = group();
  g.name = "Flower";
  add(g, new THREE.CylinderGeometry(0.022, 0.026, 0.42, 8), LEAF, [0, 0.21, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    add(
      g,
      new THREE.SphereGeometry(0.09, 10, 8),
      PINK,
      [Math.cos(a) * 0.13, 0.44, Math.sin(a) * 0.13],
      [0, 0, 0],
      [1.2, 0.5, 1.2]
    );
  }
  add(g, new THREE.SphereGeometry(0.08, 10, 8), YELLOW, [0, 0.46, 0], [0, 0, 0], [1, 0.7, 1]);
  return g;
}

/** 9. 4-point sparkle for pop, hop and win bursts. */
function makeSparkle() {
  const g = group();
  g.name = "Sparkle";
  const s = new THREE.Shape();
  const outer = 0.22;
  const inner = 0.07;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  add(g, extrudeFlat(s, 0.04, 0.01), YELLOW);
  return g;
}

const models = {
  "board.glb": makeBoard(),
  "cell-pad.glb": makeCellPad(),
  "mark-x.glb": makeMarkX(),
  "mark-o.glb": makeMarkO(),
  "score-capsule.glb": makeScoreCapsule(),
  "plant.glb": makePlant(),
  "stone.glb": makeStone(),
  "flower.glb": makeFlower(),
  "sparkle.glb": makeSparkle(),
};

await mkdir(OUT, { recursive: true });
for (const old of ["socket.glb", "coin-sol.glb", "coin-tide.glb"]) {
  await unlink(resolve(OUT, old)).catch(() => undefined);
}

const exporter = new GLTFExporter();
for (const [name, object] of Object.entries(models)) {
  const result = await new Promise((resolvePromise, reject) => {
    exporter.parse(object, resolvePromise, reject, { binary: true, onlyVisible: true });
  });
  await writeFile(resolve(OUT, name), Buffer.from(result));
  console.log(`wrote ${name} (${result.byteLength} bytes)`);
}
