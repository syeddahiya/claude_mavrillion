/**
 * Campus architecture, painted as clean illustrated elevations seen from Lot 49
 * (looking north). Sources and interpretation notes: docs/art/geography.md.
 *
 * All sizes are in world units for the layer's parallax factor p, using
 * unitsPerMetreAt(p), so building heights stay proportional to the cars.
 */
import { P, unitsPerMetreAt } from "../projection";
import { type Ctx, type Painted, type RGB, haze, hex, mix, paint, rgb, rng, shade, speckle, vgrad } from "./canvas";

const LIMESTONE = hex("#dccfb2");
const LIMESTONE_SHADE = hex("#a99c83");
const ALUMINIUM = hex("#c2c8cd");
const CONCRETE = hex("#d6d2c8");
const BRICK = hex("#a65a3f");

/** Aerial perspective for the landmark layer. */
const H = (c: RGB, k = 0.16) => haze(c, k);

/** Glass that reflects the sky above and the treeline below. */
function glass(g: Ctx, x: number, y: number, w: number, h: number, seed: number, opts: { interior?: boolean; tint?: RGB } = {}) {
  const top = H(opts.tint ? mix(hex("#9fc2dc"), opts.tint, 0.3) : hex("#a8c9e0"));
  const midc = H(hex("#6f97b8"));
  const low = H(hex("#46667f"));
  g.fillStyle = vgrad(g, y, y + h, [
    [0, rgb(top)],
    [0.55, rgb(midc)],
    [0.85, rgb(low)],
    [1, rgb(H(hex("#3d5a5a")))],
  ]);
  g.fillRect(x, y, w, h);
  // Reflected treeline near the bottom of tall glass.
  if (h > 60) {
    const r = rng(seed);
    g.fillStyle = rgb(H(hex("#4a6b55")), 0.55);
    g.beginPath();
    g.moveTo(x, y + h);
    for (let i = 0; i <= w; i += 8) g.lineTo(x + i, y + h - h * 0.12 - r() * h * 0.08);
    g.lineTo(x + w, y + h);
    g.fill();
  }
  // Soft diagonal cloud reflections.
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const r = rng(seed + 7);
  for (let i = 0; i < Math.max(2, w / 90); i++) {
    const cx = x + r() * w;
    const cy = y + r() * h * 0.5;
    const gr = g.createRadialGradient(cx, cy, 1, cx, cy, 26 + r() * 40);
    gr.addColorStop(0, "rgba(255,252,240,0.34)");
    gr.addColorStop(1, "rgba(255,252,240,0)");
    g.fillStyle = gr;
    g.fillRect(cx - 70, cy - 70, 140, 140);
  }
  // Warm sun glint band (the sun is to the south-west, behind the viewer).
  g.fillStyle = "rgba(255,236,200,0.12)";
  g.beginPath();
  g.moveTo(x + w * 0.1, y);
  g.lineTo(x + w * 0.32, y);
  g.lineTo(x + w * 0.12, y + h);
  g.lineTo(x - w * 0.1, y + h);
  g.fill();
  g.restore();
}

function mullions(g: Ctx, x: number, y: number, w: number, h: number, dx: number, dy: number, color: RGB, lw = 1.1) {
  g.strokeStyle = rgb(color, 0.9);
  g.lineWidth = lw;
  g.beginPath();
  for (let i = x; i <= x + w + 0.1; i += dx) {
    g.moveTo(i, y);
    g.lineTo(i, y + h);
  }
  for (let j = y; j <= y + h + 0.1; j += dy) {
    g.moveTo(x, j);
    g.lineTo(x + w, j);
  }
  g.stroke();
}

function limestone(g: Ctx, x: number, y: number, w: number, h: number, seed: number, coursing = 6) {
  g.fillStyle = vgrad(g, y, y + h, [
    [0, rgb(H(shade(LIMESTONE, 1.06)))],
    [1, rgb(H(shade(LIMESTONE, 0.9)))],
  ]);
  g.fillRect(x, y, w, h);
  // Subtle coursing lines and stone grain.
  g.strokeStyle = rgb(H(LIMESTONE_SHADE), 0.35);
  g.lineWidth = 0.5;
  g.beginPath();
  for (let j = y + coursing; j < y + h; j += coursing) {
    g.moveTo(x, j);
    g.lineTo(x + w, j);
  }
  const r = rng(seed);
  for (let j = y; j < y + h; j += coursing) {
    const off = r() * 20;
    for (let i = x + off; i < x + w; i += 18 + r() * 10) {
      g.moveTo(i, j);
      g.lineTo(i, Math.min(y + h, j + coursing));
    }
  }
  g.stroke();
  speckle(g, x, y, w, h, Math.round((w * h) / 40), ["rgba(150,130,100,0.12)", "rgba(255,250,235,0.18)"], seed + 3, [0.5, 1.4]);
}

function shadowBand(g: Ctx, x: number, y: number, w: number, h: number, a = 0.28) {
  g.fillStyle = vgrad(g, y, y + h, [
    [0, `rgba(40,44,70,${a})`],
    [1, "rgba(40,44,70,0)"],
  ]);
  g.fillRect(x, y, w, h);
}

function people(g: Ctx, x: number, y: number, w: number, floorH: number, seed: number) {
  const r = rng(seed);
  const n = Math.floor(w / 45);
  for (let i = 0; i < n; i++) {
    if (r() < 0.4) continue;
    const px = x + 6 + r() * (w - 12);
    const hh = floorH * 0.34;
    g.fillStyle = rgb(H(hex(["#3b4660", "#7a4a3a", "#2f5560", "#5d4a6a"][Math.floor(r() * 4)]), 0.25), 0.8);
    g.fillRect(px - 1.2, y - hh, 2.4, hh * 0.72);
    g.beginPath();
    g.arc(px, y - hh - 1.2, 1.4, 0, Math.PI * 2);
    g.fill();
  }
}

export interface Landmark extends Painted {
  /** Where the pedestrian bridge meets the facade, in local units from the anchor. */
  bridgeDoor?: { x: number; y: number };
  /** Where an inter-building skybridge attaches on the right edge. */
  linkRight?: { x: number; y: number };
}

/**
 * Science & Engineering Innovation & Research building (SEIR), south side.
 * Confirmed: two wings flank a five-storey Great Hall; four-storey lab wing and
 * two-storey classroom wing; glass-and-aluminium curtainwall on a local Texas
 * limestone base; exposed concrete portico columns about 48 ft tall.
 * Interpreted: exact proportions, fin rhythm, colours and roof equipment.
 */
export function paintSEIR(scale: number): Landmark {
  const u = unitsPerMetreAt(P.landmarks);
  const W = 1420;
  const classW = 430;
  const hallX = classW;
  const hallW = 330;
  const labX = hallX + hallW;
  const labW = W - labX;
  const hClass = 10.5 * u;
  const hHall = 27 * u;
  const hLab = 21 * u;
  const pent = 3.5 * u;
  const Ht = Math.ceil(hHall + 24);
  const base = Ht;
  const floorLab = (hLab - 4.6 * u) / 3;
  const door = { x: labX + 230, y: -(5 * u) };

  const art = paint(
    W + 20,
    Ht + 6,
    scale,
    (g) => {
      // --- Classroom wing (2 storeys, limestone with deep-set glazing) ---
      const cTop = base - hClass;
      limestone(g, 0, cTop, classW, hClass, 11);
      const bays = 10;
      const bw = classW / bays;
      for (let i = 0; i < bays; i++) {
        const x = i * bw + bw * 0.16;
        glass(g, x, cTop + hClass * 0.16, bw * 0.68, hClass * 0.3, 20 + i);
        glass(g, x, cTop + hClass * 0.58, bw * 0.68, hClass * 0.3, 40 + i);
        shadowBand(g, x, cTop + hClass * 0.16, bw * 0.68, 4);
        shadowBand(g, x, cTop + hClass * 0.58, bw * 0.68, 4);
      }
      // Coping
      g.fillStyle = rgb(H(shade(LIMESTONE, 1.1)));
      g.fillRect(-2, cTop - 4, classW + 2, 5);
      // --- Lab wing (4 storeys: limestone base + glass/aluminium curtainwall with fins) ---
      const lTop = base - hLab;
      const baseH = 4.6 * u;
      // Rooftop mechanical screen, set back
      g.fillStyle = rgb(H(shade(ALUMINIUM, 0.92)));
      g.fillRect(labX + 120, lTop - pent, labW - 220, pent);
      g.strokeStyle = rgb(H(shade(ALUMINIUM, 0.75)), 0.7);
      g.lineWidth = 0.6;
      g.beginPath();
      for (let x = labX + 124; x < labX + labW - 100; x += 4) {
        g.moveTo(x, lTop - pent + 1);
        g.lineTo(x, lTop);
      }
      g.stroke();
      glass(g, labX, lTop, labW, hLab - baseH, 3, { tint: hex("#b8d3c8") });
      mullions(g, labX, lTop, labW, hLab - baseH, 14, floorLab, H(ALUMINIUM), 0.7);
      // Floor-edge spandrels and sun-shade louvres
      for (let f = 0; f < 3; f++) {
        const y = lTop + f * floorLab;
        g.fillStyle = rgb(H(shade(ALUMINIUM, 1.02)));
        g.fillRect(labX, y + floorLab - 5, labW, 5);
        g.fillStyle = rgb(H(shade(ALUMINIUM, 1.12)));
        g.fillRect(labX - 2, y + floorLab * 0.32, labW + 2, 2.2);
        shadowBand(g, labX, y + floorLab * 0.32 + 2.2, labW, 6, 0.18);
      }
      // Vertical aluminium fins
      for (let x = labX + 7; x < labX + labW; x += 28) {
        g.fillStyle = rgb(H(shade(ALUMINIUM, 1.08)));
        g.fillRect(x, lTop, 3, hLab - baseH);
        g.fillStyle = "rgba(40,48,70,0.18)";
        g.fillRect(x + 3, lTop, 3, hLab - baseH);
      }
      // Lab benches and lights visible inside ("science on display")
      for (let f = 0; f < 3; f++) {
        const y = lTop + f * floorLab + floorLab - 6;
        people(g, labX + 10, y, labW - 20, floorLab, 70 + f);
      }
      // Parapet
      g.fillStyle = rgb(H(shade(ALUMINIUM, 1.08)));
      g.fillRect(labX, lTop - 4, labW, 5);
      // Limestone base
      limestone(g, labX, base - baseH, labW, baseH, 12, 5);
      for (let x = labX + 26; x < labX + labW - 20; x += 62) {
        glass(g, x, base - baseH + 10, 40, baseH - 14, 90 + x);
        shadowBand(g, x, base - baseH + 10, 40, 5);
      }
      // Bridge landing: a recessed glass door at the second level, with a canopy.
      g.fillStyle = rgb(H(shade(LIMESTONE, 0.78)));
      g.fillRect(door.x - 26, base + door.y - 50, 52, 50);
      glass(g, door.x - 20, base + door.y - 44, 40, 44, 5);
      g.fillStyle = rgb(H(shade(ALUMINIUM, 1.12)));
      g.fillRect(door.x - 34, base + door.y - 54, 68, 4);
      shadowBand(g, door.x - 34, base + door.y - 50, 68, 10, 0.3);
      // East return of the lab wing in shade, for volume
      g.fillStyle = rgb(H(shade(ALUMINIUM, 0.66)));
      g.fillRect(labX + labW, lTop, 12, hLab);
      // --- Great Hall (5 storeys of glass, interior levels visible) ---
      const hTop = base - hHall;
      glass(g, hallX, hTop, hallW, hHall, 9);
      // Interior floor plates with warm light
      for (let f = 1; f < 5; f++) {
        const y = hTop + f * (hHall / 5.4);
        g.fillStyle = rgb(H(hex("#e9e1cf"), 0.2), 0.75);
        g.fillRect(hallX + 30, y, hallW - 60, 3);
        g.fillStyle = "rgba(255,226,170,0.16)";
        g.fillRect(hallX + 30, y - hHall / 5.4 + 4, hallW - 60, hHall / 5.4 - 4);
        people(g, hallX + 34, y, hallW - 68, hHall / 5.4, 30 + f);
      }
      mullions(g, hallX, hTop, hallW, hHall, 22, hHall / 8, H(ALUMINIUM), 0.8);
      // Roof slab
      g.fillStyle = rgb(H(shade(CONCRETE, 1.05)));
      g.fillRect(hallX - 10, hTop - 7, hallW + 20, 8);
      g.fillStyle = "rgba(40,44,70,0.25)";
      g.fillRect(hallX - 10, hTop + 1, hallW + 20, 3);
      // Portico: very tall slender concrete columns with a thin canopy.
      const colH = 14.6 * u;
      const canopyY = base - colH;
      g.fillStyle = rgb(H(shade(CONCRETE, 1.08)));
      g.fillRect(hallX - 30, canopyY - 6, hallW + 60, 7);
      shadowBand(g, hallX - 30, canopyY + 1, hallW + 60, 22, 0.32);
      for (let i = 0; i < 7; i++) {
        const x = hallX - 18 + i * ((hallW + 36) / 6);
        // cast shadow on the glass behind (sun from the left)
        g.fillStyle = "rgba(30,40,70,0.16)";
        g.fillRect(x + 6, canopyY, 7, colH);
        g.fillStyle = vgrad(g, canopyY, base, [
          [0, rgb(H(shade(CONCRETE, 1.12)))],
          [1, rgb(H(shade(CONCRETE, 0.96)))],
        ]);
        g.fillRect(x - 3.5, canopyY, 7, colH);
        g.fillStyle = rgb(H(shade(CONCRETE, 0.8)), 0.8);
        g.fillRect(x + 2, canopyY, 1.5, colH);
      }
      // Plinth / steps across the whole building
      g.fillStyle = rgb(H(shade(LIMESTONE, 0.94)));
      g.fillRect(-4, base - 3, W + 16, 4);
      // Soft ambient occlusion where the classroom wing meets the hall
      g.fillStyle = hgradRect(g, hallX - 14, hallX, "rgba(30,36,60,0)", "rgba(30,36,60,0.2)");
      g.fillRect(hallX - 14, cTop, 14, hClass);
    },
    [0, base],
  );
  return { ...art, bridgeDoor: door, linkRight: { x: labX + labW + 12, y: -(5 * u) } };
}

function hgradRect(g: Ctx, x0: number, x1: number, a: string, b: string) {
  const gr = g.createLinearGradient(x0, 0, x1, 0);
  gr.addColorStop(0, a);
  gr.addColorStop(1, b);
  return gr;
}

/**
 * Life Science Building, linked to SEIR by a two-storey bridge (confirmed by the
 * architect). Its facade here (warm brick, punched windows, stone trim) is an
 * interpretation consistent with UTA's older academic buildings.
 */
export function paintLifeScience(scale: number): Landmark {
  const u = unitsPerMetreAt(P.landmarks);
  const W = 640;
  const Hh = 19 * u;
  const link = 64;
  return paint(
    W + link,
    Hh + 14,
    scale,
    (g) => {
      const base = Hh + 14;
      const x0 = link;
      // Two-storey glazed link to SEIR
      const lh = 9 * u;
      glass(g, 0, base - lh - 2 * u, link, lh, 61);
      mullions(g, 0, base - lh - 2 * u, link, lh, 16, lh / 2, H(ALUMINIUM), 0.7);
      g.fillStyle = rgb(H(shade(ALUMINIUM, 1.08)));
      g.fillRect(0, base - lh - 2 * u - 4, link, 4);
      g.fillRect(0, base - 2 * u, link, 3);
      g.fillStyle = rgb(H(shade(CONCRETE, 0.95)));
      g.fillRect(link * 0.45, base - 2 * u, 6, 2 * u);
      brickBlock(g, x0, base - Hh, W, Hh, 5, 21, true);
    },
    [0, Hh + 14],
  );
}

function brickBlock(g: Ctx, x: number, y: number, w: number, h: number, floors: number, seed: number, stoneBands: boolean, color = BRICK) {
  g.fillStyle = vgrad(g, y, y + h, [
    [0, rgb(H(shade(color, 1.05)))],
    [1, rgb(H(shade(color, 0.88)))],
  ]);
  g.fillRect(x, y, w, h);
  speckle(g, x, y, w, h, Math.round((w * h) / 18), ["rgba(90,40,30,0.18)", "rgba(220,150,120,0.14)"], seed, [0.8, 2]);
  const fh = h / floors;
  // Stone string-courses
  if (stoneBands) {
    g.fillStyle = rgb(H(shade(LIMESTONE, 1.02)));
    for (let f = 0; f <= floors; f++) g.fillRect(x - 2, y + f * fh - 2, w + 4, 3);
  }
  // Punched windows with reveals
  const cols = Math.floor(w / 34);
  const cw = w / cols;
  const r = rng(seed);
  for (let f = 0; f < floors; f++)
    for (let c = 0; c < cols; c++) {
      const wx = x + c * cw + cw * 0.26;
      const wy = y + f * fh + fh * 0.24;
      const ww = cw * 0.48;
      const wh = fh * 0.56;
      glass(g, wx, wy, ww, wh, seed * 100 + f * 31 + c);
      // blinds, some half-drawn
      if (r() < 0.35) {
        g.fillStyle = rgb(H(hex("#e8dfc9")), 0.85);
        g.fillRect(wx, wy, ww, wh * (0.25 + r() * 0.5));
      }
      shadowBand(g, wx, wy, ww, 3, 0.35);
      g.fillStyle = rgb(H(shade(LIMESTONE, 1.05)));
      g.fillRect(wx - 1, wy + wh, ww + 2, 2);
    }
  // Parapet + roof shade
  g.fillStyle = rgb(H(shade(color, 0.8)));
  g.fillRect(x - 2, y - 5, w + 4, 6);
  g.fillStyle = rgb(H(shade(LIMESTONE, 1.06)));
  g.fillRect(x - 3, y - 7, w + 6, 3);
  // Shaded east return
  g.fillStyle = rgb(H(shade(color, 0.62)));
  g.fillRect(x + w, y - 5, 10, h + 5);
}

/** Kalpana Chawla Hall (residence hall, south campus). Facade is an interpretation. */
export function paintResidenceHall(scale: number): Landmark {
  const u = unitsPerMetreAt(P.landmarks);
  const W = 760;
  const Hh = 17 * u;
  return paint(
    W + 20,
    Hh + 30,
    scale,
    (g) => {
      const base = Hh + 30;
      brickBlock(g, 0, base - Hh, 300, Hh, 5, 33, false, hex("#b8714f"));
      // Central stucco stair tower with a pitched metal roof
      g.fillStyle = rgb(H(hex("#e6dcc8")));
      g.fillRect(300, base - Hh - 18, 160, Hh + 18);
      glass(g, 340, base - Hh + 10, 80, Hh - 40, 4);
      mullions(g, 340, base - Hh + 10, 80, Hh - 40, 20, (Hh - 40) / 5, H(ALUMINIUM), 0.7);
      g.fillStyle = rgb(H(hex("#5e6f7f")));
      g.beginPath();
      g.moveTo(292, base - Hh - 16);
      g.lineTo(380, base - Hh - 30);
      g.lineTo(468, base - Hh - 16);
      g.closePath();
      g.fill();
      brickBlock(g, 460, base - Hh, 300, Hh, 5, 34, false, hex("#b8714f"));
      // Entrance canopy
      g.fillStyle = rgb(H(hex("#2f5e8f")));
      g.fillRect(345, base - 30, 70, 5);
      g.fillStyle = rgb(H(hex("#4a3a30")));
      g.fillRect(366, base - 25, 28, 25);
    },
    [0, Hh + 30],
  );
}

/** College Park Center (arena, east end of campus), as a distant silhouette. */
export function paintArena(scale: number, hazeAmt: number): Painted {
  const W = 520;
  const Hh = 120;
  return paint(W, Hh, scale, (g) => {
    const c = haze(hex("#8d9fb0"), hazeAmt);
    g.fillStyle = rgb(c);
    g.beginPath();
    g.moveTo(0, Hh);
    g.lineTo(0, 60);
    g.quadraticCurveTo(W / 2, -20, W, 60);
    g.lineTo(W, Hh);
    g.fill();
    g.fillStyle = rgb(mix(c, [255, 255, 255], 0.25));
    g.fillRect(30, 70, W - 60, 6);
    g.fillStyle = rgb(mix(c, [40, 60, 90], 0.25));
    g.fillRect(0, 92, W, Hh - 92);
  });
}

/** Distant campus skyline pieces for the far layer (hazy, low contrast, non-repeating). */
export function paintFarCampus(scale: number): Painted {
  const W = 2600;
  const Hh = 190;
  return paint(W, Hh, scale, (g) => {
    const r = rng(77);
    const far = (k: number) => rgb(haze(hex("#7b8fa3"), k));
    // Tree mass along the horizon
    g.fillStyle = far(0.55);
    g.beginPath();
    g.moveTo(0, Hh);
    for (let x = 0; x <= W; x += 14) g.lineTo(x, Hh - 26 - Math.sin(x * 0.013) * 8 - r() * 10);
    g.lineTo(W, Hh);
    g.fill();
    // A handful of distinct masses: a library-like tower, lab blocks, a garage, a stack.
    const pieces: Array<[number, number, number, number]> = [
      [120, 140, 70, 0.5],
      [260, 90, 110, 0.55],
      [520, 170, 64, 0.45], // tall library-like tower
      [590, 110, 120, 0.52],
      [900, 70, 220, 0.6], // garage
      [1300, 120, 90, 0.5],
      [1420, 84, 160, 0.56],
      [1800, 150, 54, 0.48],
      [1870, 96, 140, 0.55],
      [2250, 110, 120, 0.52],
    ];
    for (const [x, h, w, k] of pieces) {
      g.fillStyle = far(k);
      g.fillRect(x, Hh - h, w, h);
      g.fillStyle = far(k - 0.08);
      g.fillRect(x, Hh - h, w * 0.18, h);
      // faint window rows
      g.fillStyle = far(k + 0.12);
      for (let y = Hh - h + 10; y < Hh - 30; y += 12) g.fillRect(x + w * 0.24, y, w * 0.68, 2);
    }
    // Library-style crown on the tall block
    g.fillStyle = far(0.42);
    g.fillRect(512, Hh - 182, 80, 14);
  }, [0, 190]);
}

const PRECAST = hex("#e3d8c2");
const PRECAST_SHADE = hex("#b9ab92");

/** A flag on a pole (anchor at the pole base). Drawn into the building canvas. */
function flagpole(g: Ctx, x: number, base: number, h: number, color: RGB, seed: number) {
  g.strokeStyle = rgb(H(hex("#d7dade")));
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(x, base);
  g.lineTo(x, base - h);
  g.stroke();
  const r = rng(seed);
  g.fillStyle = rgb(H(color));
  g.beginPath();
  g.moveTo(x + 0.7, base - h + 2);
  const fw = 26;
  const fh = 15;
  g.bezierCurveTo(x + fw * 0.4, base - h - 2 + r() * 3, x + fw * 0.7, base - h + 5, x + fw, base - h + 2 + r() * 2);
  g.lineTo(x + fw, base - h + 2 + fh);
  g.bezierCurveTo(x + fw * 0.7, base - h + fh + 5, x + fw * 0.4, base - h + fh - 1, x + 0.7, base - h + fh + 2);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.18)";
  g.fillRect(x + 1, base - h + 3, fw * 0.45, 3);
}

/** Broad plaza steps in front of a building (local coordinates, base = ground line). */
function steps(g: Ctx, x: number, base: number, w: number, n = 4) {
  for (let i = 0; i < n; i++) {
    const y = base - (n - i) * 2.6;
    g.fillStyle = rgb(H(shade(CONCRETE, i % 2 ? 0.98 : 1.06)));
    g.fillRect(x - i * 6, y, w + i * 12, 2.6);
  }
}

/**
 * Central Library: the six-storey block at the heart of campus, facing the
 * Library Mall. Interpreted as a mid-century precast facade with deep vertical
 * fins over dark glazing, a recessed glass ground floor and a top-floor band.
 */
export function paintCentralLibrary(scale: number): Landmark {
  const u = unitsPerMetreAt(P.landmarks);
  const W = 600;
  const Hh = 28 * u;
  const mall = 150; // plaza to the left with flags
  return paint(
    W + mall + 20,
    Hh + 30,
    scale,
    (g) => {
      const base = Hh + 30;
      const x0 = mall;
      const top = base - Hh;
      const ground = 4.6 * u;
      // Body
      g.fillStyle = vgrad(g, top, base, [
        [0, rgb(H(shade(PRECAST, 1.06)))],
        [1, rgb(H(shade(PRECAST, 0.9)))],
      ]);
      g.fillRect(x0, top, W, Hh - ground);
      // Glazing strips between fins (floors 2-5)
      const fins = 22;
      const fw = W / fins;
      const glazeTop = top + 4.4 * u;
      const glazeH = Hh - ground - 4.4 * u - 6;
      for (let i = 0; i < fins; i++) {
        const gx = x0 + i * fw + fw * 0.3;
        glass(g, gx, glazeTop, fw * 0.4, glazeH, 500 + i, { tint: hex("#7f9cb3") });
        // floor lines across the slot
        g.fillStyle = rgb(H(PRECAST_SHADE), 0.8);
        for (let f = 1; f < 4; f++) g.fillRect(gx, glazeTop + (glazeH / 4) * f, fw * 0.4, 2);
        // fin shadow (sun from the west: shadow on each fin's east side)
        g.fillStyle = rgb(H(shade(PRECAST, 0.74)), 0.7);
        g.fillRect(gx + fw * 0.4, glazeTop, fw * 0.08, glazeH);
      }
      // Top-floor band with a continuous ribbon window
      g.fillStyle = rgb(H(shade(PRECAST, 1.1)));
      g.fillRect(x0 - 6, top - 6, W + 12, 8);
      glass(g, x0 + 8, top + 1.2 * u, W - 16, 1.6 * u, 590);
      mullions(g, x0 + 8, top + 1.2 * u, W - 16, 1.6 * u, 24, 1.6 * u, H(PRECAST_SHADE), 0.8);
      shadowBand(g, x0, top + 2, W, 10, 0.25);
      // Recessed glass ground floor behind slim columns
      const gy = base - ground;
      g.fillStyle = rgb(H(shade(PRECAST, 0.62)));
      g.fillRect(x0, gy, W, ground);
      glass(g, x0 + 10, gy + 6, W - 20, ground - 8, 591, { interior: true });
      people(g, x0 + 10, base - 2, W - 20, ground, 77);
      shadowBand(g, x0, gy, W, 14, 0.45);
      g.fillStyle = rgb(H(shade(PRECAST, 1.02)));
      for (let i = 0; i <= 12; i++) g.fillRect(x0 + (W / 12) * i - 2.5, gy, 5, ground);
      // East return in shade
      g.fillStyle = rgb(H(shade(PRECAST, 0.7)));
      g.fillRect(x0 + W, top - 6, 12, Hh + 6);
      // Library Mall: flags and steps
      steps(g, x0 + 40, base, W - 80);
      flagpole(g, 30, base, 9 * u, hex("#1f4f8a"), 1);
      flagpole(g, 70, base, 10 * u, hex("#b83a2e"), 2);
      flagpole(g, 110, base, 9 * u, hex("#e0812f"), 3);
      g.fillStyle = rgb(H(shade(CONCRETE, 1.04)));
      g.fillRect(0, base - 3, mall + 10, 3);
    },
    [0, Hh + 30],
  );
}

/**
 * University Center: the student union. Interpreted as warm brick wings either
 * side of a tall glazed atrium with a shallow vaulted roof and a wide canopy.
 */
export function paintUniversityCenter(scale: number): Landmark {
  const u = unitsPerMetreAt(P.landmarks);
  const W = 620;
  const Hh = 15 * u;
  const atriumW = 190;
  return paint(
    W + 20,
    Hh + 46,
    scale,
    (g) => {
      const base = Hh + 46;
      const wing = (W - atriumW) / 2;
      brickBlock(g, 0, base - Hh, wing, Hh, 3, 41, true, hex("#b06247"));
      brickBlock(g, wing + atriumW, base - Hh, wing, Hh, 3, 42, true, hex("#b06247"));
      // Atrium: taller glass box with a vaulted roof
      const ay = base - Hh - 26;
      glass(g, wing, ay, atriumW, Hh + 26, 610, { interior: true });
      mullions(g, wing, ay, atriumW, Hh + 26, 19, (Hh + 26) / 4, H(ALUMINIUM), 0.8);
      g.fillStyle = rgb(H(shade(ALUMINIUM, 1.05)));
      g.beginPath();
      g.moveTo(wing - 6, ay + 2);
      g.quadraticCurveTo(wing + atriumW / 2, ay - 26, wing + atriumW + 6, ay + 2);
      g.lineTo(wing + atriumW + 6, ay + 6);
      g.quadraticCurveTo(wing + atriumW / 2, ay - 20, wing - 6, ay + 6);
      g.closePath();
      g.fill();
      people(g, wing + 6, base - 2, atriumW - 12, Hh / 3, 88);
      people(g, wing + 6, base - Hh / 3 - 2, atriumW - 12, Hh / 3, 89);
      // Entrance canopy and steps
      g.fillStyle = rgb(H(hex("#2f5e8f")));
      g.fillRect(wing - 20, base - 3.4 * u, atriumW + 40, 5);
      g.fillStyle = "rgba(30,36,60,0.25)";
      g.fillRect(wing - 20, base - 3.4 * u + 5, atriumW + 40, 6);
      steps(g, wing + 10, base, atriumW - 20, 3);
    },
    [0, Hh + 46],
  );
}

/**
 * Maverick Activities Center (the campus gym). Interpreted as a long modern
 * recreation hall: a full-height glass front showing courts, a climbing wall
 * and a running track, under a sweeping metal roof with a deep sunshade.
 */
export function paintActivitiesCenter(scale: number): Landmark {
  const u = unitsPerMetreAt(P.landmarks);
  const W = 860;
  const Hh = 16 * u;
  return paint(
    W + 30,
    Hh + 40,
    scale,
    (g) => {
      const base = Hh + 40;
      const top = base - Hh;
      // Solid metal-panel end block (left)
      const endW = 170;
      g.fillStyle = vgrad(g, top - 14, base, [
        [0, rgb(H(hex("#aeb9c3")))],
        [1, rgb(H(hex("#7f8c98")))],
      ]);
      g.fillRect(0, top - 14, endW, Hh + 14);
      g.strokeStyle = rgb(H(hex("#8a96a1")), 0.7);
      g.lineWidth = 0.8;
      g.beginPath();
      for (let x = 10; x < endW; x += 14) {
        g.moveTo(x, top - 14);
        g.lineTo(x, base);
      }
      g.stroke();
      // Orange accent stripe and a blue band
      g.fillStyle = rgb(H(hex("#e0782f")));
      g.fillRect(0, top + Hh * 0.38, endW, 5);
      g.fillStyle = rgb(H(hex("#2f5e8f")));
      g.fillRect(0, top + Hh * 0.38 + 5, endW, 3);
      // Glass hall
      const gx = endW;
      const gw = W - endW;
      // Interior first, then glass on top at partial opacity so the activity shows through.
      g.fillStyle = rgb(H(hex("#bf9a68")));
      g.fillRect(gx, top, gw, Hh); // court floor and walls (warm wood)
      g.fillStyle = rgb(H(hex("#a07a4a")));
      g.fillRect(gx, base - 2.4 * u, gw, 2.4 * u);
      // Running track at mezzanine level
      g.fillStyle = rgb(H(hex("#b6503a")));
      g.fillRect(gx, top + Hh * 0.45, gw, 6);
      // Climbing wall with holds
      const cwx = gx + 30;
      g.fillStyle = rgb(H(hex("#8e9aa6")));
      g.fillRect(cwx, top + 8, 70, Hh - 8);
      const r = rng(71);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = rgb(H(hex(["#e0412f", "#f2c230", "#2f9be0", "#3fbf5a"][i % 4])));
        g.beginPath();
        g.arc(cwx + 6 + r() * 58, top + 12 + r() * (Hh - 20), 1.6, 0, Math.PI * 2);
        g.fill();
      }
      // Basketball hoops
      for (const hx of [gx + 230, gx + 560]) {
        g.fillStyle = rgb(H(hex("#fafafa")));
        g.fillRect(hx - 10, base - 4.2 * u, 20, 12);
        g.strokeStyle = rgb(H(hex("#e0782f")));
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(hx - 5, base - 4.2 * u + 13);
        g.lineTo(hx + 5, base - 4.2 * u + 13);
        g.stroke();
      }
      people(g, gx + 120, base - 2, gw - 140, 3.2 * u, 99);
      people(g, gx + 120, top + Hh * 0.45, gw - 140, 3.2 * u, 98);
      // Glass over it
      g.globalAlpha = 0.38;
      glass(g, gx, top, gw, Hh, 720);
      g.globalAlpha = 1;
      mullions(g, gx, top, gw, Hh, 36, Hh / 3, H(ALUMINIUM), 0.9);
      // Sweeping roof with a deep sunshade
      g.fillStyle = rgb(H(hex("#e7eaec")));
      g.beginPath();
      g.moveTo(endW - 10, top - 4);
      g.quadraticCurveTo(endW + gw * 0.5, top - 34, W + 24, top - 10);
      g.lineTo(W + 24, top - 2);
      g.quadraticCurveTo(endW + gw * 0.5, top - 24, endW - 10, top + 4);
      g.closePath();
      g.fill();
      shadowBand(g, gx, top, gw, 22, 0.35);
      // Entry canopy
      g.fillStyle = rgb(H(hex("#2f5e8f")));
      g.fillRect(gx - 26, base - 3.2 * u, 120, 5);
      steps(g, gx - 10, base, 90, 3);
    },
    [0, Hh + 40],
  );
}
