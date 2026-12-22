/**
 * Vehicles are small 3D models (extruded side profiles), flat-shaded with soft
 * gradients and painted through the scene's single lot projection. One model
 * renders consistently side-on (driving), rear-on (parked nose-in) and at any
 * yaw in between (turning into a stall), which avoids mixing incompatible
 * side-view and top-down sprites.
 */
import { LOT_DEPTH_K, LOT_HEIGHT_K, SUN, UNITS_PER_METRE as U } from "../projection";
import { type Ctx, type Painted, type RGB, hex, mix, paint, rgb, shade } from "./canvas";

type V3 = [number, number, number];
type P2 = [number, number];

export type CarModel = "sedan" | "hatch" | "suv" | "pickup" | "coupe" | "minivan" | "wagon";

interface ModelDef {
  length: number;
  width: number;
  wheelR: number;
  wheelX: [number, number];
  body: P2[]; // (x, z) side profile, rear to front over the top, then back along the bottom
  cabin: P2[]; // greenhouse profile
  cabinInset: number; // half-width reduction at the roof (tumblehome)
  doors: number[]; // x positions of door seams
  bed?: boolean;
}

function arch(cx: number, r: number, z: number, fromFront: boolean): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = Math.PI - (i / 6) * Math.PI;
    const a = fromFront ? Math.PI - t : t;
    pts.push([cx + Math.cos(a) * r, z + Math.sin(a) * r * 0.95]);
  }
  return pts;
}

function bodyProfile(top: P2[], L: number, wx: [number, number], r: number): P2[] {
  const h = L / 2;
  const bottom: P2[] = [
    [h - 0.05, 0.24],
    ...arch(wx[1], r + 0.09, 0.33, true),
    ...arch(wx[0], r + 0.09, 0.33, true),
    [-h + 0.05, 0.24],
  ];
  return [...top, ...bottom];
}

const MODELS: Record<CarModel, ModelDef> = {
  sedan: {
    length: 4.6, width: 1.8, wheelR: 0.33, wheelX: [-1.42, 1.38],
    body: bodyProfile([[-2.3, 0.36], [-2.32, 0.62], [-2.22, 0.86], [-1.5, 0.93], [0.9, 0.91], [1.95, 0.8], [2.28, 0.66], [2.3, 0.38]], 4.6, [-1.42, 1.38], 0.33),
    cabin: [[-1.52, 0.93], [-0.92, 1.4], [0.22, 1.44], [0.95, 0.91]],
    cabinInset: 0.16, doors: [-0.3, 0.78],
  },
  coupe: {
    length: 4.4, width: 1.8, wheelR: 0.33, wheelX: [-1.35, 1.32],
    body: bodyProfile([[-2.2, 0.38], [-2.22, 0.64], [-2.1, 0.84], [-1.3, 0.9], [0.85, 0.88], [1.9, 0.76], [2.18, 0.62], [2.2, 0.38]], 4.4, [-1.35, 1.32], 0.33),
    cabin: [[-1.35, 0.9], [-0.55, 1.33], [0.2, 1.36], [0.95, 0.88]],
    cabinInset: 0.17, doors: [0.35],
  },
  hatch: {
    length: 4.1, width: 1.76, wheelR: 0.31, wheelX: [-1.28, 1.25],
    body: bodyProfile([[-2.05, 0.38], [-2.08, 0.66], [-2.02, 0.92], [0.75, 0.92], [1.7, 0.8], [2.03, 0.66], [2.05, 0.38]], 4.1, [-1.28, 1.25], 0.31),
    cabin: [[-2.0, 0.92], [-1.78, 1.47], [0.1, 1.5], [0.82, 0.92]],
    cabinInset: 0.15, doors: [-0.45, 0.55],
  },
  suv: {
    length: 4.8, width: 1.92, wheelR: 0.38, wheelX: [-1.5, 1.45],
    body: bodyProfile([[-2.4, 0.42], [-2.42, 0.74], [-2.38, 1.08], [0.95, 1.08], [2.0, 0.98], [2.38, 0.8], [2.4, 0.42]], 4.8, [-1.5, 1.45], 0.38),
    cabin: [[-2.34, 1.08], [-2.2, 1.74], [0.4, 1.76], [1.02, 1.08]],
    cabinInset: 0.12, doors: [-0.55, 0.62],
  },
  pickup: {
    length: 5.3, width: 1.95, wheelR: 0.4, wheelX: [-1.75, 1.65],
    body: bodyProfile([[-2.65, 0.46], [-2.66, 1.1], [-0.55, 1.1], [1.15, 1.08], [2.25, 1.0], [2.63, 0.82], [2.65, 0.46]], 5.3, [-1.75, 1.65], 0.4),
    cabin: [[-0.55, 1.1], [-0.45, 1.8], [0.55, 1.82], [1.2, 1.08]],
    cabinInset: 0.12, doors: [0.3], bed: true,
  },
  minivan: {
    length: 5.1, width: 1.9, wheelR: 0.36, wheelX: [-1.62, 1.6],
    body: bodyProfile([[-2.55, 0.4], [-2.57, 0.72], [-2.52, 1.02], [1.35, 1.02], [2.25, 0.86], [2.53, 0.7], [2.55, 0.4]], 5.1, [-1.62, 1.6], 0.36),
    cabin: [[-2.5, 1.02], [-2.4, 1.8], [0.85, 1.82], [1.6, 1.02]],
    cabinInset: 0.1, doors: [-1.0, 0.1, 1.05],
  },
  wagon: {
    length: 4.75, width: 1.82, wheelR: 0.33, wheelX: [-1.48, 1.42],
    body: bodyProfile([[-2.36, 0.38], [-2.38, 0.66], [-2.32, 0.9], [0.9, 0.9], [1.95, 0.8], [2.33, 0.64], [2.36, 0.38]], 4.75, [-1.48, 1.42], 0.33),
    cabin: [[-2.3, 0.9], [-2.12, 1.45], [0.25, 1.47], [0.98, 0.9]],
    cabinInset: 0.15, doors: [-0.35, 0.72],
  },
};

export const CAR_MODELS = Object.keys(MODELS) as CarModel[];

export const PAINTS: Record<string, string> = {
  pearl: "#e9e6df",
  silver: "#b7bcc2",
  graphite: "#5d636b",
  midnight: "#2b3242",
  crimson: "#9c2f35",
  navy: "#2f4f86",
  sage: "#7f9a86",
  sand: "#c7b08c",
  teal: "#3f7f86",
  copper: "#a5623b",
  sky: "#7ea6c8",
  forest: "#3d5e48",
  butter: "#d9c06a",
  white: "#f4f4f0",
};

/** The player's car: a warm burnt orange that reads against grey asphalt and blue sky. */
export const PLAYER_PAINT = "#df7236";

interface Face {
  pts: V3[];
  n: V3;
  kind: "body" | "glass" | "dark" | "tail" | "head" | "tire" | "rim" | "well";
  depth: number;
  seam?: boolean;
}

const VIEW: V3 = [0, -LOT_HEIGHT_K, LOT_DEPTH_K]; // toward the viewer

function sub(a: V3, b: V3): V3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot(a: V3, b: V3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function norm(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
function centroid(pts: V3[]): V3 {
  const c: V3 = [0, 0, 0];
  pts.forEach((p) => {
    c[0] += p[0];
    c[1] += p[1];
    c[2] += p[2];
  });
  return [c[0] / pts.length, c[1] / pts.length, c[2] / pts.length];
}

/** Car-local (x fwd, y left, z up) -> world metres (X east, D north, Z up). */
function toWorld(p: V3, yaw: number): V3 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
}
function proj(p: V3): P2 {
  return [p[0] * U, -(p[2] * LOT_HEIGHT_K + p[1] * LOT_DEPTH_K) * U];
}

function extrude(profile: P2[], halfW: (z: number) => number, kind: Face["kind"], faces: Face[], yaw: number, center: V3, sideKind: Face["kind"] = kind) {
  const n = profile.length;
  const L = profile.map(([x, z]) => [x, halfW(z), z] as V3);
  const R = profile.map(([x, z]) => [x, -halfW(z), z] as V3);
  const add = (pts: V3[], k: Face["kind"]) => {
    const w = pts.map((p) => toWorld(p, yaw));
    let nn = norm(cross(sub(w[1], w[0]), sub(w[2], w[0])));
    const c = centroid(w);
    if (dot(nn, sub(c, center)) < 0) nn = [-nn[0], -nn[1], -nn[2]];
    faces.push({ pts: w, n: nn, kind: k, depth: dot(c, VIEW) });
  };
  add(L, sideKind);
  add(R.slice().reverse(), sideKind);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    add([L[i], L[j], R[j], R[i]], kind);
  }
}

function shadeFace(f: Face, base: RGB): RGB {
  const diff = Math.max(0, dot(f.n, SUN));
  const sky = Math.max(0, f.n[2]) * 0.18;
  const k = 0.5 + diff * 0.55 + sky;
  return shade(base, k);
}

export interface CarFrame extends Painted {
  /** Lamp positions in world units relative to the anchor (ground centre). */
  lamps: { tail: P2[]; head: P2[]; rearVisible: boolean };
}

export interface CarOptions {
  model: CarModel;
  paint: string;
  /** Radians: 0 = driving east (side-on), π/2 = nose north (rear visible). */
  yaw: number;
  brake?: boolean;
  /** Skip wheels (the side-on player car animates separate wheel sprites). */
  noWheels?: boolean;
  /** Omit the cast shadow (drawn as a separate sprite for the player car). */
  noShadow?: boolean;
  scale: number;
}

export function carDims(model: CarModel) {
  const m = MODELS[model];
  return { length: m.length, width: m.width, wheelR: m.wheelR, wheelX: m.wheelX };
}

export function renderCar(o: CarOptions): CarFrame {
  const m = MODELS[o.model];
  const base = hex(o.paint);
  const yaw = o.yaw;
  const hw = m.width / 2;
  const faces: Face[] = [];
  const center: V3 = [0, 0, 0.7];

  extrude(m.body, () => hw, "body", faces, yaw, toWorld(center, yaw));
  const zb = m.cabin[0][1];
  extrude(
    m.cabin,
    (z) => hw - 0.05 - ((z - zb) / 0.6) * m.cabinInset,
    "glass",
    faces,
    yaw,
    toWorld([center[0], 0, 1.1], yaw),
    "glass",
  );

  // Pickup bed: a dark recessed rectangle on top of the rear deck.
  if (m.bed) {
    const z = 1.105;
    const pts: V3[] = [[-2.5, hw - 0.1, z], [-0.66, hw - 0.1, z], [-0.66, -hw + 0.1, z], [-2.5, -hw + 0.1, z]];
    const w = pts.map((p) => toWorld(p, yaw));
    faces.push({ pts: w, n: [0, 0, 1], kind: "dark", depth: dot(centroid(w), VIEW) + 0.02 });
  }

  // Lamps (thin quads just proud of the body).
  const lampQuads = (x: number, zs: [number, number], ys: [number, number], kind: Face["kind"]) => {
    for (const sgn of [1, -1]) {
      const pts: V3[] = [
        [x, sgn * ys[0], zs[0]],
        [x, sgn * ys[1], zs[0]],
        [x, sgn * ys[1], zs[1]],
        [x, sgn * ys[0], zs[1]],
      ];
      const w = pts.map((p) => toWorld(p, yaw));
      const nx = toWorld([Math.sign(x), 0, 0], yaw);
      faces.push({ pts: w, n: nx, kind, depth: dot(centroid(w), VIEW) + 0.001 });
    }
  };
  const xsProfile = m.body.map(([x]) => x);
  const rearX = Math.min(...xsProfile) - 0.012;
  const tz: [number, number] = o.model === "pickup" ? [0.78, 0.98] : o.model === "suv" ? [0.84, 1.0] : [0.66, 0.8];
  lampQuads(rearX, tz, [hw - 0.34, hw - 0.04], "tail");
  const frontX = Math.max(...xsProfile) + 0.012;
  lampQuads(frontX, [tz[0] - 0.08, tz[0] + 0.04], [hw - 0.38, hw - 0.08], "head");

  // Visibility + depth order.
  const visible = faces.filter((f) => dot(f.n, VIEW) > 0.02);
  visible.sort((a, b) => a.depth - b.depth);

  // Wheels: tyre discs for every wheel whose outer face is toward the viewer.
  const leftNear = dot(toWorld([0, 1, 0], yaw), VIEW) > 0;
  const wheels: Array<{ c: V3; outer: V3; depth: number }> = [];
  for (const wx of m.wheelX)
    for (const sgn of [1, -1]) {
      const c = toWorld([wx, sgn * (hw - 0.1), m.wheelR], yaw);
      wheels.push({ c, outer: toWorld([0, sgn, 0], yaw), depth: dot(c, VIEW) });
    }
  wheels.sort((a, b) => a.depth - b.depth);

  // Bounds.
  const allPts = faces.flatMap((f) => f.pts).map(proj);
  let minX = Math.min(...allPts.map((p) => p[0])) - 30;
  let maxX = Math.max(...allPts.map((p) => p[0])) + 30;
  let minY = Math.min(...allPts.map((p) => p[1])) - 10;
  let maxY = Math.max(...allPts.map((p) => p[1]), (hw * LOT_DEPTH_K + 0.05) * U) + 16;
  minX = Math.floor(minX);
  minY = Math.floor(minY);
  maxX = Math.ceil(maxX);
  maxY = Math.ceil(maxY);
  const W = maxX - minX;
  const H = maxY - minY;

  const lamps: CarFrame["lamps"] = { tail: [], head: [], rearVisible: false };

  const frame = paint(
    W,
    H,
    o.scale,
    (g) => {
      g.translate(-minX, -minY);
      if (!o.noShadow) drawShadow(g, m, yaw);

      // Dark wheel wells on the near side, visible through the arch cut-outs.
      const nearSign = leftNear ? 1 : -1;
      const nearVis = Math.abs(dot(toWorld([0, 1, 0], yaw), VIEW));
      if (nearVis > 0.12) for (const wx of m.wheelX) {
        const c = proj(toWorld([wx, nearSign * (hw - 0.02), 0.36], yaw));
        g.fillStyle = "#15161c";
        g.beginPath();
        const ex = Math.abs(Math.cos(yaw)) * (m.wheelR + 0.08) * U + 4;
        g.ellipse(c[0], c[1], ex, (m.wheelR + 0.06) * U * 0.94, 0, 0, Math.PI * 2);
        g.fill();
      }

      if (!o.noWheels) for (const w of wheels) if (dot(w.outer, VIEW) > -0.3) drawTyre(g, w.c, w.outer, m.wheelR, yaw);

      for (const f of visible) drawFace(g, f, base, o.brake ?? false);

      // Door seams and a soft shoulder highlight on the near side.
      const sideN = toWorld([0, nearSign, 0], yaw);
      const sideVis = dot(sideN, VIEW);
      if (sideVis > 0.15) {
        g.strokeStyle = rgb(shade(base, 0.45), 0.55 * Math.min(1, sideVis * 1.5));
        g.lineWidth = 0.9;
        for (const dx of m.doors) {
          const a = proj(toWorld([dx, nearSign * hw, 0.3], yaw));
          const b = proj(toWorld([dx + 0.04, nearSign * hw, m.cabin[0][1] - 0.05], yaw));
          g.beginPath();
          g.moveTo(a[0], a[1]);
          g.lineTo(b[0], b[1]);
          g.stroke();
        }
        // Beltline highlight
        g.strokeStyle = rgb(shade(base, 1.45), 0.5 * sideVis);
        g.lineWidth = 1.2;
        g.beginPath();
        const topEnd = m.body.findIndex(([, z]) => z === 0.24);
        const top = m.body.slice(0, topEnd).filter(([, z]) => z > 0.7);
        top.forEach(([x, z], i) => {
          const p = proj(toWorld([x, nearSign * hw, z - 0.07], yaw));
          if (i) g.lineTo(p[0], p[1]);
          else g.moveTo(p[0], p[1]);
        });
        g.stroke();
        // Mirror
        const mp = proj(toWorld([m.cabin[3][0] - 0.12, nearSign * (hw + 0.08), m.cabin[3][1] + 0.08], yaw));
        g.fillStyle = rgb(shade(base, 0.8));
        g.beginPath();
        g.ellipse(mp[0], mp[1], 4, 3, 0, 0, Math.PI * 2);
        g.fill();
      }

      // Lamp anchors for runtime glows (turn signals, brake bloom).
      const rearN = toWorld([-1, 0, 0], yaw);
      lamps.rearVisible = dot(rearN, VIEW) > 0.05;
      for (const sgn of [1, -1]) {
        const t = proj(toWorld([rearX, sgn * (hw - 0.18), (tz[0] + tz[1]) / 2], yaw));
        lamps.tail.push([t[0], t[1]]);
        const h = proj(toWorld([frontX, sgn * (hw - 0.22), tz[0]], yaw));
        lamps.head.push([h[0], h[1]]);
      }
    },
    [-minX, -minY],
  );
  return { ...frame, lamps };
}

function drawFace(g: Ctx, f: Face, base: RGB, brake: boolean) {
  const pts = f.pts.map(proj);
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  const ys = pts.map((p) => p[1]);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  if (f.kind === "body") {
    const c = shadeFace(f, base);
    const gr = g.createLinearGradient(0, y0, 0, y1 + 0.01);
    gr.addColorStop(0, rgb(shade(c, f.n[2] > 0.5 ? 1.12 : 1.06)));
    gr.addColorStop(1, rgb(shade(c, 0.86)));
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = rgb(shade(c, 0.9), 0.6);
    g.lineWidth = 0.6;
    g.stroke();
  } else if (f.kind === "glass") {
    // Roof panels are body coloured; everything else is glass reflecting the sky.
    if (f.n[2] > 0.92) {
      const c = shadeFace(f, base);
      g.fillStyle = rgb(shade(c, 1.04));
      g.fill();
      return;
    }
    const facingUp = Math.max(0, f.n[2]);
    const gr = g.createLinearGradient(0, y0, 0, y1 + 0.01);
    gr.addColorStop(0, rgb(mix([92, 128, 160], [170, 205, 228], facingUp)));
    gr.addColorStop(1, rgb(mix([30, 40, 58], [70, 100, 130], facingUp)));
    g.fillStyle = gr;
    g.fill();
    // Body-coloured frame around the glass.
    g.strokeStyle = rgb(shadeFace(f, base));
    g.lineWidth = 2.4;
    g.stroke();
    // Diagonal sky reflection streak.
    g.save();
    g.clip();
    const xs = pts.map((p) => p[0]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    g.fillStyle = "rgba(235,245,255,0.22)";
    g.beginPath();
    const sx = x0 + (x1 - x0) * 0.35;
    g.moveTo(sx, y0 - 2);
    g.lineTo(sx + 9, y0 - 2);
    g.lineTo(sx - 4, y1 + 2);
    g.lineTo(sx - 13, y1 + 2);
    g.fill();
    g.restore();
  } else if (f.kind === "dark") {
    g.fillStyle = "#4a4c53";
    g.fill();
  } else if (f.kind === "tail") {
    g.fillStyle = brake ? "#ff4a3a" : "#a8262a";
    g.fill();
    if (brake) {
      g.save();
      g.globalCompositeOperation = "lighter";
      g.fillStyle = "rgba(255,90,60,0.35)";
      const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
      g.beginPath();
      g.arc(c[0], c[1], 7, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  } else if (f.kind === "head") {
    g.fillStyle = "#f4efd8";
    g.fill();
  }
}

function drawTyre(g: Ctx, c: V3, outer: V3, r: number, yaw: number) {
  // Sample the outer and inner discs of the tyre as projected ellipses.
  const axis = outer;
  const up: V3 = [0, 0, 1];
  const fwd = norm(cross(up, axis));
  const ring = (offset: number, rad: number): P2[] => {
    const pts: P2[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const p: V3 = [
        c[0] + axis[0] * offset + fwd[0] * Math.cos(a) * rad,
        c[1] + axis[1] * offset + fwd[1] * Math.cos(a) * rad,
        c[2] + Math.sin(a) * rad,
      ];
      pts.push(proj(p));
    }
    return pts;
  };
  const fill = (pts: P2[], style: string) => {
    g.fillStyle = style;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
  };
  fill(ring(-0.12, r), "#1b1c20");
  fill(ring(0.08, r), "#24252b");
  fill(ring(0.1, r * 0.62), "#9ea3aa");
  fill(ring(0.11, r * 0.34), "#c9ccd1");
  void yaw;
}

function drawShadow(g: Ctx, m: ModelDef, yaw: number) {
  // Contact shadow: the footprint pushed away from the sun, softened with the canvas
  // shadow trick (draw far off-canvas, let only the blurred shadow land here).
  // Shadow offsets/blur are in device pixels, so they are scaled by the context transform.
  const k = g.getTransform().a;
  const hl = m.length / 2 + 0.1;
  const hw = m.width / 2 + 0.05;
  const off: V3 = [-SUN[0] * 0.45, -SUN[1] * 0.45, 0];
  const shape = (inset: number, push: number) =>
    ([[-hl + inset, -hw + inset * 0.5], [hl - inset, -hw + inset * 0.5], [hl - inset, hw - inset * 0.5], [-hl + inset, hw - inset * 0.5]] as P2[]).map(([x, y]) => {
      const w = toWorld([x, y, 0], yaw);
      return proj([w[0] + off[0] * push, w[1] + off[1] * push, 0]);
    });
  const blurFill = (pts: P2[], color: string, blur: number) => {
    g.save();
    g.shadowColor = color;
    g.shadowBlur = blur * k;
    g.shadowOffsetX = 10000 * k;
    g.translate(-10000, 0);
    g.fillStyle = "#000";
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
    g.restore();
  };
  blurFill(shape(0, 1), "rgba(24,26,44,0.38)", 10);
  blurFill(shape(0.35, 0.2), "rgba(16,16,28,0.55)", 4);
}

/** A side-on wheel (tyre + spoked rim) for the player's car; rotated at runtime. */
export function renderWheel(model: CarModel, scale: number): Painted {
  const r = MODELS[model].wheelR * U;
  const s = r * 2 + 4;
  return paint(
    s,
    s,
    scale,
    (g) => {
      const c = s / 2;
      g.fillStyle = "#1d1e23";
      g.beginPath();
      g.ellipse(c, c, r, r * LOT_HEIGHT_K, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#2a2b31";
      g.beginPath();
      g.ellipse(c, c, r * 0.9, r * 0.9 * LOT_HEIGHT_K, 0, 0, Math.PI * 2);
      g.fill();
      // Rim
      const rr = r * 0.6;
      const gr = g.createRadialGradient(c - rr * 0.3, c - rr * 0.3, 1, c, c, rr);
      gr.addColorStop(0, "#e9ebee");
      gr.addColorStop(1, "#8d939b");
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(c, c, rr, rr * LOT_HEIGHT_K, 0, 0, Math.PI * 2);
      g.fill();
      // Five spokes (so rotation is visible).
      g.fillStyle = "#4d5259";
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.save();
        g.translate(c, c);
        g.scale(1, LOT_HEIGHT_K);
        g.rotate(a);
        g.beginPath();
        g.ellipse(rr * 0.55, 0, rr * 0.3, rr * 0.13, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      g.fillStyle = "#c3c7cc";
      g.beginPath();
      g.ellipse(c, c, rr * 0.22, rr * 0.22 * LOT_HEIGHT_K, 0, 0, Math.PI * 2);
      g.fill();
    },
    [s / 2, s / 2],
  );
}

