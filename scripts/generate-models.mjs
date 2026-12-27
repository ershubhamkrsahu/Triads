/**
 * Generates the handcrafted miniature-garden GLB model library for Triad.
 * Run: npm run models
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

// Ceramic board + walnut + brushed brass
const IVORY = mat("ivory", 0xf7f2e8, 0.34);
const IVORY_SHADE = mat("ivory-shade", 0xe6dac3, 0.52);
const IVORY_AO = mat("ivory-ao", 0xd6c7ac, 0.62);
const PAD = mat("pad", 0xfcf7ec, 0.35);
const WOOD = mat("wood", 0x5e3b28, 0.54);
const WOOD_DARK = mat("wood-dark", 0x452a1b, 0.6);
const WOOD_LIGHT = mat("wood-light", 0x875c3e, 0.56);
const BRASS = mat("brass", 0xd8b36a, 0.24, 0.85);
const BRASS_LIGHT = mat("brass-light", 0xedd195, 0.2, 0.84);

// Heirloom pieces
const BLUE = mat("blue", 0x2874f0, 0.12, 0.06);
const BLUE_DARK = mat("blue-dark", 0x1a56c4, 0.2, 0.08);
const PINK = mat("pink", 0xf05d74, 0.24, 0.02);
const PEARL = mat("pearl", 0xfffdf7, 0.22, 0.04);
const PIECE_HIGHLIGHT = mat("highlight", 0xffffff, 0.2);

// Matte-clay figurines (Pip & Momo)
const CLAY_BLUE = mat("clay-blue", 0x4688f4, 0.62);
const CLAY_BLUE_FOOT = mat("clay-blue-foot", 0x1f59c4, 0.68);
const CLAY_PINK = mat("clay-pink", 0xf2687d, 0.62);
const CLAY_PINK_FOOT = mat("clay-pink-foot", 0xc9425c, 0.68);
const FIG_BELLY = mat("belly", 0xfff8ee, 0.72);
const FIG_SCARF = mat("scarf", 0xf7efe0, 0.78);
const FIG_CAPE = mat("cape", 0x6ba278, 0.75);
const FIG_CAPE_LIGHT = mat("cape-light", 0x91c69b, 0.74);
const FIG_EYE = mat("eye", 0x1e2b48, 0.16);
const FIG_EYE_WHITE = mat("eye-white", 0xffffff, 0.18);
const FIG_CHEEK = mat("cheek", 0xff9bbb, 0.68);
const TOPPER_BLUE = mat("topper-blue", 0x2874f0, 0.3);
const TOPPER_BLUE_GLOW = mat("topper-blue-glow", 0x9ec5ff, 0.32);
const TOPPER_PINK = mat("topper-pink", 0xf05d74, 0.34);
const TOPPER_GOLD = mat("topper-gold", 0xffd166, 0.38);

// Garden palette
const GREEN = mat("green", 0x61ad6a, 0.78);
const GREEN_DEEP = mat("green-deep", 0x478c56, 0.82);
const LEAF = mat("leaf", 0x4fa35f, 0.72);
const LEAF_LIGHT = mat("leaf-light", 0x92d47b, 0.72);
const OLIVE = mat("olive", 0x769f5c, 0.8);
const MOSS = mat("moss", 0x6d8e52, 0.9);
const SAGE = mat("sage", 0x89c4a0, 0.64);
const SAGE_DEEP = mat("sage-deep", 0x60a384, 0.66);
const STONE = mat("stone", 0xc8c0b1, 0.9);
const STONE_LIGHT = mat("stone-light", 0xe2dbce, 0.88);
const STONE_DARK = mat("stone-dark", 0xa89f8f, 0.92);
const POT = mat("pot", 0xd7825a, 0.74);
const POT_RIM = mat("pot-rim", 0xe69b75, 0.7);
const POT_CREAM = mat("pot-cream", 0xf4e8d5, 0.58);
const SOIL = mat("soil", 0x634432, 0.96);
const PETAL_PINK = mat("petal-pink", 0xff82ae, 0.52);
const PETAL_SOFT = mat("petal-soft", 0xffbfd5, 0.54);
const PETAL_DAISY = mat("petal-daisy", 0xfffcf4, 0.5);
const LAVENDER = mat("lavender", 0x9b89d9, 0.56);
const YELLOW = mat("yellow", 0xffd166, 0.45);
const WIRE = mat("wire", 0x47382b, 0.72);
const WATER = mat("water", 0x8ccbe0, 0.14, 0.08);
const MUSHROOM_CAP = mat("mushroom-cap", 0xde6855, 0.54);
const MUSHROOM_STEM = mat("mushroom-stem", 0xf8efe0, 0.74);
const BUTTERFLY_CREAM = mat("butterfly-cream", 0xffe8a3, 0.42);
const BUTTERFLY_CORAL = mat("butterfly-coral", 0xff9eb3, 0.42);

const BULB = new THREE.MeshStandardMaterial({
  name: "bulb",
  color: 0xffe394,
  emissive: 0xffe394,
  emissiveIntensity: 1.65,
  roughness: 0.35,
});

const LANTERN_CORE = new THREE.MeshStandardMaterial({
  name: "lantern-core",
  color: 0xfff3cb,
  emissive: 0xffd97d,
  emissiveIntensity: 1.5,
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

function pivot(name, x, y, z) {
  const p = new THREE.Group();
  p.name = name;
  p.position.set(x, y, z);
  return p;
}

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

function extrudeFlat(shape, depth, bevel = 0.04, curveSegments = 8, bevelSegments = 3) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
    curveSegments,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

const CELL_SPACING = 1.55;

/** 1. Multi-tiered beveled walnut plinth, brushed-brass trim strips, stoneware slab with sculpted wells. */
function makeBoard() {
  const g = group();
  g.name = "Board";

  // Two-tier walnut plinth with deep foot
  add(g, extrudeFlat(roundedSquare(6.22, 0.96), 0.32, 0.06, 6, 2), WOOD, [0, -0.76, 0]);
  add(g, extrudeFlat(roundedSquare(5.94, 0.86), 0.1, 0.035, 6, 2), WOOD_DARK, [0, -0.88, 0]);

  // Thin brushed-brass trim collar wrapping the walnut/stoneware seam
  const brassCollar = roundedSquare(5.84, 0.82);
  brassCollar.holes.push(roundedHole(0, 0, 5.68, 0.77));
  add(g, extrudeFlat(brassCollar, 0.065, 0.012, 6, 1), BRASS, [0, -0.4, 0]);

  // Recess stoneware floor
  add(g, extrudeFlat(roundedSquare(5.64, 0.78), 0.2, 0.04, 5, 2), IVORY_SHADE, [0, -0.34, 0]);

  // Subtle AO darkening frames + brass center inlay inside each basin
  const aoGeo = extrudeFlat(
    (() => {
      const s = roundedSquare(1.38, 0.31);
      s.holes.push(roundedHole(0, 0, 1.18, 0.25));
      return s;
    })(),
    0.03,
    0.008,
    4,
    1
  );
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const x = (col - 1) * CELL_SPACING;
      const z = (row - 1) * CELL_SPACING;
      add(g, aoGeo, IVORY_AO, [x, -0.09, z]);
      if (col === 1 && row === 1) {
        add(g, new THREE.TorusGeometry(0.68, 0.018, 8, 32), BRASS_LIGHT, [x, 0.365, z], [-Math.PI / 2, 0, 0]);
      }
    }
  }

  // Glazed stoneware ceramic top frame with nine chamfered wells
  const frame = roundedSquare(5.66, 0.78);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const x = (col - 1) * CELL_SPACING;
      const z = (row - 1) * CELL_SPACING;
      frame.holes.push(roundedHole(x, -z, 1.36, 0.3));
    }
  }
  add(g, extrudeFlat(frame, 0.36, 0.055, 6, 2), IVORY, [0, -0.02, 0]);

  // Brushed-brass corner rivets & subtle alignment inlays
  for (const [x, z] of [
    [-2.38, -2.38],
    [2.38, -2.38],
    [2.38, 2.38],
    [-2.38, 2.38],
  ]) {
    add(g, new THREE.CylinderGeometry(0.115, 0.135, 0.05, 20), BRASS, [x, 0.4, z]);
    add(g, new THREE.SphereGeometry(0.068, 14, 10), BRASS_LIGHT, [x, 0.432, z], [0, 0, 0], [1, 0.52, 1]);
  }
  for (const [x, z] of [
    [0, -2.44],
    [0, 2.44],
    [-2.44, 0],
    [2.44, 0],
  ]) {
    add(g, new THREE.SphereGeometry(0.042, 10, 8), BRASS, [x, 0.4, z], [0, 0, 0], [1, 0.45, 1]);
  }
  return g;
}

/** 2. Sculpted ceramic well pad with soft top cushion. */
function makeCellPad() {
  const g = group();
  g.name = "CellPad";
  add(g, extrudeFlat(roundedSquare(1.16, 0.25), 0.055, 0.022, 8, 3), PAD, [0, 0, 0]);
  return g;
}

/** 3. Heirloom cobalt porcelain + token on brushed-brass collar with pearl center pip. */
function makeMarkX() {
  const g = group();
  g.name = "MarkX";

  // Brushed-brass base collar
  add(g, new THREE.CylinderGeometry(0.42, 0.45, 0.055, 28), BRASS, [0, 0.04, 0]);
  add(g, new THREE.TorusGeometry(0.42, 0.02, 10, 28), BRASS_LIGHT, [0, 0.068, 0], [-Math.PI / 2, 0, 0]);

  // Sculpted cushion-beveled + cross in glossy cobalt porcelain
  const arm = 0.47;
  const halfW = 0.145;
  const c = new THREE.Shape();
  c.moveTo(-halfW, arm);
  c.lineTo(halfW, arm);
  c.lineTo(halfW, halfW);
  c.lineTo(arm, halfW);
  c.lineTo(arm, -halfW);
  c.lineTo(halfW, -halfW);
  c.lineTo(halfW, -arm);
  c.lineTo(-halfW, -arm);
  c.lineTo(-halfW, -halfW);
  c.lineTo(-arm, -halfW);
  c.lineTo(-arm, halfW);
  c.lineTo(-halfW, halfW);
  c.closePath();

  add(g, extrudeFlat(c, 0.18, 0.06, 6, 4), BLUE, [0, 0.125, 0]);

  // Recessed brass bezel & pearl ivory center pip
  add(g, new THREE.CylinderGeometry(0.145, 0.155, 0.03, 22), BLUE_DARK, [0, 0.355, 0]);
  add(g, new THREE.TorusGeometry(0.11, 0.018, 10, 24), BRASS_LIGHT, [0, 0.372, 0], [-Math.PI / 2, 0, 0]);
  add(g, new THREE.SphereGeometry(0.088, 18, 12), PEARL, [0, 0.365, 0], [0, 0, 0], [1, 0.58, 1]);

  // Subtle porcelain highlights on two arms
  add(g, new THREE.SphereGeometry(0.052, 12, 8), PIECE_HIGHLIGHT, [-0.26, 0.36, -0.02], [0, 0, 0], [1.9, 0.3, 0.85]);
  add(g, new THREE.SphereGeometry(0.045, 12, 8), PIECE_HIGHLIGHT, [0.02, 0.36, -0.26], [0, 0, 0], [0.85, 0.3, 1.8]);
  return g;
}

/** 4. Heirloom glazed coral-rose ceramic O token (single outer donut). */
function makeMarkO() {
  const g = group();
  g.name = "MarkO";

  // Sculpted coral-rose ceramic donut body (single clean outer ring)
  add(g, new THREE.TorusGeometry(0.42, 0.185, 28, 52), PINK, [0, 0.21, 0], [-Math.PI / 2, 0, 0], [1, 1, 0.88]);

  // Glossy specular highlights
  add(g, new THREE.SphereGeometry(0.085, 14, 10), PIECE_HIGHLIGHT, [-0.31, 0.36, -0.28], [0, 0, 0], [1.65, 0.34, 0.85]);
  add(g, new THREE.SphereGeometry(0.052, 12, 8), PIECE_HIGHLIGHT, [0.27, 0.362, 0.28], [0, 0, 0], [1.45, 0.32, 0.78]);
  return g;
}

/** Shared helper for sculpted eyes, cheeks, smile, arms, feet, and emoteAnchor. */
function addFigurineBaseRig({
  name,
  bodyMat,
  footMat,
  bellyMat,
  isPip,
}) {
  const g = group();
  g.name = name;

  // Articulated feet at root level so foot-taps happen without sliding body
  const leftFoot = pivot("leftFoot", -0.21, 0.085, 0.1);
  add(leftFoot, new THREE.SphereGeometry(0.165, 16, 12), footMat, [0, 0, 0], [0, 0.22, 0], [1.08, 0.58, 1.28]);
  g.add(leftFoot);

  const rightFoot = pivot("rightFoot", 0.21, 0.085, 0.1);
  add(rightFoot, new THREE.SphereGeometry(0.165, 16, 12), footMat, [0, 0, 0], [0, -0.22, 0], [1.08, 0.58, 1.28]);
  g.add(rightFoot);

  const body = pivot("body", 0, 0.17, 0);
  g.add(body);

  if (isPip) {
    // Pip: sculpted matte-clay teardrop/acorn silhouette
    add(body, new THREE.SphereGeometry(0.49, 28, 22), bodyMat, [0, 0.4, 0], [0, 0, 0], [1.02, 1.0, 0.9]);
    add(body, new THREE.SphereGeometry(0.4, 24, 18), bodyMat, [0, 0.68, -0.02], [0, 0, 0], [0.94, 0.92, 0.88]);
    add(body, new THREE.SphereGeometry(0.3, 20, 16), bellyMat, [0, 0.34, 0.27], [0, 0, 0], [0.96, 0.95, 0.48]);
    // Cozy warm-cream scarf collar + side knot tail
    add(body, new THREE.TorusGeometry(0.34, 0.075, 14, 28), FIG_SCARF, [0, 0.56, 0.02], [Math.PI / 2 + 0.1, 0, 0], [1.05, 1, 0.85]);
    add(body, new THREE.CapsuleGeometry(0.055, 0.16, 6, 10), FIG_SCARF, [0.27, 0.42, 0.25], [0.4, 0, -0.35]);
  } else {
    // Momo: sculpted plump berry silhouette
    add(body, new THREE.SphereGeometry(0.51, 28, 22), bodyMat, [0, 0.44, 0], [0, 0, 0], [1.05, 1.05, 0.9]);
    add(body, new THREE.SphereGeometry(0.31, 22, 16), bellyMat, [0, 0.36, 0.28], [0, 0, 0], [1.0, 0.98, 0.52]);
    // Leafy sage-green scalloped capelet around shoulders
    add(body, new THREE.TorusGeometry(0.36, 0.068, 12, 28), FIG_CAPE, [0, 0.54, 0.01], [Math.PI / 2 + 0.08, 0, 0], [1.04, 1, 0.82]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      add(
        body,
        new THREE.SphereGeometry(0.11, 12, 10),
        i % 2 === 0 ? FIG_CAPE : FIG_CAPE_LIGHT,
        [Math.sin(a) * 0.37, 0.49, Math.cos(a) * 0.33],
        [0.45, a, 0],
        [1.1, 0.42, 0.8]
      );
    }
  }

  // Articulated arms on shoulder pivots
  const armY = isPip ? 0.42 : 0.4;
  const leftArm = pivot("leftArm", -0.46, armY, 0.03);
  add(leftArm, new THREE.SphereGeometry(0.145, 16, 12), bodyMat, [-0.02, 0.17, 0], [0, 0, -0.5], [0.74, 1.18, 0.82]);
  body.add(leftArm);

  const rightArm = pivot("rightArm", 0.46, armY, 0.03);
  add(rightArm, new THREE.SphereGeometry(0.145, 16, 12), bodyMat, [0.02, 0.17, 0], [0, 0, 0.5], [0.74, 1.18, 0.82]);
  body.add(rightArm);

  // Face pivot with glossy eyes + catchlights + rosy cheeks + smile
  const face = pivot("faceGroup", 0, isPip ? 0.66 : 0.61, 0.22);
  body.add(face);
  for (const side of [-1, 1]) {
    const eye = pivot(side < 0 ? "eyeLeft" : "eyeRight", side * 0.165, 0.04, 0.18);
    add(eye, new THREE.SphereGeometry(0.108, 18, 14), FIG_EYE_WHITE, [0, 0, 0], [0, 0, 0], [0.92, 1.06, 0.56]);
    add(eye, new THREE.SphereGeometry(0.068, 16, 12), FIG_EYE, [-side * 0.01, 0.004, 0.062], [0, 0, 0], [1, 1.06, 0.56]);
    add(eye, new THREE.SphereGeometry(0.026, 10, 8), FIG_EYE_WHITE, [-side * 0.025, 0.038, 0.098], [0, 0, 0], [1, 1, 0.6]);
    face.add(eye);
    add(
      face,
      new THREE.SphereGeometry(0.072, 12, 10),
      FIG_CHEEK,
      [side * 0.3, -0.085, 0.09],
      [0, 0, 0],
      [1.26, 0.72, 0.44]
    );
  }
  add(face, new THREE.TorusGeometry(0.086, 0.02, 8, 18, Math.PI), FIG_EYE, [0, -0.015, 0.22], [0, 0, Math.PI], [1, 0.78, 1]);

  // Topper on its own secondary-motion spring pivot
  const topper = pivot("topper", 0, isPip ? 1.03 : 0.99, 0);
  if (isPip) {
    // Springy cobalt + crest
    add(topper, new THREE.CylinderGeometry(0.032, 0.044, 0.17, 10), TOPPER_BLUE, [0, 0.085, 0]);
    const barGeo = new THREE.CapsuleGeometry(0.055, 0.18, 6, 10);
    add(topper, barGeo, TOPPER_BLUE, [0, 0.23, 0], [0, 0, Math.PI / 2]);
    add(topper, barGeo, TOPPER_BLUE, [0, 0.23, 0], [0, 0, 0]);
    add(topper, new THREE.SphereGeometry(0.055, 10, 8), TOPPER_BLUE_GLOW, [0, 0.23, 0.04]);
  } else {
    // Bouncy coral-ring flower bud topper
    add(topper, new THREE.CylinderGeometry(0.03, 0.042, 0.15, 10), FIG_CAPE, [0, 0.075, 0]);
    add(topper, new THREE.TorusGeometry(0.115, 0.05, 12, 24), TOPPER_PINK, [0, 0.21, 0], [0.22, 0, 0]);
    add(topper, new THREE.SphereGeometry(0.068, 12, 10), TOPPER_GOLD, [0, 0.21, 0.02]);
    add(topper, new THREE.SphereGeometry(0.08, 10, 8), FIG_CAPE_LIGHT, [-0.11, 0.11, 0], [0, 0, 0.55], [1.3, 0.45, 0.8]);
  }
  body.add(topper);

  // Empty micro-emote anchor above the topper
  const emoteAnchor = pivot("emoteAnchor", 0, 1.56, 0);
  g.add(emoteAnchor);

  return g;
}

/** 5a. Cobalt Companion "Pip" */
function makeFigurineX() {
  return addFigurineBaseRig({
    name: "FigurineX",
    bodyMat: CLAY_BLUE,
    footMat: CLAY_BLUE_FOOT,
    bellyMat: FIG_BELLY,
    isPip: true,
  });
}

/** 5b. Coral Companion "Momo" */
function makeFigurineO() {
  return addFigurineBaseRig({
    name: "FigurineO",
    bodyMat: CLAY_PINK,
    footMat: CLAY_PINK_FOOT,
    bellyMat: FIG_BELLY,
    isPip: false,
  });
}

/** 6. Leafy potted plant in fluted cream ceramic pot. */
function makePlant() {
  const g = group();
  g.name = "Plant";
  add(g, new THREE.CylinderGeometry(0.24, 0.18, 0.34, 14), POT_CREAM, [0, 0.17, 0]);
  add(g, new THREE.TorusGeometry(0.245, 0.04, 10, 20), POT_CREAM, [0, 0.335, 0], [-Math.PI / 2, 0, 0]);
  add(g, new THREE.CylinderGeometry(0.21, 0.21, 0.04, 16), SOIL, [0, 0.34, 0]);
  add(g, new THREE.CylinderGeometry(0.032, 0.045, 0.32, 8), LEAF, [0, 0.5, 0]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.25;
    add(
      g,
      new THREE.SphereGeometry(0.165, 12, 10),
      i % 2 ? LEAF_LIGHT : GREEN,
      [Math.cos(a) * 0.17, 0.62 + (i % 3) * 0.055, Math.sin(a) * 0.17],
      [0, -a, 0.44],
      [1.45, 0.48, 0.92]
    );
  }
  add(g, new THREE.SphereGeometry(0.135, 12, 10), LEAF_LIGHT, [0, 0.82, 0], [0, 0, 0], [1, 1.24, 1]);
  return g;
}

/** 7. Potted rosette succulent in a fluted terracotta pot. */
function makeSucculent() {
  const g = group();
  g.name = "Succulent";
  // Fluted terracotta pot body
  add(g, new THREE.CylinderGeometry(0.3, 0.21, 0.36, 14), POT, [0, 0.18, 0]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    add(g, new THREE.CapsuleGeometry(0.025, 0.22, 4, 6), POT_RIM, [Math.cos(a) * 0.255, 0.18, Math.sin(a) * 0.255], [0, -a, -0.22]);
  }
  add(g, new THREE.TorusGeometry(0.3, 0.048, 10, 22), POT_RIM, [0, 0.365, 0], [-Math.PI / 2, 0, 0]);
  add(g, new THREE.CylinderGeometry(0.265, 0.265, 0.045, 16), SOIL, [0, 0.382, 0]);
  for (let ring = 0; ring < 3; ring++) {
    const count = 8 - ring * 2;
    const radius = 0.2 - ring * 0.058;
    const y = 0.455 + ring * 0.082;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.45;
      add(
        g,
        new THREE.SphereGeometry(0.125 - ring * 0.018, 12, 10),
        ring === 0 ? SAGE_DEEP : ring === 1 ? SAGE : LEAF_LIGHT,
        [Math.cos(a) * radius, y, Math.sin(a) * radius],
        [0, -a, 0.52 - ring * 0.14],
        [1.55 - ring * 0.25, 0.5, 0.92]
      );
    }
  }
  add(g, new THREE.SphereGeometry(0.11, 12, 10), LEAF_LIGHT, [0, 0.67, 0]);
  add(g, new THREE.SphereGeometry(0.068, 10, 8), PETAL_SOFT, [0.02, 0.77, 0]);
  return g;
}

/** 8. Multi-cluster hydrangea / boxwood shrub (overlapping organic foliage puffs, never a single sphere). */
function makeBush() {
  const g = group();
  g.name = "Bush";
  const clusters = [
    [0, 0.42, 0, 0.38, GREEN, [1.05, 0.92, 1]],
    [-0.36, 0.32, 0.16, 0.31, GREEN_DEEP, [1.05, 0.9, 1]],
    [0.37, 0.33, -0.1, 0.32, LEAF, [1, 0.9, 1.05]],
    [0.14, 0.35, 0.34, 0.28, OLIVE, [1, 0.88, 1]],
    [-0.22, 0.31, -0.32, 0.29, GREEN_DEEP, [1.05, 0.9, 1]],
    [-0.16, 0.64, 0.14, 0.27, LEAF_LIGHT, [1, 0.9, 1]],
    [0.2, 0.62, -0.06, 0.26, GREEN, [1.04, 0.88, 1]],
    [0.02, 0.76, 0.04, 0.22, LEAF_LIGHT, [1.08, 0.86, 1.02]],
    [0.44, 0.44, 0.22, 0.22, LEAF, [1, 0.88, 1]],
    [-0.44, 0.42, -0.14, 0.22, OLIVE, [1, 0.88, 1]],
  ];
  for (const [x, y, z, r, m, sc] of clusters) {
    add(g, new THREE.DodecahedronGeometry(r, 1), m, [x, y, z], [x * 0.6, z * 0.8, 0], sc);
  }
  // Hydrangea blossom clusters
  for (const [cx, cy, cz, c] of [
    [0.24, 0.64, 0.28, PETAL_SOFT],
    [-0.26, 0.52, 0.36, PETAL_PINK],
    [0.4, 0.46, -0.14, PETAL_DAISY],
    [-0.08, 0.74, 0.22, YELLOW],
  ]) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      add(g, new THREE.SphereGeometry(0.055, 8, 6), c, [cx + Math.cos(a) * 0.045, cy + (i % 2) * 0.02, cz + Math.sin(a) * 0.045]);
    }
  }
  return g;
}

/** 9. Low curving painted-wood garden fence segment. */
function makeFence() {
  const g = group();
  g.name = "Fence";
  for (const x of [-0.88, 0, 0.88]) {
    const h = x === 0 ? 0.52 : 0.64;
    add(g, new THREE.CapsuleGeometry(0.075, h, 6, 12), WOOD_LIGHT, [x, h * 0.5 + 0.08, 0]);
    if (x !== 0) {
      add(g, new THREE.SphereGeometry(0.095, 12, 10), WOOD, [x, 0.83, 0], [0, 0, 0], [1, 0.82, 1]);
    }
  }
  for (const y of [0.3, 0.58]) {
    add(g, new THREE.CapsuleGeometry(0.046, 1.76, 6, 10), WOOD_LIGHT, [0, y, 0], [0, 0, Math.PI / 2]);
  }
  return g;
}

/** 10. Draped festoon string lights between carved garden posts. */
function makeFairyLights() {
  const g = group();
  g.name = "FairyLights";
  for (const x of [-2.05, 2.05]) {
    add(g, new THREE.CylinderGeometry(0.06, 0.08, 1.16, 12), WOOD_LIGHT, [x, 0.58, 0]);
    add(g, new THREE.SphereGeometry(0.098, 14, 10), WOOD, [x, 1.2, 0]);
    add(g, new THREE.CylinderGeometry(0.14, 0.17, 0.08, 12), WOOD_DARK, [x, 0.04, 0]);
  }
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.05, 1.18, 0),
    new THREE.Vector3(-1.05, 0.92, 0.05),
    new THREE.Vector3(0, 0.78, 0.09),
    new THREE.Vector3(1.05, 0.92, 0.05),
    new THREE.Vector3(2.05, 1.18, 0),
  ]);
  add(g, new THREE.TubeGeometry(curve, 32, 0.02, 6, false), WIRE);
  const bulbGeo = new THREE.SphereGeometry(0.082, 12, 10);
  const capGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.06, 8);
  for (let i = 0; i < 9; i++) {
    const t = 0.08 + (i / 8) * 0.84;
    const pt = curve.getPoint(t);
    add(g, capGeo, WIRE, [pt.x, pt.y - 0.03, pt.z]);
    add(g, bulbGeo, BULB, [pt.x, pt.y - 0.118, pt.z], [0, 0, 0], [1, 1.15, 1]);
  }
  return g;
}

/** 11. Rounded mossy courtyard stones & pebbles. */
function makeStone() {
  const g = group();
  g.name = "Stone";
  add(g, new THREE.DodecahedronGeometry(0.24, 1), STONE, [0, 0.1, 0], [0.2, 0.4, 0], [1.32, 0.58, 1.05]);
  add(g, new THREE.DodecahedronGeometry(0.15, 1), STONE_LIGHT, [0.24, 0.065, 0.13], [0, 0.8, 0.2], [1.2, 0.56, 0.95]);
  add(g, new THREE.SphereGeometry(0.12, 10, 8), MOSS, [-0.18, 0.055, 0.14], [0, 0, 0], [1.25, 0.5, 1.05]);
  return g;
}

/** 12. Multi-species wildflower tuft (pink cosmos, white daisy, lavender sprig, buttercup). */
function makeFlower() {
  const g = group();
  g.name = "Flower";
  // Pink cosmos bloom
  add(g, new THREE.CylinderGeometry(0.022, 0.028, 0.44, 6), LEAF, [0, 0.22, 0]);
  add(g, new THREE.SphereGeometry(0.095, 10, 8), LEAF_LIGHT, [0.09, 0.18, 0.02], [0, 0, -0.6], [1.4, 0.38, 0.8]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    add(g, new THREE.SphereGeometry(0.088, 10, 8), i % 2 ? PETAL_PINK : PETAL_SOFT, [Math.cos(a) * 0.13, 0.45, Math.sin(a) * 0.13], [0, 0, 0], [1.25, 0.45, 1.25]);
  }
  add(g, new THREE.SphereGeometry(0.075, 10, 8), YELLOW, [0, 0.47, 0], [0, 0, 0], [1, 0.72, 1]);

  // White daisy sprig
  add(g, new THREE.CylinderGeometry(0.016, 0.02, 0.3, 6), LEAF, [0.16, 0.15, 0.1], [0.25, 0, -0.35]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    add(g, new THREE.SphereGeometry(0.055, 8, 6), PETAL_DAISY, [0.21 + Math.cos(a) * 0.075, 0.3, 0.14 + Math.sin(a) * 0.075], [0, 0, 0], [1.2, 0.45, 1.2]);
  }
  add(g, new THREE.SphereGeometry(0.045, 8, 6), YELLOW, [0.21, 0.31, 0.14]);

  // Lavender sprig
  add(g, new THREE.CylinderGeometry(0.015, 0.018, 0.34, 6), SAGE_DEEP, [-0.15, 0.17, 0.08], [0.18, 0, 0.3]);
  for (let k = 0; k < 3; k++) {
    add(g, new THREE.SphereGeometry(0.046, 8, 6), LAVENDER, [-0.21 - k * 0.015, 0.28 + k * 0.06, 0.11 + k * 0.015], [0, 0, 0], [0.9, 1.2, 0.9]);
  }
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
  add(g, extrudeFlat(s, 0.04, 0.01, 4, 1), YELLOW);
  return g;
}

/** 14. Irregular beveled flagstone stepping tile with moss accent. */
function makeFlagstone() {
  const g = group();
  g.name = "Flagstone";
  const s = new THREE.Shape();
  s.moveTo(-0.44, -0.3);
  s.lineTo(0.18, -0.36);
  s.lineTo(0.46, -0.06);
  s.lineTo(0.32, 0.34);
  s.lineTo(-0.24, 0.32);
  s.lineTo(-0.48, 0.04);
  s.closePath();
  add(g, extrudeFlat(s, 0.06, 0.02, 4, 2), STONE_LIGHT, [0, 0, 0]);
  add(g, new THREE.SphereGeometry(0.11, 8, 6), MOSS, [-0.36, 0.04, 0.24], [0, 0, 0], [1.3, 0.45, 0.9]);
  add(g, new THREE.DodecahedronGeometry(0.08, 0), STONE_DARK, [0.34, 0.04, -0.22], [0, 0.4, 0], [1.2, 0.5, 1]);
  return g;
}

/** 15. Miniature brass & frosted-ceramic garden lantern. */
function makeLantern() {
  const g = group();
  g.name = "Lantern";
  add(g, new THREE.CylinderGeometry(0.19, 0.22, 0.1, 10), STONE_DARK, [0, 0.05, 0]);
  add(g, new THREE.CylinderGeometry(0.14, 0.16, 0.06, 12), BRASS, [0, 0.13, 0]);
  add(g, new THREE.CylinderGeometry(0.115, 0.115, 0.24, 12), LANTERN_CORE, [0, 0.28, 0]);
  // Corner ribs
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.26, 6), BRASS, [Math.cos(a) * 0.125, 0.28, Math.sin(a) * 0.125]);
  }
  add(g, new THREE.ConeGeometry(0.2, 0.14, 12), BRASS, [0, 0.46, 0]);
  add(g, new THREE.SphereGeometry(0.045, 10, 8), BRASS_LIGHT, [0, 0.55, 0]);
  return g;
}

/** 16. Carved wooden pergola/trellis corner post wrapped with climbing vines. */
function makeTrellis() {
  const g = group();
  g.name = "Trellis";
  for (const x of [-0.42, 0.42]) {
    add(g, new THREE.CylinderGeometry(0.05, 0.06, 1.55, 8), WOOD, [x, 0.77, 0]);
    add(g, new THREE.SphereGeometry(0.07, 10, 8), WOOD_LIGHT, [x, 1.57, 0]);
  }
  for (const y of [0.48, 0.88, 1.28]) {
    add(g, new THREE.BoxGeometry(0.96, 0.045, 0.045), WOOD_LIGHT, [0, y, 0]);
  }
  for (const x of [-0.14, 0.14]) {
    add(g, new THREE.BoxGeometry(0.036, 1.1, 0.036), WOOD_LIGHT, [x, 0.88, 0]);
  }
  // Climbing ivy leaf clusters + tiny blossoms
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const x = -0.38 + t * 0.76 + Math.sin(i * 1.9) * 0.08;
    const y = 0.25 + t * 1.15;
    add(g, new THREE.SphereGeometry(0.11, 8, 6), i % 2 ? LEAF : LEAF_LIGHT, [x, y, 0.05], [0.2, i * 0.7, 0.3], [1.2, 0.55, 0.9]);
    if (i % 3 === 1) {
      add(g, new THREE.SphereGeometry(0.055, 8, 6), PETAL_SOFT, [x + 0.06, y + 0.05, 0.09]);
    }
  }
  return g;
}

/** 17. Stylized dappled garden tree for outer perimeter framing. */
function makeTree() {
  const g = group();
  g.name = "Tree";
  add(g, new THREE.CylinderGeometry(0.12, 0.2, 1.45, 10), WOOD, [0, 0.72, 0], [0, 0, 0.04]);
  add(g, new THREE.CylinderGeometry(0.06, 0.1, 0.65, 8), WOOD_LIGHT, [0.16, 1.22, 0.08], [0.2, 0, -0.55]);
  const canopy = [
    [0, 1.85, 0, 0.78, GREEN, [1.1, 0.92, 1.05]],
    [-0.52, 1.55, 0.22, 0.58, GREEN_DEEP, [1.05, 0.88, 1]],
    [0.54, 1.62, -0.16, 0.56, OLIVE, [1.05, 0.9, 1]],
    [0.12, 2.28, 0.14, 0.52, LEAF_LIGHT, [1.05, 0.86, 1.05]],
    [-0.24, 1.95, -0.4, 0.48, LEAF, [1, 0.9, 1]],
  ];
  for (const [x, y, z, r, m, sc] of canopy) {
    add(g, new THREE.DodecahedronGeometry(r, 1), m, [x, y, z], [x * 0.4, z * 0.6, 0], sc);
  }
  return g;
}

/** 18. Miniature carved wooden garden bench. */
function makeBench() {
  const g = group();
  g.name = "Bench";
  for (const x of [-0.52, 0.52]) {
    for (const z of [-0.2, 0.2]) {
      add(g, new THREE.CylinderGeometry(0.04, 0.045, 0.34, 8), WOOD_DARK, [x, 0.17, z]);
    }
    add(g, new THREE.BoxGeometry(0.06, 0.36, 0.06), WOOD_DARK, [x, 0.48, -0.22], [-0.14, 0, 0]);
  }
  for (const z of [-0.14, 0, 0.14]) {
    add(g, new THREE.BoxGeometry(1.24, 0.045, 0.11), WOOD_LIGHT, [0, 0.35, z]);
  }
  for (const y of [0.5, 0.64]) {
    add(g, new THREE.BoxGeometry(1.22, 0.085, 0.045), WOOD, [0, y, -0.23], [-0.14, 0, 0]);
  }
  return g;
}

/** 19. Tiny sage-ceramic garden watering can with brass rose spout. */
function makeWateringCan() {
  const g = group();
  g.name = "WateringCan";
  add(g, new THREE.CylinderGeometry(0.19, 0.22, 0.34, 16), SAGE_DEEP, [0, 0.17, 0]);
  add(g, new THREE.TorusGeometry(0.18, 0.025, 8, 20), SAGE, [0, 0.34, 0], [-Math.PI / 2, 0, 0]);
  // Spout + brass sprinkler rose
  add(g, new THREE.CylinderGeometry(0.025, 0.045, 0.36, 8), SAGE, [0.24, 0.24, 0], [0, 0, -0.82]);
  add(g, new THREE.CylinderGeometry(0.055, 0.025, 0.06, 10), BRASS_LIGHT, [0.39, 0.36, 0], [0, 0, -0.82]);
  // Arched handle
  add(g, new THREE.TorusGeometry(0.15, 0.024, 8, 18, Math.PI * 1.2), SAGE_DEEP, [-0.14, 0.34, 0], [0, 0, 0.85]);
  return g;
}

/** 20. Articulated garden butterfly with leftWing / rightWing pivots. */
function makeButterfly() {
  const g = group();
  g.name = "Butterfly";
  add(g, new THREE.CapsuleGeometry(0.018, 0.14, 4, 8), WIRE, [0, 0, 0], [Math.PI / 2, 0, 0]);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(0.16, 0.18, 0.24, 0.08);
  wingShape.quadraticCurveTo(0.24, -0.02, 0.13, -0.05);
  wingShape.quadraticCurveTo(0.18, -0.14, 0.08, -0.16);
  wingShape.quadraticCurveTo(0.02, -0.12, 0, -0.02);

  const wingGeo = extrudeFlat(wingShape, 0.008, 0, 6, 1);

  const leftWing = pivot("leftWing", -0.015, 0, 0);
  const lwMesh = new THREE.Mesh(wingGeo, BUTTERFLY_CREAM);
  lwMesh.scale.set(-1, 1, 1);
  leftWing.add(lwMesh);
  add(leftWing, new THREE.SphereGeometry(0.028, 6, 6), BUTTERFLY_CORAL, [-0.13, 0.01, -0.05], [0, 0, 0], [1, 0.3, 1]);
  g.add(leftWing);

  const rightWing = pivot("rightWing", 0.015, 0, 0);
  const rwMesh = new THREE.Mesh(wingGeo, BUTTERFLY_CREAM);
  rightWing.add(rwMesh);
  add(rightWing, new THREE.SphereGeometry(0.028, 6, 6), BUTTERFLY_CORAL, [0.13, 0.01, -0.05], [0, 0, 0], [1, 0.3, 1]);
  g.add(rightWing);

  return g;
}

/** 21. Tiered stylized evergreen pine tree (frames corners & snows crisply). */
function makePineTree() {
  const g = group();
  g.name = "PineTree";
  add(g, new THREE.CylinderGeometry(0.11, 0.19, 0.95, 10), WOOD_DARK, [0, 0.48, 0]);
  const tiers = [
    [0.98, 0.92, 0.95, GREEN_DEEP],
    [1.46, 0.76, 0.84, GREEN],
    [1.92, 0.58, 0.74, OLIVE],
    [2.34, 0.39, 0.62, LEAF_LIGHT],
  ];
  for (const [y, r, h, matTier] of tiers) {
    add(g, new THREE.ConeGeometry(r, h, 9), matTier, [0, y, 0], [0, y * 0.7, 0]);
  }
  return g;
}

/** 22. Curved timber garden archway with climbing ivy, blooms & twin lanterns. */
function makeArch() {
  const g = group();
  g.name = "Arch";
  for (const side of [-1, 1]) {
    add(g, new THREE.CylinderGeometry(0.07, 0.09, 1.55, 10), WOOD, [side * 0.95, 0.78, 0]);
    add(g, new THREE.CylinderGeometry(0.14, 0.16, 0.1, 10), STONE_DARK, [side * 0.95, 0.05, 0]);
    add(g, new THREE.CylinderGeometry(0.014, 0.014, 0.16, 6), BRASS, [side * 0.78, 1.48, 0]);
    add(g, new THREE.CylinderGeometry(0.07, 0.07, 0.14, 10), LANTERN_CORE, [side * 0.78, 1.35, 0]);
    add(g, new THREE.ConeGeometry(0.11, 0.08, 10), BRASS, [side * 0.78, 1.44, 0]);
  }
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.95, 1.52, 0),
    new THREE.Vector3(-0.52, 1.98, 0),
    new THREE.Vector3(0, 2.12, 0),
    new THREE.Vector3(0.52, 1.98, 0),
    new THREE.Vector3(0.95, 1.52, 0),
  ]);
  add(g, new THREE.TubeGeometry(archCurve, 24, 0.068, 8, false), WOOD_LIGHT);
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const pt = archCurve.getPoint(t);
    add(
      g,
      new THREE.DodecahedronGeometry(0.15, 0),
      i % 2 ? LEAF : LEAF_LIGHT,
      [pt.x, pt.y + 0.04, (i % 2 ? 1 : -1) * 0.06],
      [i * 0.5, t * 2, 0],
      [1.15, 0.8, 1.1]
    );
    if (i % 2 === 1) {
      add(
        g,
        new THREE.SphereGeometry(0.07, 8, 6),
        i % 4 === 1 ? PETAL_PINK : PETAL_SOFT,
        [pt.x + 0.04, pt.y + 0.1, 0.08]
      );
    }
  }
  return g;
}

/** 23. Tiered carved stoneware garden birdbath with water basin & ceramic songbird. */
function makeBirdbath() {
  const g = group();
  g.name = "Birdbath";
  add(g, new THREE.CylinderGeometry(0.28, 0.34, 0.12, 16), STONE_DARK, [0, 0.06, 0]);
  add(g, new THREE.CylinderGeometry(0.12, 0.19, 0.56, 14), STONE, [0, 0.38, 0]);
  add(g, new THREE.CylinderGeometry(0.46, 0.24, 0.16, 20), STONE_LIGHT, [0, 0.72, 0]);
  add(g, new THREE.TorusGeometry(0.44, 0.045, 10, 24), STONE_LIGHT, [0, 0.79, 0], [-Math.PI / 2, 0, 0]);
  add(g, new THREE.CylinderGeometry(0.39, 0.38, 0.04, 20), WATER, [0, 0.78, 0]);
  add(g, new THREE.SphereGeometry(0.12, 8, 6), MOSS, [-0.24, 0.08, 0.2], [0, 0, 0], [1.3, 0.5, 1]);
  add(g, new THREE.SphereGeometry(0.075, 10, 8), PEARL, [0.38, 0.85, 0.12], [0.2, 0.4, 0], [1, 0.9, 1.25]);
  add(g, new THREE.SphereGeometry(0.052, 10, 8), PEARL, [0.36, 0.92, 0.18]);
  add(g, new THREE.ConeGeometry(0.022, 0.06, 6), YELLOW, [0.34, 0.92, 0.24], [Math.PI / 2, 0, 0]);
  return g;
}

/** 24. Raised rustic timber planter bed overflowing with greenery & seasonal flowers. */
function makePlanter() {
  const g = group();
  g.name = "Planter";
  add(g, new THREE.BoxGeometry(1.16, 0.34, 0.56), WOOD, [0, 0.17, 0]);
  add(g, new THREE.BoxGeometry(1.24, 0.06, 0.64), WOOD_LIGHT, [0, 0.35, 0]);
  add(g, new THREE.BoxGeometry(1.06, 0.08, 0.46), SOIL, [0, 0.33, 0]);
  const foliageSpots = [-0.36, -0.12, 0.12, 0.36];
  foliageSpots.forEach((x, idx) => {
    add(
      g,
      new THREE.DodecahedronGeometry(0.16, 1),
      idx % 2 ? LEAF_LIGHT : GREEN,
      [x, 0.45, idx % 2 ? 0.04 : -0.04],
      [0, idx * 0.8, 0],
      [1.1, 0.85, 1.1]
    );
    add(
      g,
      new THREE.SphereGeometry(0.068, 8, 6),
      idx % 3 === 0 ? PETAL_PINK : idx % 3 === 1 ? YELLOW : PETAL_DAISY,
      [x + 0.04, 0.56, 0.05]
    );
  });
  return g;
}

/** 25. Cozy mossy garden branch with spotted storybook toadstools & fern fronds. */
function makeMushrooms() {
  const g = group();
  g.name = "Mushrooms";
  add(g, new THREE.CylinderGeometry(0.11, 0.14, 0.72, 10), WOOD_DARK, [0, 0.09, 0], [0.06, 0.3, Math.PI / 2]);
  add(g, new THREE.SphereGeometry(0.16, 10, 8), MOSS, [-0.15, 0.11, 0.08], [0, 0, 0], [1.4, 0.55, 1.1]);
  add(g, new THREE.DodecahedronGeometry(0.15, 0), LEAF, [0.24, 0.12, -0.08], [0, 0.5, 0], [1.2, 0.65, 1]);
  for (const [mx, mz, h, capR] of [
    [-0.1, -0.12, 0.24, 0.16],
    [0.14, 0.14, 0.18, 0.12],
    [-0.24, 0.15, 0.14, 0.095],
  ]) {
    add(g, new THREE.CylinderGeometry(capR * 0.28, capR * 0.36, h, 10), MUSHROOM_STEM, [mx, h * 0.5, mz]);
    add(
      g,
      new THREE.SphereGeometry(capR, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      MUSHROOM_CAP,
      [mx, h, mz],
      [0.08, mx, 0],
      [1, 0.85, 1]
    );
    add(g, new THREE.SphereGeometry(capR * 0.22, 6, 6), MUSHROOM_STEM, [mx + capR * 0.42, h + capR * 0.52, mz + capR * 0.25]);
    add(g, new THREE.SphereGeometry(capR * 0.18, 6, 6), MUSHROOM_STEM, [mx - capR * 0.35, h + capR * 0.58, mz - capR * 0.22]);
  }
  return g;
}

/** 26. Neat stacked firewood log rack with mossy corner stone. */
function makeLogPile() {
  const g = group();
  g.name = "LogPile";
  add(g, new THREE.BoxGeometry(0.84, 0.06, 0.42), WOOD_DARK, [0, 0.04, 0]);
  for (const row of [
    { y: 0.14, xs: [-0.26, -0.09, 0.09, 0.26] },
    { y: 0.28, xs: [-0.17, 0, 0.17] },
    { y: 0.41, xs: [-0.09, 0.09] },
  ]) {
    for (const x of row.xs) {
      add(g, new THREE.CylinderGeometry(0.075, 0.078, 0.44, 10), WOOD, [x, row.y, 0], [Math.PI / 2, 0, 0]);
      add(g, new THREE.CylinderGeometry(0.056, 0.056, 0.452, 8), MUSHROOM_STEM, [x, row.y, 0], [Math.PI / 2, 0, 0]);
    }
  }
  add(g, new THREE.DodecahedronGeometry(0.14, 1), STONE, [0.46, 0.08, 0.14], [0, 0.4, 0], [1.1, 0.65, 1]);
  return g;
}

/** 27. Curved wrought-brass & walnut shepherd's-crook garden lamppost. */
function makeLamppost() {
  const g = group();
  g.name = "Lamppost";
  add(g, new THREE.CylinderGeometry(0.14, 0.2, 0.14, 10), STONE_DARK, [0, 0.07, 0]);
  add(g, new THREE.CylinderGeometry(0.05, 0.075, 1.38, 10), WOOD_DARK, [0, 0.8, 0]);
  add(g, new THREE.CylinderGeometry(0.032, 0.045, 0.28, 8), BRASS, [0, 1.54, 0.08], [0.55, 0, 0]);
  add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6), BRASS, [0, 1.56, 0.18]);
  add(g, new THREE.ConeGeometry(0.14, 0.11, 10), BRASS, [0, 1.49, 0.18]);
  add(g, new THREE.SphereGeometry(0.095, 12, 10), LANTERN_CORE, [0, 1.36, 0.18]);
  add(g, new THREE.TorusGeometry(0.09, 0.016, 8, 16), BRASS_LIGHT, [0, 1.32, 0.18], [-Math.PI / 2, 0, 0]);
  return g;
}

/** 28. Low curved grass blades, fern frond & clover tuft for zero bare meadow gaps. */
function makeGrassTuft() {
  const g = group();
  g.name = "GrassTuft";
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + (i % 2) * 0.22;
    const h = 0.22 + (i % 3) * 0.07;
    add(
      g,
      new THREE.ConeGeometry(0.055, h, 5),
      i % 3 === 0 ? LEAF_LIGHT : i % 2 ? GREEN : LEAF,
      [Math.cos(a) * 0.08, h * 0.44, Math.sin(a) * 0.08],
      [Math.sin(a) * 0.34, 0, -Math.cos(a) * 0.34]
    );
  }
  add(g, new THREE.SphereGeometry(0.095, 8, 6), MOSS, [0, 0.05, 0], [0, 0, 0], [1.25, 0.45, 1.15]);
  return g;
}

const models = {
  "board.glb": makeBoard(),
  "cell-pad.glb": makeCellPad(),
  "mark-x.glb": makeMarkX(),
  "mark-o.glb": makeMarkO(),
  "figurine-x.glb": makeFigurineX(),
  "figurine-o.glb": makeFigurineO(),
  "plant.glb": makePlant(),
  "succulent.glb": makeSucculent(),
  "bush.glb": makeBush(),
  "fence.glb": makeFence(),
  "fairy-lights.glb": makeFairyLights(),
  "stone.glb": makeStone(),
  "flower.glb": makeFlower(),
  "sparkle.glb": makeSparkle(),
  "flagstone.glb": makeFlagstone(),
  "lantern.glb": makeLantern(),
  "trellis.glb": makeTrellis(),
  "tree.glb": makeTree(),
  "bench.glb": makeBench(),
  "watering-can.glb": makeWateringCan(),
  "butterfly.glb": makeButterfly(),
  "pine-tree.glb": makePineTree(),
  "arch.glb": makeArch(),
  "birdbath.glb": makeBirdbath(),
  "planter.glb": makePlanter(),
  "mushrooms.glb": makeMushrooms(),
  "log-pile.glb": makeLogPile(),
  "lamppost.glb": makeLamppost(),
  "grass-tuft.glb": makeGrassTuft(),
};

await mkdir(OUT, { recursive: true });
for (const old of ["socket.glb", "coin-sol.glb", "coin-tide.glb", "score-capsule.glb", "figurine.glb"]) {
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
