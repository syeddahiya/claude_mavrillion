/**
 * Sky, vegetation, ground surfaces and lot furniture. Painted once per bake
 * scale; see canvas.ts. Colours follow docs/art/style-guide.md.
 */
import { LOT_DEPTH_K, UNITS_PER_METRE as U, unitsPerMetreAt } from "../projection";
import {
  type Ctx, type Painted, type RGB, canopy, haze, hex, mix, paint, poly, rgb, rng, shade, softShadow, speckle, vgrad,
} from "./canvas";

// ---------- sky ----------

// A clear, sunny Texas afternoon: deep saturated zenith down to a warm, bright horizon.
export const SKY_STOPS: Array<[number, string]> = [
  [0, "#3b8ad8"],
  [0.35, "#67aee9"],
  [0.6, "#9fd0f3"],
  [0.8, "#d4ebf5"],
  [1, "#fff0cf"],
];

export function paintSky(): Painted {
  return paint(4, 512, 1, (g) => {
    g.fillStyle = vgrad(g, 0, 512, SKY_STOPS);
    g.fillRect(0, 0, 4, 512);
  }, [0, 0]);
}

/** The sun in the upper left: a bright disc, a warm glow and soft rays. */
export function paintSunBloom(): Painted {
  return paint(512, 512, 1, (g) => {
    // Soft rays
    g.save();
    g.translate(256, 256);
    for (let i = 0; i < 14; i++) {
      g.rotate((Math.PI * 2) / 14);
      const gr = g.createLinearGradient(0, 0, 250, 0);
      gr.addColorStop(0, "rgba(255,246,214,0.22)");
      gr.addColorStop(1, "rgba(255,246,214,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(250, -12 - (i % 3) * 6);
      g.lineTo(250, 12 + (i % 3) * 6);
      g.closePath();
      g.fill();
    }
    g.restore();
    const gr = g.createRadialGradient(256, 256, 0, 256, 256, 256);
    gr.addColorStop(0, "rgba(255,252,236,1)");
    gr.addColorStop(0.07, "rgba(255,248,222,0.98)");
    gr.addColorStop(0.1, "rgba(255,240,200,0.6)");
    gr.addColorStop(0.3, "rgba(255,232,186,0.3)");
    gr.addColorStop(1, "rgba(255,230,190,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 512);
  }, [256, 256]);
}

/** Soft cumulus: lit warm-white tops, cool grey-blue undersides, flat base. */
export function paintCloud(seed: number, w: number, h: number, scale: number): Painted {
  return paint(w, h, scale, (g) => {
    const r = rng(seed);
    const puffs: Array<[number, number, number]> = [];
    const n = 7 + Math.floor(r() * 6);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const px = w * (0.12 + t * 0.76) + (r() - 0.5) * w * 0.06;
      const rad = h * (0.2 + Math.sin(t * Math.PI) * 0.26) * (0.8 + r() * 0.4);
      const py = h * 0.78 - rad * (0.55 + r() * 0.3);
      puffs.push([px, py, rad]);
    }
    const base = h * 0.8;
    g.save();
    g.beginPath();
    g.rect(0, 0, w, base + 2);
    g.clip();
    // shadow layer
    g.fillStyle = "#c9d4e2";
    puffs.forEach(([x, y, rr]) => {
      g.beginPath();
      g.arc(x, y + rr * 0.12, rr, 0, Math.PI * 2);
      g.fill();
    });
    // lit layer, offset up-left toward the sun
    puffs.forEach(([x, y, rr]) => {
      const gr = g.createRadialGradient(x - rr * 0.35, y - rr * 0.45, rr * 0.1, x, y, rr);
      gr.addColorStop(0, "#fffdf6");
      gr.addColorStop(0.65, "#f3f2ee");
      gr.addColorStop(1, "rgba(226,232,240,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x - rr * 0.06, y - rr * 0.1, rr * 0.92, 0, Math.PI * 2);
      g.fill();
    });
    g.restore();
    // Soft flat base
    g.fillStyle = vgrad(g, base - 10, base + 2, [
      [0, "rgba(201,212,226,0)"],
      [1, "rgba(190,203,220,0.85)"],
    ]);
    g.fillRect(w * 0.1, base - 10, w * 0.8, 12);
  }, [w / 2, h]);
}

/** High, wispy cirrus: thin brushed streaks, nearly transparent. */
export function paintCirrus(seed: number, w: number, scale: number): Painted {
  const h = w * 0.18;
  return paint(w, h, scale, (g) => {
    const r = rng(seed);
    g.lineCap = "round";
    for (let i = 0; i < 9; i++) {
      const y = h * (0.25 + r() * 0.55);
      const x0 = w * r() * 0.3;
      const x1 = w * (0.6 + r() * 0.4);
      g.strokeStyle = `rgba(255,255,255,${0.18 + r() * 0.22})`;
      g.lineWidth = 2 + r() * 5;
      g.beginPath();
      g.moveTo(x0, y);
      g.bezierCurveTo(x0 + (x1 - x0) * 0.3, y - h * 0.25 * r(), x0 + (x1 - x0) * 0.7, y + h * 0.2 * r(), x1, y - h * 0.1);
      g.stroke();
    }
  }, [w / 2, h / 2]);
}

// ---------- vegetation ----------

export type TreeKind = "oak" | "elm" | "crape" | "redoak" | "redbud" | "yaupon";

const GREENS: Record<TreeKind, { dark: RGB; mid: RGB; light: RGB; glow: RGB }> = {
  oak: { dark: hex("#2c4a30"), mid: hex("#4b7140"), light: hex("#86a457"), glow: hex("#d6d98e") },
  elm: { dark: hex("#2f4d2e"), mid: hex("#557a3f"), light: hex("#93b05a"), glow: hex("#dfe09a") },
  crape: { dark: hex("#3b5a34"), mid: hex("#5f8445"), light: hex("#9ab866"), glow: hex("#e8d5d0") },
  // Shumard red oak: deeper, bluer green with a few rusty leaves.
  redoak: { dark: hex("#243f2c"), mid: hex("#3f6340"), light: hex("#79995a"), glow: hex("#d9c58a") },
  // Eastern redbud: fresh yellow-green under magenta blossom.
  redbud: { dark: hex("#3d5b30"), mid: hex("#678c44"), light: hex("#a8c46a"), glow: hex("#f0d8e8") },
  // Yaupon holly: small, dense and dark evergreen.
  yaupon: { dark: hex("#1f3a26"), mid: hex("#34573a"), light: hex("#5f8150"), glow: hex("#b9c98a") },
};

function hazePalette(p: { dark: RGB; mid: RGB; light: RGB; glow: RGB }, k: number) {
  return { dark: haze(p.dark, k), mid: haze(p.mid, k), light: haze(p.light, k), glow: haze(p.glow, k) };
}

/**
 * A tree at parallax p (size scales with p). Live oaks are broad and low,
 * cedar elms taller and narrower, crape myrtles small multi-trunked with
 * pink blossom. Anchor = trunk base.
 */
export function paintTree(kind: TreeKind, seed: number, p: number, scale: number, hazeAmt = 0, heightM?: number): Painted {
  const u = unitsPerMetreAt(p);
  const r = rng(seed);
  const defaultH: Record<TreeKind, number> = { oak: 9 + r() * 2, elm: 11 + r() * 3, crape: 5 + r() * 1.2, redoak: 10 + r() * 2, redbud: 4.6 + r(), yaupon: 3.4 + r() * 0.8 };
  const spreadK: Record<TreeKind, number> = { oak: 1.35, elm: 0.75, crape: 0.9, redoak: 0.85, redbud: 1.05, yaupon: 0.8 };
  const hM = heightM ?? defaultH[kind];
  const spreadM = hM * spreadK[kind];
  const w = spreadM * u + 20;
  const h = hM * u + 10;
  const pal = hazePalette(GREENS[kind], hazeAmt);
  const bark = haze(hex(kind === "crape" ? "#9a8270" : kind === "redbud" ? "#4a3a33" : kind === "yaupon" ? "#8a8478" : "#5a4636"), hazeAmt);
  const multiStem = kind === "crape" || kind === "yaupon" || kind === "redbud";
  return paint(w, h, scale, (g) => {
    const cx = w / 2;
    const base = h - 2;
    const crownY = kind === "oak" ? base - hM * u * 0.62 : kind === "elm" ? base - hM * u * 0.62 : base - hM * u * 0.62;
    // Trunk(s)
    g.strokeStyle = rgb(bark);
    g.lineCap = "round";
    const trunks = kind === "crape" ? 3 : multiStem ? 2 : 1;
    for (let i = 0; i < trunks; i++) {
      const lean = (i - (trunks - 1) / 2) * 0.25 + (r() - 0.5) * 0.1;
      g.lineWidth = (multiStem ? 0.14 : kind === "oak" ? 0.45 : 0.35) * u + 1;
      g.beginPath();
      g.moveTo(cx + lean * 4, base);
      g.quadraticCurveTo(cx + lean * u * 1.2, base - hM * u * 0.3, cx + lean * u * 2.2, crownY + hM * u * 0.1);
      g.stroke();
      // limbs
      g.lineWidth *= 0.55;
      for (let k = 0; k < 3; k++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 1.8;
        g.beginPath();
        g.moveTo(cx + lean * u, base - hM * u * 0.32);
        g.lineTo(cx + lean * u + Math.cos(a) * spreadM * u * 0.32, base - hM * u * 0.32 + Math.sin(a) * hM * u * 0.3);
        g.stroke();
      }
    }
    // Shaded side of trunk
    g.strokeStyle = rgb(shade(bark, 0.6), 0.6);
    g.lineWidth = (kind === "oak" ? 0.18 : 0.12) * u;
    g.beginPath();
    g.moveTo(cx + 1.5, base);
    g.lineTo(cx + 1.5, base - hM * u * 0.25);
    g.stroke();
    // Canopy
    if (kind === "oak") {
      canopy(g, cx - spreadM * u * 0.18, crownY + 4, spreadM * u * 0.3, hM * u * 0.24, pal, seed + 1);
      canopy(g, cx + spreadM * u * 0.2, crownY + 6, spreadM * u * 0.28, hM * u * 0.22, pal, seed + 2);
      canopy(g, cx, crownY - hM * u * 0.06, spreadM * u * 0.36, hM * u * 0.3, pal, seed + 3);
    } else if (kind === "elm") {
      // Irregular, vase-shaped crown: offset lobes rather than one ball.
      canopy(g, cx - spreadM * u * 0.16, crownY + hM * u * 0.06, spreadM * u * 0.3, hM * u * 0.24, pal, seed + 4);
      canopy(g, cx + spreadM * u * 0.18, crownY + hM * u * 0.02, spreadM * u * 0.3, hM * u * 0.26, pal, seed + 5);
      canopy(g, cx, crownY - hM * u * 0.08, spreadM * u * 0.38, hM * u * 0.28, pal, seed + 1);
      canopy(g, cx + spreadM * u * 0.06, crownY - hM * u * 0.24, spreadM * u * 0.22, hM * u * 0.16, pal, seed + 2);
    } else if (kind === "redoak") {
      // Rounded-oval crown with a slightly pointed top and a few rust-coloured leaves.
      canopy(g, cx - spreadM * u * 0.12, crownY + hM * u * 0.05, spreadM * u * 0.34, hM * u * 0.26, pal, seed + 6);
      canopy(g, cx + spreadM * u * 0.14, crownY, spreadM * u * 0.32, hM * u * 0.27, pal, seed + 7);
      canopy(g, cx, crownY - hM * u * 0.16, spreadM * u * 0.26, hM * u * 0.2, pal, seed + 8);
      const rr = rng(seed + 11);
      for (let i = 0; i < 30; i++) {
        g.fillStyle = rgb(haze(hex(rr() < 0.5 ? "#a8582f" : "#c27a3a"), hazeAmt), 0.7);
        g.beginPath();
        g.arc(cx + (rr() - 0.5) * spreadM * u * 0.7, crownY + (rr() - 0.6) * hM * u * 0.4, 0.08 * u, 0, Math.PI * 2);
        g.fill();
      }
    } else if (kind === "yaupon") {
      canopy(g, cx, crownY + hM * u * 0.06, spreadM * u * 0.48, hM * u * 0.36, pal, seed + 1, 1.3);
      const rr = rng(seed + 12);
      for (let i = 0; i < 26; i++) {
        g.fillStyle = rgb(haze(hex("#c23a2e"), hazeAmt));
        g.beginPath();
        g.arc(cx + (rr() - 0.5) * spreadM * u * 0.8, crownY + (rr() - 0.4) * hM * u * 0.5, 0.05 * u, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      canopy(g, cx, crownY, spreadM * u * 0.46, hM * u * 0.3, pal, seed + 1, 1.1);
      const blossom = kind === "redbud" ? [hex("#b8458f"), hex("#e49ac8")] : [hex("#d9728f"), hex("#f4b8c8")];
      // Blossom clusters
      const rr = rng(seed + 9);
      for (let i = 0; i < 90; i++) {
        const a = rr() * Math.PI * 2;
        const d = Math.sqrt(rr());
        const x = cx + Math.cos(a) * spreadM * u * 0.42 * d;
        const y = crownY + Math.sin(a) * hM * u * 0.26 * d - 2;
        g.fillStyle = rgb(haze(mix(blossom[0], blossom[1], rr()), hazeAmt), 0.9);
        g.beginPath();
        g.arc(x, y, (0.06 + rr() * 0.07) * u, 0, Math.PI * 2);
        g.fill();
      }
    }
  }, [w / 2, h - 2]);
}

/** Ground shadow of a tree canopy (falls up-right, away from the south-west sun). */
export function paintTreeShadow(spreadUnits: number, scale: number, dappled = false): Painted {
  const w = spreadUnits * 1.3;
  const h = spreadUnits * LOT_DEPTH_K * 1.1 + 10;
  return paint(w, h, scale, (g) => {
    softShadow(g, w / 2, h / 2, w / 2.1, h / 2.1, dappled ? 0.58 : 0.32);
    if (dappled) {
      // Sun flecks through the canopy.
      const r = rng(77);
      g.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 26; i++) {
        const x = w * (0.15 + r() * 0.7);
        const y = h * (0.2 + r() * 0.6);
        const gr = g.createRadialGradient(x, y, 0, x, y, 6 + r() * 8);
        gr.addColorStop(0, "rgba(0,0,0,0.7)");
        gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr;
        g.fillRect(x - 16, y - 16, 32, 32);
      }
      g.globalCompositeOperation = "source-over";
    }
  }, [w * 0.34, h * 0.72]);
}

export function paintShrub(seed: number, p: number, scale: number, flowers = false): Painted {
  const u = unitsPerMetreAt(p);
  const w = 2.4 * u + 6;
  const h = 1.3 * u + 4;
  return paint(w, h, scale, (g) => {
    softShadow(g, w / 2 + 3, h - 3, w * 0.45, 4, 0.3);
    canopy(g, w / 2, h * 0.58, w * 0.44, h * 0.42, GREENS.elm, seed, 0.8);
    if (flowers) {
      const r = rng(seed + 3);
      for (let i = 0; i < 16; i++) {
        g.fillStyle = ["#f2c14e", "#e86f5b", "#f5f0e6"][i % 3];
        g.beginPath();
        g.arc(w * 0.15 + r() * w * 0.7, h * 0.25 + r() * h * 0.5, 1.2 + r(), 0, Math.PI * 2);
        g.fill();
      }
    }
  }, [w / 2, h - 2]);
}

export function paintGrassTuft(seed: number, scale: number, tall = 1): Painted {
  const w = 34;
  const h = 26 * tall;
  return paint(w, h, scale, (g) => {
    const r = rng(seed);
    for (let i = 0; i < 18; i++) {
      const x = 4 + r() * (w - 8);
      const hh = h * (0.45 + r() * 0.55);
      g.strokeStyle = rgb(mix(hex("#4f7a3a"), hex("#b5c46a"), r()));
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(x, h);
      g.quadraticCurveTo(x + (r() - 0.5) * 6, h - hh * 0.6, x + (r() - 0.5) * 10, h - hh);
      g.stroke();
    }
  }, [w / 2, h]);
}

/** Seamless strip of distant trees for the treesFar layer. */
export function paintTreeStrip(seed: number, width: number, p: number, scale: number, hazeAmt: number): Painted {
  const u = unitsPerMetreAt(p);
  const h = 14 * u;
  return paint(width, h, scale, (g) => {
    const r = rng(seed);
    const pal = hazePalette(GREENS.oak, hazeAmt);
    g.fillStyle = rgb(pal.dark);
    g.fillRect(0, h - 3 * u, width, 3 * u);
    for (let x = -40; x < width + 40; x += 30 + r() * 50) {
      const hh = (6 + r() * 6) * u;
      const ww = (5 + r() * 6) * u;
      canopy(g, x, h - hh * 0.55, ww * 0.6, hh * 0.5, pal, seed * 31 + Math.floor(x), 0.5);
    }
  }, [0, h]);
}

// ---------- ground surfaces (seamless tiles, world units) ----------

export const ASPHALT = hex("#5e6066");

export function paintAsphalt(scale: number, size = 512): Painted {
  return paint(size, size, scale, (g) => {
    g.fillStyle = rgb(ASPHALT);
    g.fillRect(0, 0, size, size);
    const r = rng(4);
    // Large soft tonal variation (seamless by drawing wrapped copies)
    for (let i = 0; i < 14; i++) {
      const x = r() * size;
      const y = r() * size;
      const rad = 40 + r() * 90;
      const light = r() < 0.5;
      for (const ox of [-size, 0, size])
        for (const oy of [-size, 0, size]) {
          const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
          gr.addColorStop(0, light ? "rgba(140,140,146,0.12)" : "rgba(40,42,50,0.12)");
          gr.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = gr;
          g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
        }
    }
    // Aggregate speckle
    speckle(g, 0, 0, size, size, size * size * 0.06, ["rgba(30,30,36,0.35)", "rgba(150,150,156,0.35)", "rgba(110,104,96,0.3)", "rgba(190,186,178,0.22)"], 5, [0.5, 1.3]);
    // A few hairline cracks
    g.strokeStyle = "rgba(30,30,36,0.35)";
    g.lineWidth = 0.7;
    for (let i = 0; i < 4; i++) {
      let x = r() * size;
      let y = r() * size;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 8; k++) {
        x += (r() - 0.3) * 18;
        y += (r() - 0.5) * 8;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }, [0, 0]);
}

export function paintConcrete(scale: number, w = 256, h = 64, seed = 8): Painted {
  return paint(w, h, scale, (g) => {
    g.fillStyle = vgrad(g, 0, h, [
      [0, "#d9d3c6"],
      [1, "#c8c1b2"],
    ]);
    g.fillRect(0, 0, w, h);
    speckle(g, 0, 0, w, h, w * h * 0.05, ["rgba(120,110,95,0.18)", "rgba(255,255,250,0.25)"], seed, [0.5, 1.2]);
    // expansion joints every 64 units
    g.strokeStyle = "rgba(110,100,88,0.45)";
    g.lineWidth = 0.8;
    for (let x = 0; x <= w; x += 64) {
      g.beginPath();
      g.moveTo(x + 0.4, 0);
      g.lineTo(x + 0.4, h);
      g.stroke();
    }
  }, [0, 0]);
}

export function paintGrass(scale: number, w = 256, h = 128, seed = 12): Painted {
  return paint(w, h, scale, (g) => {
    g.fillStyle = vgrad(g, 0, h, [
      [0, "#7d9a4c"],
      [1, "#5f803c"],
    ]);
    g.fillRect(0, 0, w, h);
    const r = rng(seed);
    for (let i = 0; i < w * h * 0.06; i++) {
      const x = r() * w;
      const y = r() * h;
      g.strokeStyle = rgb(mix(hex("#4c6f33"), hex("#b9c777"), r()), 0.7);
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 2, y - 2 - r() * 3);
      g.stroke();
    }
  }, [0, 0]);
}

// ---------- lot furniture ----------

/** One painted stall divider: a slightly worn white stripe of stall depth. */
export function paintStallLine(depthUnits: number, scale: number): Painted {
  const w = 5;
  return paint(w, depthUnits, scale, (g) => {
    g.fillStyle = "rgba(240,238,228,0.92)";
    g.fillRect(1, 0, 3, depthUnits);
    speckle(g, 1, 0, 3, depthUnits, depthUnits * 1.2, ["rgba(94,96,102,0.55)"], 13, [0.4, 1]);
  }, [w / 2, 0]);
}

export function paintWheelStop(scale: number): Painted {
  const w = 1.9 * U;
  const h = 10;
  return paint(w + 4, h + 4, scale, (g) => {
    softShadow(g, w / 2 + 4, h, w / 2, 3, 0.3);
    g.fillStyle = "#cfc9bc";
    g.beginPath();
    g.roundRect(0, 2, w, h - 4, 3);
    g.fill();
    g.fillStyle = "#b3ac9e";
    g.fillRect(0, h - 4, w, 2);
    g.fillStyle = "#e9c04a";
    g.fillRect(w * 0.15, 3, w * 0.12, 3);
    g.fillRect(w * 0.73, 3, w * 0.12, 3);
  }, [w / 2, h - 2]);
}

/** Painted direction arrow on the aisle, foreshortened by the lot projection. */
export function paintArrow(scale: number): Painted {
  const w = 120;
  const h = 34;
  return paint(w, h, scale, (g) => {
    g.fillStyle = "rgba(240,238,228,0.85)";
    poly(g, [[0, 12], [78, 12], [78, 2], [118, 17], [78, 32], [78, 22], [0, 22]]);
    g.fill();
    speckle(g, 0, 0, w, h, 200, ["rgba(94,96,102,0.6)"], 3, [0.5, 1.4]);
  }, [w / 2, h / 2]);
}

export function paintLamp(scale: number): Painted {
  const hM = 9;
  const hh = hM * U * 0.94;
  const w = 60;
  return paint(w, hh + 10, scale, (g) => {
    const base = hh + 8;
    const x = w / 2;
    g.fillStyle = "#8c949c";
    g.fillRect(x - 6, base - 12, 12, 12); // concrete base
    g.fillStyle = vgrad(g, 0, base, [
      [0, "#6f7880"],
      [1, "#4d555d"],
    ]);
    g.fillRect(x - 2.5, 8, 5, base - 18);
    g.fillStyle = "#9aa3ab";
    g.fillRect(x - 2.5, 8, 1.5, base - 18);
    // Arm and LED head
    g.fillStyle = "#5b636b";
    g.fillRect(x, 8, 20, 3);
    g.beginPath();
    g.roundRect(x + 12, 6, 22, 6, 2);
    g.fill();
    g.fillStyle = "#f4f1e3";
    g.fillRect(x + 14, 11, 18, 1.5);
    // Banner bracket (blank, no institutional marks)
    g.fillStyle = "#2f5f93";
    g.fillRect(x + 3, 40, 12, 34);
    g.fillStyle = "#e57b35";
    g.fillRect(x + 3, 70, 12, 4);
  }, [w / 2, hh + 8]);
}

/** Ground stencil painted inside a stall (seen at the lot's shallow viewing angle). */
export function paintStallStencil(kind: "ev" | "compact", scale: number): Painted {
  const w = 80;
  const h = 30;
  return paint(w, h, scale, (g) => {
    if (kind === "ev") {
      g.fillStyle = "rgba(64,150,96,0.55)";
      g.fillRect(6, 2, w - 12, h - 4);
      g.fillStyle = "rgba(246,246,238,0.9)";
      g.beginPath();
      g.moveTo(w / 2 + 4, 5);
      g.lineTo(w / 2 - 8, h / 2 + 1);
      g.lineTo(w / 2, h / 2 + 1);
      g.lineTo(w / 2 - 4, h - 5);
      g.lineTo(w / 2 + 8, h / 2 - 2);
      g.lineTo(w / 2, h / 2 - 2);
      g.closePath();
      g.fill();
    } else {
      g.fillStyle = "rgba(246,246,238,0.78)";
      g.font = "800 13px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.save();
      g.scale(1, 0.75);
      g.fillText("COMPACT", w / 2, (h / 2) / 0.75);
      g.restore();
    }
  }, [w / 2, h / 2]);
}

/** Pedestal EV charger on the back kerb. */
export function paintCharger(scale: number): Painted {
  const w = 24;
  const h = 1.5 * U * 0.94;
  return paint(w, h + 6, scale, (g) => {
    softShadow(g, w / 2 + 6, h + 2, 14, 3, 0.3);
    g.fillStyle = vgrad(g, 0, h, [[0, "#e8ece9"], [1, "#b8c0bc"]]);
    g.beginPath();
    g.roundRect(5, 4, w - 10, h - 2, 3);
    g.fill();
    g.fillStyle = "#2e8a5a";
    g.fillRect(5, 8, w - 10, 6);
    g.fillStyle = "#1d2a30";
    g.fillRect(8, 18, w - 16, 9);
    g.fillStyle = "#7fe3a0";
    g.fillRect(10, 20, 3, 2);
    g.strokeStyle = "#2b2f33";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(w - 6, 30);
    g.quadraticCurveTo(w + 2, 40, w - 4, h - 6);
    g.stroke();
  }, [w / 2, h + 2]);
}

export function paintSign(kind: "lot49" | "student" | "p" | "ev" | "shade", scale: number): Painted {
  if (kind === "lot49") {
    // Low monument sign: limestone base, blue panel, own lettering.
    const w = 190;
    const h = 92;
    return paint(w, h, scale, (g) => {
      softShadow(g, w / 2 + 10, h - 4, w * 0.5, 6, 0.3);
      g.fillStyle = "#d8ccb0";
      g.beginPath();
      g.roundRect(6, 24, w - 12, h - 28, 4);
      g.fill();
      g.fillStyle = "#b9ad93";
      g.fillRect(6, h - 14, w - 12, 10);
      g.fillStyle = "#24497a";
      g.beginPath();
      g.roundRect(18, 32, w - 36, 40, 4);
      g.fill();
      g.fillStyle = "#f4efe3";
      g.font = "800 26px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("LOT 49", w / 2, 53);
      g.fillStyle = "#e57b35";
      g.fillRect(18, 74, w - 36, 3);
    }, [w / 2, h - 4]);
  }
  if (kind === "ev" || kind === "shade") {
    const w = 60;
    const hh = 2.6 * U * 0.94;
    return paint(w, hh, scale, (g) => {
      g.fillStyle = "#7d858d";
      g.fillRect(w / 2 - 1.5, 20, 3, hh - 20);
      g.fillStyle = "#f4f1e8";
      g.beginPath();
      g.roundRect(2, 0, w - 4, 34, 2);
      g.fill();
      g.fillStyle = kind === "ev" ? "#2e8a5a" : "#2f6b3a";
      g.fillRect(2, 0, w - 4, 11);
      g.fillStyle = "#fff";
      g.font = "700 7px system-ui, sans-serif";
      g.textAlign = "center";
      g.fillText(kind === "ev" ? "EV ONLY" : "SHADED", w / 2, 8);
      g.fillStyle = "#2b2f38";
      g.font = "700 8px system-ui, sans-serif";
      g.fillText(kind === "ev" ? "CHARGING" : "FRONT ROW", w / 2, 21);
      g.fillText(kind === "ev" ? "WHILE PARKED" : "PARKING", w / 2, 30);
    }, [w / 2, hh]);
  }
  const w = kind === "p" ? 34 : 52;
  const hh = 2.6 * U * 0.94;
  return paint(w, hh, scale, (g) => {
    g.fillStyle = "#7d858d";
    g.fillRect(w / 2 - 1.5, 20, 3, hh - 20);
    if (kind === "p") {
      g.fillStyle = "#2a5c97";
      g.beginPath();
      g.roundRect(2, 0, w - 4, w - 4, 3);
      g.fill();
      g.fillStyle = "#fff";
      g.font = "800 22px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("P", w / 2, (w - 4) / 2 + 1);
    } else {
      g.fillStyle = "#f4f1e8";
      g.beginPath();
      g.roundRect(2, 0, w - 4, 34, 2);
      g.fill();
      g.fillStyle = "#2a5c97";
      g.fillRect(2, 0, w - 4, 10);
      g.fillStyle = "#fff";
      g.font = "700 7px system-ui, sans-serif";
      g.textAlign = "center";
      g.fillText("STUDENT", w / 2, 8);
      g.fillStyle = "#2b2f38";
      g.font = "700 8px system-ui, sans-serif";
      g.fillText("PERMIT", w / 2, 21);
      g.fillText("PARKING", w / 2, 30);
    }
  }, [w / 2, hh]);
}

/** Landscaped island that replaces a stall: kerb, mulch, grass edge. */
export function paintIsland(widthUnits: number, depthUnits: number, scale: number): Painted {
  const w = widthUnits;
  const h = depthUnits + 10;
  return paint(w, h, scale, (g) => {
    // kerb face (south side visible)
    g.fillStyle = "#cdc6b6";
    g.beginPath();
    g.roundRect(0, 0, w, depthUnits, 10);
    g.fill();
    g.fillStyle = "#b0a898";
    g.fillRect(4, depthUnits - 2, w - 8, 8);
    g.fillStyle = "#6c4f3a"; // mulch
    g.beginPath();
    g.roundRect(5, 4, w - 10, depthUnits - 8, 8);
    g.fill();
    speckle(g, 5, 4, w - 10, depthUnits - 8, (w * depthUnits) / 6, ["rgba(140,100,70,0.5)", "rgba(60,40,28,0.5)"], 21, [0.8, 2]);
    g.fillStyle = "rgba(120,150,70,0.85)";
    g.beginPath();
    g.roundRect(8, depthUnits - 18, w - 16, 10, 5);
    g.fill();
    // Low groundcover, seasonal flowers and a few fallen leaves on the mulch.
    const r = rng(31);
    for (let i = 0; i < 26; i++) {
      const x = 10 + r() * (w - 20);
      const y = 8 + r() * (depthUnits - 22);
      g.fillStyle = rgb(mix(hex("#4a7a3a"), hex("#86ac55"), r()));
      g.beginPath();
      g.arc(x, y, 2.2 + r() * 2.4, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 34; i++) {
      const x = 10 + r() * (w - 20);
      const y = 6 + r() * (depthUnits - 16);
      g.fillStyle = ["#f2c230", "#e8743a", "#b8458f", "#f5f0e2", "#8a6fc8"][i % 5];
      g.beginPath();
      g.arc(x, y, 1.1 + r() * 0.8, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = ["#c99a3c", "#a8582f", "#b8a04a"][i % 3];
      g.save();
      g.translate(10 + r() * (w - 20), 8 + r() * (depthUnits - 18));
      g.rotate(r() * 3);
      g.beginPath();
      g.ellipse(0, 0, 2.6, 1.2, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }, [w / 2, 0]);
}

/** Retention pond with limestone-boulder banks; ripples and reflections are added at runtime. */
export function paintPond(w: number, h: number, scale: number): Painted {
  return paint(w, h, scale, (g) => {
    const r = rng(41);
    // Organic outline
    const outline: Array<[number, number]> = [];
    const n = 28;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const rx = w * 0.48 * (0.94 + r() * 0.06);
      const ry = h * 0.42 * (0.9 + r() * 0.1);
      outline.push([w / 2 + Math.cos(t) * rx, h / 2 + Math.sin(t) * ry]);
    }
    // Grass bank
    g.fillStyle = "#6f8f45";
    g.beginPath();
    outline.forEach(([x, y], i) => (i ? g.lineTo(x, y + 2) : g.moveTo(x, y + 2)));
    g.closePath();
    g.fill();
    // Water body
    g.save();
    g.beginPath();
    outline.forEach(([x, y], i) => {
      const ix = w / 2 + (x - w / 2) * 0.96;
      const iy = h / 2 + (y - h / 2) * 0.84;
      if (i) g.lineTo(ix, iy);
      else g.moveTo(ix, iy);
    });
    g.closePath();
    g.clip();
    g.fillStyle = vgrad(g, 0, h, [
      [0, "#4c7d86"],
      [0.5, "#5f97a0"],
      [1, "#86b6bb"],
    ]);
    g.fillRect(0, 0, w, h);
    // Sky glare toward the near edge
    g.fillStyle = vgrad(g, h * 0.5, h, [
      [0, "rgba(220,236,240,0)"],
      [1, "rgba(220,236,240,0.35)"],
    ]);
    g.fillRect(0, 0, w, h);
    g.restore();
    // Boulders along the banks
    for (let i = 0; i < 26; i++) {
      const [x, y] = outline[Math.floor(r() * n)];
      const s = 3 + r() * 5;
      g.fillStyle = rgb(mix(hex("#cbbd9f"), hex("#e3d7bd"), r()));
      g.beginPath();
      g.ellipse(x, y, s * 1.3, s * 0.8, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(80,70,60,0.25)";
      g.beginPath();
      g.ellipse(x + 1, y + s * 0.4, s * 1.2, s * 0.35, 0, 0, Math.PI * 2);
      g.fill();
    }
    // Reeds at the ends
    for (const side of [0.08, 0.92]) {
      for (let i = 0; i < 18; i++) {
        const x = w * side + (r() - 0.5) * 30;
        const y = h * 0.5 + (r() - 0.3) * h * 0.3;
        g.strokeStyle = rgb(mix(hex("#5b7d3c"), hex("#b9b86a"), r()));
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 4, y - 8 - r() * 8);
        g.stroke();
      }
    }
  }, [w / 2, h / 2]);
}

/** Small basking rock for turtles. */
export function paintRock(scale: number): Painted {
  return paint(30, 12, scale, (g) => {
    g.fillStyle = "#c2b597";
    g.beginPath();
    g.ellipse(15, 8, 13, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ddd2b8";
    g.beginPath();
    g.ellipse(13, 6.5, 9, 3, 0, 0, Math.PI * 2);
    g.fill();
  }, [15, 9]);
}

export type { Ctx };
