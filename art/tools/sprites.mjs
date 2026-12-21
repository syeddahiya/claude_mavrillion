// Procedural, original pixel-art sprites for Mavrillion's Lot 49.
// Conventions (see art/docs/style-guide.md):
//   * 1 art pixel = 1 virtual pixel; scene is 180 virtual px tall.
//   * Light comes from the upper left; cast shadows fall down/right.
//   * Elevated side-on (oblique) view: x is true horizontal, depth is drawn as "up the screen".
import { Img, hash2, bayer, rng } from "./raster.mjs";
import { PAL as P, CAR_PAINTS, PLAYER_PAINT, SHADOW } from "./palette.mjs";
import { text3, text5, width3, width5 } from "./font.mjs";

const ramp = (names) => names.map((n) => P[n]);

/* ------------------------------------------------------------------ vehicles */

/** 9x9 wheel; `frame` 0..3 rotates the hub spokes by 45 degrees per frame. */
export function wheel(frame = 0) {
  const g = new Img(9, 9);
  g.ellipse(4.5, 4.5, 4.5, 4.5, P.black0);
  g.ellipse(4.5, 4.5, 2.6, 2.6, P.alu1);
  g.px(4, 4, P.alu2);
  const spokes = [
    [[4, 2], [4, 6]],
    [[2, 2], [6, 6]],
    [[2, 4], [6, 4]],
    [[6, 2], [2, 6]],
  ][frame % 4];
  spokes.forEach(([x, y]) => g.px(x, y, P.alu0));
  g.px(2, 1, P.black2).px(3, 1, P.black2); // tyre sidewall glint (upper left light)
  return g;
}

/** Side-view compact hatchback facing right, 56x22. Wheels are drawn in. */
export function carSide({ paint = PLAYER_PAINT, stripe = true, frame = 0, brake = false } = {}) {
  const [d, m, l] = ramp(paint);
  const g = new Img(56, 22);
  // body silhouette
  g.poly([1, 10, 6, 8, 15, 8, 21, 2, 38, 2, 46, 8, 52, 9, 55, 11, 55, 17, 53, 18, 2, 18, 1, 16], m);
  // roof seen from slightly above + beltline highlight
  g.hline(22, 2, 16, l).hline(21, 3, 18, l);
  g.hline(6, 8, 9, l).hline(46, 8, 2, l).hline(4, 9, 49, l);
  // lower body shade
  g.rect(2, 15, 52, 2, d).hline(3, 17, 50, P.outline);
  // windows
  g.poly([17, 8, 23, 4, 29, 4, 29, 8], P.glass1);
  g.poly([31, 4, 37, 4, 43, 8, 31, 8], P.glass1);
  g.line(24, 4, 21, 7, P.glass3).line(33, 4, 36, 7, P.glass3).px(32, 5, P.glass4);
  // door seam, handle, mirror
  g.vline(30, 9, 6, d).px(26, 10, d).px(27, 10, d).rect(42, 7, 2, 2, d);
  if (stripe) g.hline(3, 12, 51, P.blue1).hline(3, 13, 51, P.blue0);
  // lights
  g.rect(53, 10, 2, 2, P.lamp);
  g.rect(1, 10, 2, 3, brake ? P.tail1 : P.tail0);
  if (brake) g.px(0, 11, P.tail1);
  // wheel arches
  [13, 44].forEach((cx) => g.ellipse(cx + 0.5, 17.5, 5.5, 5, (x, y) => (y <= 17 ? P.outline : null)));
  g.outline(P.outline);
  [13, 44].forEach((cx) => g.blit(wheel(frame), cx - 4, 13));
  return g;
}

/** Translucent ground shadow for any car (centre it under the sprite). */
export function carShadow(w = 54, h = 5) {
  return new Img(w, h).ellipse(w / 2, h / 2, w / 2, h / 2, SHADOW);
}

const REAR_MODELS = {
  sedan: { w: 24, roof: 2, win: 4, body: 6, roofInset: 4, winInset: 3 },
  hatch: { w: 23, roof: 2, win: 6, body: 5, roofInset: 4, winInset: 3 },
  suv: { w: 26, roof: 3, win: 5, body: 8, roofInset: 2, winInset: 2, rails: true },
  pickup: { w: 26, roof: 2, win: 3, body: 7, roofInset: 5, winInset: 5, bed: 5 },
  van: { w: 26, roof: 3, win: 6, body: 10, roofInset: 1, winInset: 2, split: true },
};
export const REAR_MODEL_IDS = Object.keys(REAR_MODELS);

/**
 * Rear view of a car parked nose-in (we look at its back from the drive aisle, slightly above).
 * Bottom of the sprite is where the tyres meet the asphalt.
 */
export function carRear(model = "sedan", paint = CAR_PAINTS.red, { stripe = false, brake = false } = {}) {
  const M = REAR_MODELS[model];
  const [d, m, l] = ramp(paint);
  const bumper = 3, tyre = 2;
  const h = M.roof + M.win + (M.bed ?? 0) + M.body + bumper + tyre;
  const g = new Img(M.w, h);
  let y = 0;
  // roof top (lit from above)
  g.rect(M.roofInset, y, M.w - 2 * M.roofInset, M.roof, l);
  if (M.rails) g.hline(M.roofInset, y, M.w - 2 * M.roofInset, P.alu1);
  y += M.roof;
  // rear window (slightly narrower at top)
  g.poly([M.winInset + 1, y, M.w - M.winInset - 1, y, M.w - M.winInset + 1, y + M.win, M.winInset - 1, y + M.win], m);
  g.poly([M.winInset + 2, y + 1, M.w - M.winInset - 2, y + 1, M.w - M.winInset, y + M.win, M.winInset, y + M.win], P.glass1);
  g.line(M.winInset + 3, y + M.win - 1, M.winInset + 3 + Math.min(4, M.win - 1), y + 1, P.glass3);
  y += M.win;
  if (M.bed) {
    // pickup bed seen from above: rails + dark floor
    g.rect(1, y, M.w - 2, M.bed, m);
    g.rect(3, y + 1, M.w - 6, M.bed - 1, P.black1);
    g.hline(3, y + 1, M.w - 6, P.black0);
    y += M.bed;
  }
  // trunk / tailgate face
  g.rect(0, y, M.w, M.body, m);
  g.hline(1, y, M.w - 2, l);
  g.vline(0, y, M.body, l);
  g.vline(M.w - 1, y + 1, M.body - 1, d);
  if (stripe) {
    g.vline(Math.floor(M.w / 2) - 2, 0, h - tyre - bumper, P.blue1).vline(Math.floor(M.w / 2) + 1, 0, h - tyre - bumper, P.blue1);
  }
  if (M.split) g.vline(Math.floor(M.w / 2), y + 1, M.body - 1, d);
  const tl = y + Math.max(1, Math.floor(M.body / 2) - 1);
  const tail = brake ? P.tail1 : P.tail0;
  g.rect(1, tl, 3, 2, tail).rect(M.w - 4, tl, 3, 2, tail);
  if (brake) g.px(2, tl, P.lamp).px(M.w - 3, tl, P.lamp);
  y += M.body;
  // bumper + plate
  g.rect(0, y, M.w, bumper, d);
  g.hline(0, y, M.w, m);
  const pw = 7;
  g.rect(Math.floor((M.w - pw) / 2), y, pw, 2, P.white2).hline(Math.floor((M.w - pw) / 2) + 1, y + 1, pw - 2, P.alu1);
  y += bumper;
  // tyres
  g.rect(1, y, 4, tyre, P.black0).rect(M.w - 5, y, 4, tyre, P.black0);
  g.rect(5, y, M.w - 10, 1, P.black1);
  g.outline(P.outline);
  return g;
}

/**
 * Player car at ~45 degrees (heading up-right while turning into a stall). 58x28.
 * Derived from the same footprint as the side view: the 56 px side foreshortens to ~40 px,
 * the 22 px rear to ~16 px, and the slight camera elevation lifts the far end by ~6 px.
 */
export function carTurn({ paint = PLAYER_PAINT, brake = false } = {}) {
  const [d, m, l] = ramp(paint);
  const g = new Img(58, 28);
  // roof (lit) and side glass
  g.poly([4, 10, 17, 12, 44, 6, 33, 4], l);
  g.poly([18, 12, 23, 8, 43, 5, 50, 10], P.glass1);
  g.line(26, 9, 29, 7, P.glass3).line(38, 7, 41, 6, P.glass3);
  g.line(33, 12, 35, 6, m); // B-pillar
  // side body (receding up-right)
  g.poly([17, 13, 52, 9, 56, 12, 56, 20, 17, 26], m);
  g.poly([17, 13, 52, 9, 54, 11, 17, 15], l);
  g.poly([17, 23, 56, 18, 56, 20, 17, 26], d);
  g.line(17, 19, 56, 14, P.blue1).line(17, 20, 56, 15, P.blue0);
  g.rect(55, 13, 2, 2, P.lamp);
  // rear face (foreshortened)
  g.poly([1, 13, 17, 15, 17, 26, 1, 24], m);
  g.poly([3, 10, 15, 12, 16, 15, 2, 13], P.glass1);
  g.line(5, 12, 7, 10, P.glass3);
  g.line(1, 15, 17, 17, l);
  g.vline(7, 11, 14, P.blue1).vline(10, 11, 15, P.blue1);
  const t = brake ? P.tail1 : P.tail0;
  g.rect(1, 17, 3, 2, t).rect(14, 19, 3, 2, t);
  g.poly([1, 21, 17, 23, 17, 26, 1, 24], d);
  g.rect(6, 22, 6, 2, P.white2);
  g.outline(P.outline);
  // visible wheels: rear-left (under the rear face), rear-right and front-right (foreshortened)
  g.rect(2, 25, 4, 2, P.black0);
  g.ellipse(24, 24.5, 3.5, 4, P.black0).px(24, 24, P.alu1).px(23, 24, P.alu0);
  g.ellipse(48, 19.5, 3, 4, P.black0).px(48, 19, P.alu1);
  return g;
}

/* ------------------------------------------------------------------ vegetation */

function canopy(g, blobs, seed, { bloom = false } = {}) {
  blobs.forEach(([cx, cy, rx, ry, depth = 0]) => {
    g.ellipse(cx, cy, rx, ry, (x, y, nx, ny) => {
      // per-blob lambert-ish light from the upper left, dithered into 4 steps
      let v = (-nx * 0.55 - ny * 0.8) * 0.5 + 0.5 - depth * 0.22;
      v += (bayer(x, y) - 0.5) * 0.28 + (hash2(x, y, seed) - 0.5) * 0.12;
      if (bloom && hash2(x >> 1, y >> 1, seed + 7) > 0.78 && v > 0.35) return v > 0.7 ? P.bloom2 : P.bloom1;
      if (v < 0.28) return P.leaf1;
      if (v < 0.52) return P.leaf2;
      if (v < 0.78) return P.leaf3;
      return hash2(x, y, seed + 3) > 0.85 ? P.leaf5 : P.leaf4;
    });
  });
}

/** Southern live oak: broad, low, spreading canopy. 72x50 */
export function treeLiveOak(seed = 1) {
  const g = new Img(72, 50);
  const r = rng(seed);
  // trunk + spreading limbs
  g.poly([32, 49, 40, 49, 38, 30, 35, 30], P.bark1);
  g.vline(33, 32, 17, P.bark2).vline(38, 32, 17, P.bark0);
  g.line(35, 32, 22, 22, P.bark1).line(36, 32, 23, 22, P.bark1);
  g.line(37, 31, 52, 21, P.bark1).line(37, 32, 52, 22, P.bark0);
  const blobs = [];
  for (let i = 0; i < 9; i++) blobs.push([10 + r() * 52, 14 + r() * 10, 9 + r() * 6, 6 + r() * 3, 1]);
  for (let i = 0; i < 8; i++) blobs.push([8 + r() * 56, 10 + r() * 14, 7 + r() * 6, 5 + r() * 3, 0]);
  canopy(g, blobs, seed);
  g.outline(P.leaf0);
  g.vline(33, 40, 9, P.bark2).hline(31, 49, 10, P.bark0);
  return g;
}

/** Cedar elm: taller oval crown. 44x60 */
export function treeElm(seed = 2) {
  const g = new Img(44, 60);
  const r = rng(seed);
  g.rect(20, 34, 4, 26, P.bark1).vline(20, 34, 26, P.bark2).vline(23, 36, 24, P.bark0);
  g.line(21, 40, 13, 30, P.bark1).line(22, 38, 31, 28, P.bark1);
  const blobs = [];
  for (let i = 0; i < 7; i++) blobs.push([22 + (r() - 0.5) * 18, 12 + r() * 26, 7 + r() * 4, 6 + r() * 4, 1]);
  for (let i = 0; i < 8; i++) blobs.push([22 + (r() - 0.5) * 22, 8 + r() * 28, 5 + r() * 5, 5 + r() * 3, 0]);
  canopy(g, blobs, seed);
  g.outline(P.leaf0);
  return g;
}

/** Crape myrtle: small multi-trunk tree with pink blooms. 30x34 */
export function treeCrape(seed = 3) {
  const g = new Img(30, 34);
  const r = rng(seed);
  [[13, 33, 9, 16], [15, 33, 15, 14], [17, 33, 22, 16]].forEach(([x0, y0, x1, y1]) => {
    g.line(x0, y0, x1, y1, P.bark2).line(x0 + 1, y0, x1 + 1, y1, P.bark1);
  });
  const blobs = [];
  for (let i = 0; i < 9; i++) blobs.push([6 + r() * 18, 6 + r() * 12, 4 + r() * 4, 3 + r() * 3, i < 4 ? 1 : 0]);
  canopy(g, blobs, seed, { bloom: true });
  g.outline(P.leaf0);
  return g;
}

/** Low shrub / hedge clump. 24x12 */
export function shrub(seed = 4) {
  const g = new Img(24, 12);
  const r = rng(seed);
  const blobs = [];
  for (let i = 0; i < 6; i++) blobs.push([4 + r() * 16, 6 + r() * 2, 4 + r() * 2, 3 + r() * 2, i < 2 ? 1 : 0]);
  canopy(g, blobs, seed);
  g.outline(P.leaf0);
  return g;
}

/* ------------------------------------------------------------------ props */

/** Shoebox LED lamp post with a small campus banner. 16x60, anchor bottom-centre of pole. */
export function lampPost() {
  const g = new Img(16, 60);
  g.rect(6, 6, 2, 52, P.blue1).vline(6, 6, 52, P.blue2).vline(8, 8, 50, P.blue0);
  g.rect(4, 56, 6, 4, P.blue0).hline(4, 56, 6, P.blue1);
  g.hline(8, 6, 4, P.blue0).rect(9, 3, 7, 3, P.alu1).hline(9, 3, 7, P.alu2).hline(10, 6, 5, P.lamp);
  // banner (orange with blue edge, no text/logo)
  g.rect(9, 16, 5, 12, P.orange1).vline(9, 16, 12, P.orange2).vline(13, 16, 12, P.orange0).hline(9, 27, 5, P.blue1);
  g.hline(8, 15, 6, P.alu0).hline(8, 28, 6, P.alu0);
  g.outline(P.outline);
  return g;
}

function signPost(g, x, top, bottom) {
  g.rect(x, top, 2, bottom - top, P.alu1).vline(x, top, bottom - top, P.alu2).vline(x + 1, top, bottom - top, P.alu0);
}

export function signP() {
  const g = new Img(14, 32);
  signPost(g, 6, 12, 32);
  g.rect(0, 0, 14, 14, P.paint).rect(1, 1, 12, 12, P.blue1).hline(1, 1, 12, P.blue2);
  text5(g, "P", 5, 4, P.paint);
  g.outline(P.outline);
  return g;
}

export function signStudent() {
  const w = width3("STUDENT") + 6;
  const g = new Img(w, 36);
  signPost(g, Math.floor(w / 2) - 1, 16, 36);
  g.rect(0, 0, w, 17, P.paint).rect(1, 1, w - 2, 3, P.orange1);
  text3(g, "STUDENT", 3, 5, P.blue0);
  text3(g, "PARKING", 3, 11, P.blue0);
  g.outline(P.outline);
  return g;
}

/** Accessible-parking sign: a simplified, original pictogram. Not used for any game reward. */
export function signAccessible() {
  const g = new Img(14, 32);
  signPost(g, 6, 12, 32);
  g.rect(0, 0, 14, 14, P.paint).rect(1, 1, 12, 12, P.blue1);
  const w = P.paint;
  g.px(6, 3, w).px(6, 4, w).vline(6, 5, 4, w).hline(7, 6, 2, w).hline(6, 8, 3, w).vline(9, 9, 2, w);
  g.px(4, 8, w).px(4, 9, w).px(5, 10, w).px(6, 11, w).px(7, 11, w).px(8, 10, w);
  g.outline(P.outline);
  return g;
}

/** Monument entrance sign for Lot 49: limestone base, blue face, white lettering, orange band. */
export function lot49Sign() {
  const g = new Img(60, 38);
  // stone base with coursing
  g.rect(2, 24, 56, 14, P.stone2);
  for (let y = 24; y < 38; y += 4) g.hline(2, y, 56, P.stone1);
  for (let y = 24; y < 38; y += 4) for (let x = 2 + ((y / 4) % 2) * 6; x < 58; x += 12) g.vline(x, y, 4, P.stone1);
  g.hline(2, 24, 56, P.stone3).vline(2, 24, 14, P.stone3).vline(57, 25, 13, P.stone0);
  // cap
  g.rect(0, 22, 60, 2, P.stone3).hline(0, 23, 60, P.stone1);
  // panel
  g.rect(5, 2, 50, 20, P.blue1).hline(5, 2, 50, P.blue2).vline(5, 2, 20, P.blue2).vline(54, 3, 19, P.blue0);
  g.rect(5, 18, 50, 2, P.orange1).hline(5, 19, 50, P.orange0);
  text5(g, "LOT 49", 30 - Math.floor(width5("LOT 49") / 2), 6, P.paint);
  g.outline(P.outline);
  return g;
}

export function wheelStop() {
  const g = new Img(22, 4);
  g.rect(0, 0, 22, 3, P.conc2).hline(0, 0, 22, P.conc3).hline(0, 2, 22, P.conc1);
  g.rect(3, 1, 4, 1, P.paintY).rect(15, 1, 4, 1, P.paintY);
  g.hline(1, 3, 21, SHADOW);
  return g;
}

export function trashCan() {
  const g = new Img(8, 12);
  g.rect(1, 2, 6, 10, P.blue1).vline(1, 2, 10, P.blue2).vline(6, 2, 10, P.blue0);
  g.rect(0, 0, 8, 2, P.alu1).hline(0, 0, 8, P.alu2);
  for (let y = 4; y < 11; y += 3) g.hline(2, y, 4, P.blue0);
  g.outline(P.outline);
  return g;
}

/** Student pedestrian, 2-frame walk cycle. 9x18. */
export function student(variant = 0, frame = 0) {
  const shirts = [[P.orange0, P.orange1], [P.blue0, P.blue1], [P.green0, P.green1], [P.plum0, P.plum1]];
  const hair = [P.bark0, P.outline, P.bark2, P.bark1][variant % 4];
  const skin = ["#c58c5f", "#8a5a3c", "#e8b994", "#a86f47"][variant % 4];
  const [sd, sm] = shirts[variant % shirts.length];
  const g = new Img(9, 18);
  g.rect(3, 0, 3, 1, hair).rect(2, 1, 5, 2, hair).rect(3, 3, 3, 3, skin).px(3, 3, hair);
  g.rect(2, 6, 5, 6, sm).vline(6, 6, 6, sd);
  g.rect(0, 6, 2, 5, P.ink).hline(0, 6, 2, P.black2); // backpack (walking right)
  g.px(7, 8, skin);
  const legs = frame % 2 === 0 ? [[3, 12, 6], [5, 12, 6]] : [[2, 12, 6], [6, 12, 5]];
  legs.forEach(([x, y, h]) => g.vline(x, y, h, P.blue0));
  g.rect(legs[0][0] - 1, 17, 2, 1, P.outline).rect(legs[1][0], 17, 2, 1, P.outline);
  g.outline(P.outline);
  return g;
}

/* ------------------------------------------------------------------ sky */

export function skyGradient(h = 100) {
  const g = new Img(16, h);
  const bands = [P.sky0, P.sky1, P.sky2, P.sky3, P.sky4];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < 16; x++) {
      const t = (y / (h - 1)) ** 1.15 * (bands.length - 1);
      const i = Math.floor(t), f = t - i;
      g.px(x, y, bands[Math.min(bands.length - 1, i + (f > bayer(x, y) ? 1 : 0))]);
    }
  return g;
}

export function sun() {
  const g = new Img(28, 28);
  g.ellipse(14, 14, 14, 14, (x, y, nx, ny) => (nx * nx + ny * ny > 0.72 ? (bayer(x, y) > 0.5 ? P.sun2 : null) : null));
  g.ellipse(14, 14, 11, 11, P.sun1);
  g.ellipse(14, 14, 9, 9, P.sun2);
  g.ellipse(12, 12, 4, 4, "#ffffff");
  return g;
}

export function cloud(w, h, seed) {
  const g = new Img(w, h);
  const r = rng(seed);
  const base = h - 1;
  const n = Math.max(3, Math.round(w / 10));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const cx = 4 + t * (w - 8) + (r() - 0.5) * 3;
    const hump = Math.sin(t * Math.PI); // taller in the middle
    const rad = 3 + hump * (h * 0.55) * (0.7 + r() * 0.4);
    g.ellipse(cx, base - rad * 0.55, rad, rad, (x, y, nx, ny) => {
      if (y > base) return null;
      if (y >= base - 1) return P.cloud1;
      return nx + ny > 0.55 ? P.cloud1 : P.cloud2;
    });
  }
  g.outline(P.cloud0, { sides: "bottomRight" });
  return g;
}

/* ------------------------------------------------------------------ ground tiles (16 px grid) */

export function asphalt(variant = 0) {
  const g = new Img(16, 16);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const v = hash2(x, y, 11 + variant);
      g.px(x, y, v < 0.08 ? P.asph0 : v > 0.94 ? P.asph2 : v > 0.985 ? P.asph3 : P.asph1);
    }
  if (variant === 1) g.line(2, 3, 6, 7, P.asph0).line(6, 7, 7, 12, P.asph0).px(7, 13, P.asph0);
  if (variant === 2) g.ellipse(9, 10, 4, 2.5, (x, y) => (bayer(x, y) > 0.4 ? P.asph0 : null));
  return g;
}

/** Asphalt with a worn white stall line on the left 2 px (tile repeats every 32 px). */
export function stallLine() {
  const g = asphalt(0);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 2; x++) g.px(x, y, hash2(x, y, 5) > 0.9 ? P.asph3 : P.paint);
  return g;
}

export function aisleArrow() {
  const g = new Img(32, 16);
  g.blit(asphalt(0), 0, 0).blit(asphalt(1), 16, 0);
  g.rect(4, 7, 18, 2, P.paint).poly([21, 3, 28, 8, 21, 13], P.paint);
  for (let i = 0; i < 9; i++) g.px(4 + ((i * 7) % 24), 7 + (i % 2), P.asph3);
  return g;
}

export function accessHatch() {
  const g = asphalt(0);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 6 < 2) g.px(x, y, P.blue1);
  return g;
}

export function sidewalk() {
  const g = new Img(16, 8);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 16; x++) g.px(x, y, hash2(x, y, 21) < 0.1 ? P.conc1 : hash2(x, y, 22) > 0.95 ? P.conc3 : P.conc2);
  g.vline(15, 0, 8, P.conc1).hline(0, 0, 16, P.conc3);
  return g;
}

export function curbBack() {
  const g = new Img(16, 4);
  g.hline(0, 0, 16, P.conc3).rect(0, 1, 16, 2, P.conc2).hline(0, 3, 16, P.conc0);
  return g;
}

export function curbFront() {
  const g = new Img(16, 4);
  g.hline(0, 0, 16, P.conc0).hline(0, 1, 16, P.conc3).rect(0, 2, 16, 2, P.conc2);
  return g;
}

export function grass() {
  const g = new Img(16, 8);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 16; x++) {
      const v = hash2(x, y, 31) + (bayer(x, y) - 0.5) * 0.2;
      g.px(x, y, v < 0.15 ? P.grass0 : v > 0.85 ? P.grass2 : P.grass1);
    }
  [[3, 0], [9, 1], [13, 0]].forEach(([x, y]) => g.px(x, y, P.leaf4));
  return g;
}

/* ------------------------------------------------------------------ architecture */

function stoneCoursing(g, x0, y0, w, h, { course = 5, joint = 11 } = {}) {
  g.rect(x0, y0, w, h, P.stone2);
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) if (hash2(x, y, 41) > 0.93) g.px(x, y, P.stone3);
  for (let y = y0 + course - 1, k = 0; y < y0 + h; y += course, k++) {
    g.hline(x0, y, w, P.stone1);
    for (let x = x0 + (k % 2) * Math.floor(joint / 2); x < x0 + w; x += joint) g.vline(x, y - course + 1, course - 1, P.stone1);
  }
}

function curtainWall(g, x0, y0, w, h, { floor = 13, mull = 6, shade = 0, seed = 0 } = {}) {
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      const fy = (y - y0) % floor;
      if (fy < 2) { g.px(x, y, fy === 0 ? P.alu2 : P.alu1); continue; }
      if ((x - x0) % mull === 0) { g.px(x, y, P.alu1); continue; }
      // sky reflection: lighter near the top of each floor band + diagonal sheen
      const sheen = ((x - x0) - (y - y0) * 0.9 + 400) % 46;
      let c = fy < 4 ? P.glass3 : sheen < 7 ? P.glass2 : P.glass1;
      if (shade) c = fy < 4 ? P.glass1 : P.glass0;
      if (!shade && sheen < 2 && hash2(x, y, seed) > 0.4) c = P.glass4;
      g.px(x, y, c);
    }
}

/** SEIR-inspired research building (artistic interpretation, not a survey). 208x86 */
export function seir() {
  const W = 208, H = 86, G = H - 1;
  const g = new Img(W, H);
  // Tall limestone block (west)
  stoneCoursing(g, 0, 4, 58, G - 4);
  g.vline(0, 4, G - 4, P.stone3).vline(57, 4, G - 4, P.stone1).hline(0, 4, 58, P.stone3);
  [12, 24, 36].forEach((x) => {
    g.rect(x, 14, 4, 50, P.glass1).vline(x, 14, 50, P.glass2).hline(x, 14, 4, P.glass3).vline(x + 3, 14, 50, P.glass0);
  });
  g.rect(8, 70, 40, G - 70, P.glass0).hline(8, 70, 40, P.stone1);
  for (let x = 8; x < 48; x += 8) g.vline(x, 70, G - 70, P.alu1);
  // Main curtainwall block
  curtainWall(g, 58, 16, 96, 52, { seed: 3 });
  g.rect(58, 12, 96, 3, P.alu2).hline(58, 14, 96, P.alu0).hline(58, 15, 96, P.glass0);
  stoneCoursing(g, 58, 68, 96, G - 68, { course: 4 });
  for (let x = 62; x < 150; x += 22) {
    g.rect(x, 71, 16, G - 71, P.glass0).rect(x, 71, 16, 1, P.stone0).vline(x + 8, 72, G - 72, P.alu0);
    g.px(x + 3, 75, P.glass2).px(x + 11, 74, P.glass2);
  }
  // Rooftop mechanical screen
  g.rect(84, 4, 44, 8, P.alu1);
  for (let y = 5; y < 12; y += 2) g.hline(84, y, 44, P.alu0);
  g.hline(84, 4, 44, P.alu2);
  // Portico + Great Hall (east)
  const px0 = 154;
  curtainWall(g, px0 + 2, 18, W - px0 - 4, G - 18, { floor: 16, mull: 8, shade: 1 });
  for (let f = 0; f < 4; f++) {
    // people on display inside the Great Hall levels
    const y = 18 + f * 16 + 9;
    [8, 25, 41].forEach((dx, i) => {
      if ((f + i) % 2) return;
      g.rect(px0 + dx, y, 2, 5, [P.orange1, P.blue2, P.green2][i]).px(px0 + dx, y - 1, P.stone2).px(px0 + dx + 1, y - 1, P.stone2);
    });
  }
  g.rect(px0 - 2, 10, W - px0 + 2, 5, P.conc3).hline(px0 - 2, 14, W - px0 + 2, P.conc1).hline(px0 - 2, 10, W - px0 + 2, "#ffffff");
  for (let y = 15; y < 19; y++) g.hline(px0 + 2, y, W - px0 - 4, P.glass0); // slab shadow
  [px0 + 4, px0 + 20, px0 + 36, W - 4].forEach((x) => {
    g.rect(x, 15, 2, G - 15, P.conc3).vline(x + 1, 15, G - 15, P.conc1);
    g.vline(x + 2, 16, G - 16, P.glass0);
  });
  g.rect(px0, G - 2, W - px0, 3, P.conc2).hline(px0, G - 2, W - px0, P.conc3);
  // cast shadow of the stone block on the curtainwall edge
  for (let y = 16; y < 68; y++) g.px(58, y, P.glass0);
  g.outline(P.ink);
  return g;
}

/** Red-brick academic hall with limestone trim. 148x66 */
export function brickHall() {
  const W = 148, H = 66, G = H - 1;
  const g = new Img(W, H);
  g.rect(0, 6, W, G - 6, P.brick1);
  for (let y = 6; y < G; y++)
    for (let x = 0; x < W; x++) {
      if ((y - 6) % 3 === 2) g.px(x, y, P.brick0);
      else if ((x + (Math.floor((y - 6) / 3) % 2) * 3) % 6 === 0) g.px(x, y, P.brick0);
      else if (hash2(x, y, 51) > 0.9) g.px(x, y, P.brick2);
    }
  g.vline(0, 6, G - 6, P.brick2);
  // cornice + base
  g.rect(0, 2, W, 4, P.stone2).hline(0, 2, W, P.stone3).hline(0, 5, W, P.stone0);
  stoneCoursing(g, 0, G - 8, W, 9, { course: 3, joint: 9 });
  // windows: three floors, pairs, with sills/lintels; some blinds half drawn
  const floors = [12, 28, 44];
  floors.forEach((wy, f) => {
    for (let x = 8; x < W - 8; x += 15) {
      if (x > 62 && x < 82) continue; // entrance bay
      g.rect(x - 1, wy - 2, 9, 2, P.stone2).hline(x - 1, wy - 2, 9, P.stone3);
      g.rect(x, wy, 7, 9, P.glass1).hline(x, wy, 7, P.glass3).vline(x + 3, wy, 9, P.stone3);
      const blind = Math.floor(hash2(x, f, 9) * 5);
      if (blind > 1) g.rect(x, wy, 7, blind, P.alu2);
      g.rect(x - 1, wy + 9, 9, 1, P.stone3).hline(x - 1, wy + 10, 9, P.brick0);
    }
  });
  // entrance: limestone portal + steps + glass doors
  g.rect(64, 12, 18, G - 12, P.stone2).vline(64, 12, G - 12, P.stone3).vline(81, 12, G - 12, P.stone0);
  g.rect(67, 16, 12, 24, P.glass1).hline(67, 16, 12, P.glass3).vline(73, 16, 24, P.stone2);
  g.rect(67, 46, 12, G - 46, P.glass0).vline(73, 46, G - 46, P.alu1);
  g.rect(62, G - 2, 22, 3, P.conc3).hline(60, G, 26, P.conc2);
  // rooftop unit
  g.rect(110, 0, 16, 3, P.alu1).hline(110, 0, 16, P.alu2);
  g.outline(P.ink);
  return g;
}

/** Concrete parking garage with an orange-accented stair tower. 164x62 */
export function garage() {
  const W = 164, H = 62, G = H - 1, LV = 14;
  const g = new Img(W, H);
  const r = rng(77);
  for (let l = 0; l < 4; l++) {
    const y = 6 + l * LV;
    g.rect(0, y, 136, 4, P.conc2).hline(0, y, 136, P.conc3).hline(0, y + 3, 136, P.conc1);
    g.rect(0, y + 4, 136, LV - 4, P.asph0);
    // hints of parked cars inside (dark silhouettes)
    for (let x = 4; x < 130; x += 9) if (r() > 0.35) g.rect(x, y + LV - 6, 7, 5, [P.black1, P.asph2, P.blue0, P.red0][Math.floor(r() * 4)]).hline(x + 1, y + LV - 6, 5, P.asph3);
  }
  g.rect(0, G - 4, 136, 5, P.conc2).hline(0, G - 4, 136, P.conc3);
  for (let x = 0; x < 136; x += 34) g.rect(x, 6, 3, G - 6, P.conc2).vline(x, 6, G - 6, P.conc3);
  // stair tower
  g.rect(136, 0, 28, G + 1, P.conc2).vline(136, 0, G, P.conc3).vline(163, 0, G, P.conc1);
  g.rect(141, 6, 8, G - 12, P.glass1);
  for (let y = 6; y < G - 6; y += 6) g.hline(141, y, 8, P.alu1);
  g.line(141, G - 7, 148, 7, P.glass3);
  g.rect(153, 4, 4, G - 6, P.orange1).vline(153, 4, G - 6, P.orange2).vline(156, 4, G - 6, P.orange0);
  g.rect(140, G - 5, 10, 6, P.glass0);
  // "P" blade sign on the tower
  g.rect(150, 8, 13, 13, P.paint).rect(151, 9, 11, 11, P.blue1);
  text5(g, "P", 154, 11, P.paint);
  g.outline(P.ink);
  return g;
}

/** Glass-and-concrete teaching lab block (generic campus filler). 120x58 */
export function labBlock() {
  const W = 120, H = 58, G = H - 1;
  const g = new Img(W, H);
  g.rect(0, 8, W, G - 8, P.conc3);
  for (let f = 0; f < 3; f++) {
    const y = 12 + f * 14;
    curtainWall(g, 4, y, W - 8, 9, { floor: 20, mull: 10, seed: f + 5 });
    g.hline(0, y + 10, W, P.conc1);
  }
  for (let x = 14; x < W; x += 20) g.rect(x, 10, 3, G - 20, P.orange1).vline(x, 10, G - 20, P.orange2).vline(x + 2, 10, G - 20, P.orange0);
  g.rect(0, 4, W, 4, P.conc2).hline(0, 4, W, "#ffffff");
  g.rect(0, G - 9, W, 10, P.stone2).hline(0, G - 9, W, P.stone3);
  g.rect(48, G - 8, 24, 9, P.glass0).vline(60, G - 8, 9, P.alu1);
  g.outline(P.ink);
  return g;
}

/** Interpretive Mitchell Street bridge span with railing and piers. 200x40 */
export function bridge() {
  const W = 200, H = 40;
  const g = new Img(W, H);
  [[34, 52], [148, 166]].forEach(([a, b]) => g.poly([a, 26, b, 26, b - 2, 39, a + 2, 39], P.conc1));
  [[34, 52], [148, 166]].forEach(([a]) => g.vline(a + 2, 27, 12, P.conc2));
  g.rect(0, 18, W, 8, P.conc2).hline(0, 18, W, P.conc3).hline(0, 24, W, P.conc1).hline(0, 25, W, P.conc0);
  g.hline(0, 16, W, P.blue1).hline(0, 17, W, P.blue0);
  for (let x = 0; x < W; x += 6) g.vline(x, 10, 6, P.blue1);
  g.hline(0, 10, W, P.blue2).hline(0, 11, W, P.blue1);
  [40, 160].forEach((x) => {
    g.vline(x, 0, 10, P.alu0).hline(x, 0, 4, P.alu1).hline(x + 1, 1, 3, P.lamp);
  });
  g.outline(P.ink);
  // pedestrians on the deck
  const s1 = student(1, 0), s2 = student(0, 1);
  g.blit(s1.crop(0, 0, 9, 18), 88, 0).blit(s2, 116, 0);
  return g;
}

/** Distant hazy campus skyline strip; seamless horizontally. 384x46 */
export function farCampus() {
  const W = 384, H = 46;
  const g = new Img(W, H);
  const r = rng(91);
  const put = (x, y, c) => g.px(((x % W) + W) % W, y, c);
  let x = 0;
  while (x < W) {
    const w = 18 + Math.floor(r() * 30), h = 12 + Math.floor(r() * 22);
    const c = r() > 0.5 ? P.haze1 : P.haze0;
    for (let yy = H - h; yy < H; yy++) for (let xx = 0; xx < w; xx++) put(x + xx, yy, c);
    for (let yy = H - h + 3; yy < H - 4; yy += 5) for (let xx = 2; xx < w - 2; xx++) if (xx % 3) put(x + xx, yy, P.haze2);
    for (let xx = 0; xx < w; xx++) put(x + xx, H - h, P.haze2);
    x += w + Math.floor(r() * 10);
  }
  // distant tree line at the base
  for (let xx = 0; xx < W; xx++) {
    const th = 5 + Math.round(Math.sin(xx * 0.31) * 2 + Math.sin(xx * 0.07) * 2 + hash2(xx, 0, 93) * 2);
    for (let yy = H - th; yy < H; yy++) put(xx, yy, (yy + xx) % 7 === 0 ? P.haze1 : P.hazeLeaf);
  }
  return g;
}

/* ------------------------------------------------------------------ UI */

export function title() {
  const t = "MAVRILLION";
  const base = new Img(width5(t) + 2, 9);
  text5(base, t, 1, 1, P.orange1);
  const big = base.scale(2);
  // vertical ramp on the letters: light top, dark bottom
  for (let y = 0; y < big.h; y++)
    for (let x = 0; x < big.w; x++)
      if (big.alpha(x, y)) big.px(x, y, y < 6 ? P.orange2 : y < 13 ? P.orange1 : P.orange0);
  const lettered = new Img(big.w + 2, big.h + 2);
  lettered.blit(big, 1, 1).outline(P.outline);
  const g = new Img(lettered.w + 2, lettered.h + 2);
  const sh = lettered.clone();
  for (let i = 0; i < sh.d.length; i += 4) if (sh.d[i + 3]) sh.d.set([0x12, 0x3f, 0x7a, 255], i);
  g.blit(sh, 2, 2).blit(lettered, 0, 0);
  return g;
}

/** 9-slice panel (8 px corners). Translucent navy so the lot stays visible behind it. */
export function panel9() {
  const g = new Img(24, 24);
  g.rect(2, 0, 20, 24, P.alu2).rect(0, 2, 24, 20, P.alu2).rect(1, 1, 22, 22, P.alu2);
  g.rect(2, 2, 20, 20, [0x12, 0x3f, 0x7a, 230]);
  g.hline(2, 2, 20, [0x3b, 0x86, 0xd6, 230]);
  g.px(1, 1, P.orange1).px(22, 1, P.orange1).px(1, 22, P.orange1).px(22, 22, P.orange1);
  g.outline(P.outline);
  return g;
}

export function button9() {
  const g = new Img(24, 16);
  g.rect(1, 0, 22, 16, P.orange1).rect(0, 1, 24, 14, P.orange1);
  g.hline(1, 1, 22, P.orange2).rect(1, 12, 22, 3, P.orange0);
  g.outline(P.outline);
  return g;
}

export const RARITY = [
  { id: "common", label: "COMMON", points: 10, bg: P.conc2, fg: P.ink, edge: P.conc1 },
  { id: "familiar", label: "FAMILIAR", points: 25, bg: P.green1, fg: P.white2, edge: P.green0 },
  { id: "uncommon", label: "UNCOMMON", points: 45, bg: P.blue1, fg: P.white2, edge: P.blue0 },
  { id: "rare", label: "RARE", points: 70, bg: P.plum1, fg: P.white2, edge: P.plum0 },
  { id: "exceptional", label: "EXCEPTIONAL", points: 90, bg: P.yellow1, fg: P.outline, edge: P.yellow0 },
  { id: "mavrillion", label: "MAVRILLION", points: 100, bg: P.orange1, fg: P.white2, edge: P.orange0 },
];

export function rarityBadge(tier) {
  const w = width3("EXCEPTIONAL") + 12;
  const g = new Img(w, 11);
  g.rect(1, 0, w - 2, 11, tier.bg).rect(0, 1, w, 9, tier.bg);
  g.hline(1, 9, w - 2, tier.edge).hline(1, 10, w - 2, tier.edge);
  g.hline(2, 1, w - 4, "#ffffff80");
  if (tier.id === "mavrillion") {
    for (let x = 2; x < w - 2; x += 6) g.vline(x, 1, 8, P.orange2);
    g.px(3, 2, "#ffffff").px(w - 4, 2, "#ffffff");
  }
  text3(g, tier.label, Math.floor((w - width3(tier.label)) / 2), 3, tier.fg);
  g.outline(P.outline);
  return g;
}

/** 11x11 UI icons: sound on/off, music, help. */
export function icon(kind) {
  const g = new Img(11, 11);
  const c = P.white2;
  if (kind === "sound" || kind === "mute") {
    g.rect(1, 4, 2, 3, c).poly([3, 4, 6, 1, 6, 10, 3, 7], c);
    if (kind === "sound") g.vline(8, 4, 3, c).vline(9, 2, 7, c).px(8, 3, c).px(8, 7, c);
    else g.line(7, 3, 10, 7, P.red2).line(10, 3, 7, 7, P.red2);
  } else if (kind === "music") {
    g.vline(4, 1, 7, c).vline(9, 0, 7, c).hline(4, 1, 6, c).hline(4, 2, 6, c);
    g.ellipse(2.5, 8.5, 2, 1.6, c).ellipse(7.5, 7.5, 2, 1.6, c);
  } else if (kind === "help") {
    g.hline(3, 1, 5, c).px(2, 2, c).px(8, 2, c).px(8, 3, c).px(7, 4, c).px(6, 5, c).px(5, 6, c).px(5, 7, c).px(5, 9, c);
  }
  g.outline(P.outline);
  return g;
}

export { CAR_PAINTS, PLAYER_PAINT };
