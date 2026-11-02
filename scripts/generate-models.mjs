/**
 * Generates the modern miniature-garden GLB model library for Triad.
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

const mat = (name, color, roughness = 0.5, metalness = 0) =>
  new THREE.MeshStandardMaterial({ name, color, roughness, metalness });

// Ceramic board + wood + brass (warm satin stoneware, walnut, brushed brass)
const IVORY = mat("ivory", 0xf6f1e7, 0.38);
const IVORY_SHADE = mat("ivory-shade", 0xe7dbc4, 0.5);
const PAD = mat("pad", 0xfbf5e8, 0.38);
const WOOD = mat("wood", 0x6b452e, 0.55);
const WOOD_DARK = mat("wood-dark", 0x543722, 0.6);
const WOOD_LIGHT = mat("wood-light", 0x8a5f3f, 0.58);
const BRASS = mat("brass", 0xd8b36a, 0.25, 0.85);
const BRASS_LIGHT = mat("brass-light", 0xeccf8f, 0.22, 0.8);

// Pieces
const BLUE = mat("blue", 0x2c7af6, 0.14, 0.06);
const BLUE_DARK = mat("blue-dark", 0x1b5bd6, 0.2);
const PINK = mat("pink", 0xf2687d, 0.32);
const PINK_DARK = mat("pink-dark", 0xd94f68, 0.38);
const PIECE_HIGHLIGHT = mat("highlight", 0xffffff, 0.25);

// Figurine (body / foot tinted at runtime per player)
const FIG_BODY = mat("body", 0x4d8dff, 0.32);
const FIG_BELLY = mat("belly", 0xfff8ee, 0.5);
const FIG_FOOT = mat("foot", 0x1f5fd0, 0.4);
const FIG_EYE = mat("eye", 0x243352, 0.22);
const FIG_EYE_WHITE = mat("eye-white", 0xffffff, 0.25);
const FIG_CHEEK = mat("cheek", 0xff9dbd, 0.6);
const FIG_SPROUT = mat("sprout", 0x6fbf73, 0.6);
const FIG_SPROUT_LIGHT = mat("sprout-light", 0x9ade8c, 0.6);

// Garden
const GREEN = mat("green", 0x63b56c, 0.8);
const GREEN_DEEP = mat("green-deep", 0x4a9c5c, 0.82);
const LEAF = mat("leaf", 0x4ea862, 0.72);
const LEAF_LIGHT = mat("leaf-light", 0x8fd67c, 0.72);
const SAGE = mat("sage", 0x8cc7a4, 0.62);
const SAGE_DEEP = mat("sage-deep", 0x63ab8c, 0.64);
const STONE = mat("stone", 0xcfc9bc, 0.9);
const STONE_LIGHT = mat("stone-light", 0xe7e1d5, 0.9);
const POT = mat("pot", 0xe7a67d, 0.7);
const POT_CREAM = mat("pot-cream", 0xf6ead8, 0.55);
const SOIL = mat("soil", 0x7a5540, 0.95);
const PETAL_PINK = mat("petal-pink", 0xff7fae, 0.5);
const PETAL_SOFT = mat("petal-soft", 0xffb2cd, 0.52);
const YELLOW = mat("yellow", 0xffd166, 0.45);
const WIRE = mat("wire", 0x4a3b2f, 0.7);
const BULB = new THREE.MeshStandardMaterial({
  name: "bulb",
  color: 0xffe394,
  emissive: 0xffe394,
  emissiveIntensity: 1.6,
  roughness: 0.35,
});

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

function extrudeFlat(shape, depth, bevel = 0.04, curveSegments = 6) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

const CELL_SPACING = 1.55;

/** 1. Ivory ceramic board on a walnut plinth with brass corner rivets. */
function makeBoard() {
  const g = group();
  g.name = "Board";

  // Two-tier walnut base
  add(g, extrudeFlat(roundedSquare(6.12, 0.92), 0.32, 0.05, 8), WOOD, [0, -0.76, 0]);
  add(g, extrudeFlat(roundedSquare(5.86, 0.84), 0.08, 0.03, 8), WOOD_DARK, [0, -0.86, 0]);

  // Recess floor (warm shaded ivory)
  add(g, extrudeFlat(roundedSquare(5.64, 0.78), 0.2, 0.04), IVORY_SHADE, [0, -0.34, 0]);

  // Ceramic top frame with nine rounded-square wells
  const frame = roundedSquare(5.65, 0.78);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const x = (col - 1) * CELL_SPACING;
      const z = (row - 1) * CELL_SPACING;
      frame.holes.push(roundedHole(x, -z, 1.36, 0.3));
    }
  }
  add(g, extrudeFlat(frame, 0.36, 0.05, 8), IVORY, [0, -0.02, 0]);

  // Brass corner rivets
  for (const [x, z] of [
    [-2.36, -2.36],
    [2.36, -2.36],
    [2.36, 2.36],
    [-2.36, 2.36],
  ]) {
    add(g, new THREE.CylinderGeometry(0.115, 0.13, 0.05, 18), BRASS, [x, 0.4, z]);
    add(g, new THREE.SphereGeometry(0.07, 14, 10), BRASS_LIGHT, [x, 0.43, z], [0, 0, 0], [1, 0.55, 1]);
  }

  // Subtle brass dots along the frame mid-edges
  for (const [x, z] of [
    [-2.08, -2.08],
    [2.08, -2.08],
    [2.08, 2.08],
    [-2.08, 2.08],
  ]) {
    add(g, new THREE.SphereGeometry(0.045, 10, 8), BRASS_LIGHT, [x, 0.395, z], [0, 0, 0], [1, 0.5, 1]);
  }
  return g;
}

/** 2. Individual ceramic cell pad that lifts on hover and shakes on invalid moves. */
function makeCellPad() {
  const g = group();
  g.name = "CellPad";
  add(g, extrudeFlat(roundedSquare(1.16, 0.25), 0.055, 0.018), PAD, [0, 0, 0]);
  return g;
}

/** 3. Glossy electric-blue plus / cross piece. */
function makeMarkX() {
  const g = group();
  g.name = "MarkX";
  const barGeo = new THREE.CapsuleGeometry(0.165, 0.9, 10, 18);
  add(g, barGeo, BLUE, [0, 0.26, 0], [Math.PI / 2, 0, 0]);
  add(g, barGeo, BLUE, [0, 0.26, 0], [Math.PI / 2, 0, Math.PI / 2]);
  add(g, new THREE.SphereGeometry(0.215, 18, 12), BLUE_DARK, [0, 0.25, 0], [0, 0, 0], [1, 0.6, 1]);
  add(g, new THREE.SphereGeometry(0.085, 12, 10), BLUE, [0, 0.33, 0], [0, 0, 0], [1, 0.6, 1]);
  // Glossy highlights
  add(g, new THREE.SphereGeometry(0.062, 12, 8), PIECE_HIGHLIGHT, [-0.2, 0.44, -0.33], [0, 0, 0], [2.1, 0.35, 0.9]);
  add(g, new THREE.SphereGeometry(0.05, 12, 8), PIECE_HIGHLIGHT, [0.33, 0.43, 0.14], [0, 0, 0], [1.8, 0.35, 0.8]);
  return g;
}

/** 4. Inflated candy-pink rubber ring. */
function makeMarkO() {
  const g = group();
  g.name = "MarkO";
  const ring = new THREE.TorusGeometry(0.42, 0.195, 26, 48);
  add(g, ring, PINK, [0, 0.24, 0], [-Math.PI / 2, 0, 0], [1, 1, 0.86]);
  add(g, new THREE.TorusGeometry(0.42, 0.07, 14, 40), PINK_DARK, [0, 0.135, 0], [-Math.PI / 2, 0, 0], [1, 1, 0.86]);
  add(g, new THREE.SphereGeometry(0.1, 14, 10), PIECE_HIGHLIGHT, [-0.32, 0.385, -0.3], [0, 0, 0], [1.7, 0.38, 0.85]);
  add(g, new THREE.SphereGeometry(0.06, 12, 8), PIECE_HIGHLIGHT, [0.26, 0.39, 0.3], [0, 0, 0], [1.5, 0.35, 0.8]);
  return g;
}

/**
 * 5. Cute garden mascot figurine with an articulated pivot rig:
 * root "Figurine" → "body" (lean/breath) → "leftArm"/"rightArm" (shoulder
 * pivots), "faceGroup" → "eyeLeft"/"eyeRight" (blink pivots), "topper"
 * (secondary-motion sprout). Feet stay on the root so the body can lean
 * without sliding. Positions below are relative to each pivot.
 */
function pivot(name, x, y, z) {
  const p = new THREE.Group();
  p.name = name;
  p.position.set(x, y, z);
  return p;
}

function makeFigurine() {
  const g = group();
  g.name = "Figurine";

  // Feet stay planted on the root.
  add(g, new THREE.SphereGeometry(0.17, 16, 12), FIG_FOOT, [-0.21, 0.095, 0.1], [0, 0.2, 0], [1.1, 0.62, 1.25]);
  add(g, new THREE.SphereGeometry(0.17, 16, 12), FIG_FOOT, [0.21, 0.095, 0.1], [0, -0.2, 0], [1.1, 0.62, 1.25]);

  // Body pivot near the hips (abs y 0.18); children are offset from it.
  const body = pivot("body", 0, 0.18, 0);
  g.add(body);

  // Round body + belly
  add(body, new THREE.SphereGeometry(0.5, 28, 22), FIG_BODY, [0, 0.44, 0], [0, 0, 0], [1, 1.08, 0.86]);
  add(body, new THREE.SphereGeometry(0.31, 22, 16), FIG_BELLY, [0, 0.34, 0.25], [0, 0, 0], [1, 1.02, 0.55]);

  // Arms on shoulder pivots (abs ±0.47, 0.58, 0.02 → rel body ±0.47, 0.40, 0.02).
  const leftArm = pivot("leftArm", -0.47, 0.4, 0.02);
  add(leftArm, new THREE.SphereGeometry(0.15, 16, 12), FIG_BODY, [-0.02, 0.18, 0], [0, 0, -0.5], [0.72, 1.15, 0.8]);
  body.add(leftArm);
  const rightArm = pivot("rightArm", 0.47, 0.4, 0.02);
  add(rightArm, new THREE.SphereGeometry(0.15, 16, 12), FIG_BODY, [0.02, 0.18, 0], [0, 0, 0.5], [0.72, 1.15, 0.8]);
  body.add(rightArm);

  // Face pivot (abs y 0.78, z 0.20 → rel body 0, 0.60, 0.20).
  const face = pivot("faceGroup", 0, 0.6, 0.2);
  body.add(face);
  for (const side of [-1, 1]) {
    const eye = pivot(side < 0 ? "eyeLeft" : "eyeRight", side * 0.17, 0.04, 0.185);
    add(eye, new THREE.SphereGeometry(0.115, 18, 14), FIG_EYE_WHITE, [0, 0, 0], [0, 0, 0], [0.9, 1.05, 0.55]);
    add(eye, new THREE.SphereGeometry(0.062, 14, 12), FIG_EYE, [-side * 0.01, 0.005, 0.07], [0, 0, 0], [1, 1.05, 0.55]);
    add(eye, new THREE.SphereGeometry(0.025, 10, 8), FIG_EYE_WHITE, [-side * 0.025, 0.04, 0.1], [0, 0, 0], [1, 1, 0.6]);
    face.add(eye);
    // Cheek blush rides the face group but not the blink scale.
    add(face, new THREE.SphereGeometry(0.07, 12, 10), FIG_CHEEK, [side * 0.32, -0.09, 0.1], [0, 0, 0], [1.25, 0.72, 0.42]);
  }
  // Smile
  add(
    face,
    new THREE.TorusGeometry(0.095, 0.022, 8, 18, Math.PI),
    FIG_EYE,
    [0, -0.01, 0.23],
    [0, 0, Math.PI],
    [1, 0.8, 1]
  );

  // Topper (sprout) on its own spring pivot (abs y 1.19 → rel body 1.01).
  const topper = pivot("topper", 0, 1.01, 0);
  add(topper, new THREE.CylinderGeometry(0.032, 0.042, 0.16, 10), FIG_SPROUT, [0, 0.18, 0]);
  add(topper, new THREE.SphereGeometry(0.14, 14, 10), FIG_SPROUT, [-0.13, 0.12, 0], [0, 0, 0.6], [1.35, 0.55, 0.8]);
  add(topper, new THREE.SphereGeometry(0.13, 14, 10), FIG_SPROUT_LIGHT, [0.13, 0.13, 0], [0, 0, -0.6], [1.35, 0.55, 0.8]);
  add(topper, new THREE.SphereGeometry(0.095, 12, 10), FIG_SPROUT_LIGHT, [0, 0.11, 0.02], [0, 0, 0], [1, 1, 0.9]);
  body.add(topper);
  return g;
}

/** 6. Leafy potted plant. */
function makePlant() {
  const g = group();
  g.name = "Plant";
  add(g, new THREE.CylinderGeometry(0.24, 0.18, 0.34, 18), POT, [0, 0.17, 0]);
  add(g, new THREE.TorusGeometry(0.245, 0.042, 10, 22), POT_CREAM, [0, 0.335, 0], [-Math.PI / 2, 0, 0]);
  add(g, new THREE.CylinderGeometry(0.21, 0.21, 0.04, 16), SOIL, [0, 0.34, 0]);
  add(g, new THREE.CylinderGeometry(0.035, 0.048, 0.32, 10), LEAF, [0, 0.5, 0]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    add(
      g,
      new THREE.SphereGeometry(0.17, 14, 10),
      i % 2 ? LEAF_LIGHT : GREEN,
      [Math.cos(a) * 0.17, 0.64 + (i % 2) * 0.07, Math.sin(a) * 0.17],
      [0, -a, 0.42],
      [1.45, 0.52, 0.92]
    );
  }
  add(g, new THREE.SphereGeometry(0.145, 14, 10), LEAF_LIGHT, [0, 0.8, 0], [0, 0, 0], [1, 1.28, 1]);
  add(g, new THREE.SphereGeometry(0.1, 12, 8), LEAF, [0.16, 0.84, 0.08], [0, 0, -0.5], [1.2, 0.6, 0.9]);
  return g;
}

/** 7. Potted succulent with a rosette of fat sage leaves. */
function makeSucculent() {
  const g = group();
  g.name = "Succulent";
  add(g, new THREE.CylinderGeometry(0.3, 0.22, 0.36, 20), POT_CREAM, [0, 0.18, 0]);
  add(g, new THREE.TorusGeometry(0.3, 0.05, 10, 24), POT, [0, 0.365, 0], [-Math.PI / 2, 0, 0]);
  add(g, new THREE.CylinderGeometry(0.265, 0.265, 0.05, 18), SOIL, [0, 0.385, 0]);
  for (let ring = 0; ring < 3; ring++) {
    const count = 8 - ring * 2;
    const radius = 0.2 - ring * 0.06;
    const y = 0.46 + ring * 0.085;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.45;
      add(
        g,
        new THREE.SphereGeometry(0.13 - ring * 0.02, 16, 12),
        ring === 0 ? SAGE_DEEP : ring === 1 ? SAGE : LEAF_LIGHT,
        [Math.cos(a) * radius, y, Math.sin(a) * radius],
        [0, -a, 0.5 - ring * 0.15],
        [1.55 - ring * 0.25, 0.52, 0.95]
      );
    }
  }
  add(g, new THREE.SphereGeometry(0.115, 16, 12), LEAF_LIGHT, [0, 0.68, 0], [0, 0, 0], [1, 1.15, 1]);
  add(g, new THREE.SphereGeometry(0.07, 12, 10), PETAL_SOFT, [0.02, 0.78, 0], [0, 0, 0], [1, 1, 1]);
  return g;
}

/** 8. Full rounded bush with a few blossoms. */
function makeBush() {
  const g = group();
  g.name = "Bush";
  add(g, new THREE.SphereGeometry(0.56, 22, 18), GREEN, [0, 0.44, 0], [0, 0, 0], [1.05, 0.9, 1]);
  add(g, new THREE.SphereGeometry(0.42, 20, 16), GREEN_DEEP, [-0.44, 0.34, 0.08], [0, 0, 0], [1, 0.9, 1]);
  add(g, new THREE.SphereGeometry(0.4, 20, 16), LEAF, [0.44, 0.33, -0.06], [0, 0, 0], [1, 0.92, 1]);
  add(g, new THREE.SphereGeometry(0.36, 20, 16), LEAF_LIGHT, [0.06, 0.78, 0.06], [0, 0, 0], [1.05, 0.88, 1]);
  add(g, new THREE.SphereGeometry(0.27, 18, 14), LEAF_LIGHT, [-0.32, 0.62, -0.22], [0, 0, 0], [1, 0.9, 1]);
  // Blossoms
  for (const [x, y, z, c] of [
    [0.28, 0.68, 0.34, PETAL_PINK],
    [-0.28, 0.52, 0.42, PETAL_SOFT],
    [0.48, 0.46, 0.14, YELLOW],
    [-0.05, 0.46, 0.52, PETAL_PINK],
  ]) {
    add(g, new THREE.SphereGeometry(0.07, 10, 8), c, [x, y, z], [0, 0, 0], [1, 0.75, 0.8]);
  }
  return g;
}

/** 9. Low wooden garden fence segment (2 units long). */
function makeFence() {
  const g = group();
  g.name = "Fence";
  for (const x of [-0.86, 0.86]) {
    add(g, new THREE.CapsuleGeometry(0.085, 0.62, 8, 14), WOOD_LIGHT, [x, 0.4, 0]);
    add(g, new THREE.SphereGeometry(0.1, 14, 10), WOOD_LIGHT, [x, 0.83, 0], [0, 0, 0], [1, 0.8, 1]);
  }
  for (const y of [0.32, 0.58]) {
    add(g, new THREE.CapsuleGeometry(0.052, 1.72, 8, 12), WOOD_LIGHT, [0, y, 0], [0, 0, Math.PI / 2]);
  }
  return g;
}

/** 10. String of glowing fairy lights strung between two wooden posts. */
function makeFairyLights() {
  const g = group();
  g.name = "FairyLights";
  for (const x of [-2.2, 2.2]) {
    add(g, new THREE.CylinderGeometry(0.065, 0.085, 1.18, 12), WOOD_LIGHT, [x, 0.6, 0]);
    add(g, new THREE.SphereGeometry(0.105, 16, 12), WOOD, [x, 1.24, 0]);
    add(g, new THREE.CylinderGeometry(0.15, 0.18, 0.08, 14), WOOD_DARK, [x, 0.04, 0]);
  }
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.2, 1.22, 0),
    new THREE.Vector3(-1.15, 0.93, 0.06),
    new THREE.Vector3(0, 0.78, 0.1),
    new THREE.Vector3(1.15, 0.93, 0.06),
    new THREE.Vector3(2.2, 1.22, 0),
  ]);
  add(g, new THREE.TubeGeometry(curve, 36, 0.024, 6, false), WIRE);
  const bulbGeo = new THREE.SphereGeometry(0.088, 14, 12);
  const capGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.07, 8);
  for (let i = 0; i < 9; i++) {
    const t = 0.07 + (i / 8) * 0.86;
    const pt = curve.getPoint(t);
    add(g, capGeo, WIRE, [pt.x, pt.y - 0.03, pt.z]);
    add(g, bulbGeo, BULB, [pt.x, pt.y - 0.13, pt.z], [0, 0, 0], [1, 1.15, 1]);
  }
  return g;
}

/** 11. Rounded miniature stones. */
function makeStone() {
  const g = group();
  g.name = "Stone";
  add(g, new THREE.SphereGeometry(0.26, 14, 10), STONE, [0, 0.11, 0], [0, 0.4, 0], [1.3, 0.65, 1]);
  add(g, new THREE.SphereGeometry(0.16, 12, 8), STONE_LIGHT, [0.25, 0.07, 0.14], [0, 0, 0], [1.2, 0.6, 1]);
  add(g, new THREE.SphereGeometry(0.1, 10, 8), STONE, [-0.24, 0.05, 0.18], [0, 0, 0], [1, 0.7, 1]);
  return g;
}

/** 12. Playful miniature pink flower cluster. */
function makeFlower() {
  const g = group();
  g.name = "Flower";
  add(g, new THREE.CylinderGeometry(0.024, 0.03, 0.44, 8), LEAF, [0, 0.22, 0]);
  add(g, new THREE.SphereGeometry(0.1, 10, 8), LEAF_LIGHT, [0.09, 0.18, 0.02], [0, 0, -0.6], [1.4, 0.4, 0.8]);
  add(g, new THREE.SphereGeometry(0.09, 10, 8), LEAF, [-0.08, 0.25, 0.03], [0, 0, 0.6], [1.3, 0.4, 0.8]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    add(
      g,
      new THREE.SphereGeometry(0.095, 12, 10),
      i % 2 ? PETAL_PINK : PETAL_SOFT,
      [Math.cos(a) * 0.14, 0.46, Math.sin(a) * 0.14],
      [0, 0, 0],
      [1.25, 0.48, 1.25]
    );
  }
  add(g, new THREE.SphereGeometry(0.085, 12, 10), YELLOW, [0, 0.48, 0], [0, 0, 0], [1, 0.72, 1]);
  // Small side bud
  add(g, new THREE.CylinderGeometry(0.02, 0.024, 0.26, 6), LEAF, [0.15, 0.13, 0.08], [0.35, 0, -0.35]);
  add(g, new THREE.SphereGeometry(0.075, 10, 8), PETAL_PINK, [0.19, 0.28, 0.11], [0, 0, 0], [1, 0.7, 1]);
  return g;
}

/** 13. 4-point sparkle for pop, hop and win bursts. */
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
  "figurine.glb": makeFigurine(),
  "plant.glb": makePlant(),
  "succulent.glb": makeSucculent(),
  "bush.glb": makeBush(),
  "fence.glb": makeFence(),
  "fairy-lights.glb": makeFairyLights(),
  "stone.glb": makeStone(),
  "flower.glb": makeFlower(),
  "sparkle.glb": makeSparkle(),
};

await mkdir(OUT, { recursive: true });
for (const old of ["socket.glb", "coin-sol.glb", "coin-tide.glb", "score-capsule.glb"]) {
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
