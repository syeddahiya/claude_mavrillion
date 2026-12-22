/**
 * Small Canvas 2D toolkit for the illustrated art. Every asset is painted in
 * "world units" (see lib/scene/projection.ts) onto an offscreen canvas at a
 * bake scale (device pixels per world unit), then uploaded once as a texture.
 * Nothing here runs per frame.
 */
export type Ctx = CanvasRenderingContext2D;

export interface Painted {
  canvas: HTMLCanvasElement;
  /** Size in world units. */
  w: number;
  h: number;
  /** Anchor in world units from the top-left (usually the ground contact point). */
  ax: number;
  ay: number;
}

/** Create a canvas sized for `w`×`h` world units and pre-scale its context. */
export function paint(
  w: number,
  h: number,
  scale: number,
  draw: (g: Ctx) => void,
  anchor: [number, number] = [w / 2, h],
): Painted {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w * scale));
  canvas.height = Math.max(1, Math.ceil(h * scale));
  const g = canvas.getContext("2d")!;
  g.scale(scale, scale);
  g.lineJoin = "round";
  g.lineCap = "round";
  draw(g);
  return { canvas, w, h, ax: anchor[0], ay: anchor[1] };
}

/** Deterministic PRNG (mulberry32) so art is identical on every load. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type RGB = [number, number, number];

export function hex(c: string): RGB {
  const n = parseInt(c.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgb(c: RGB, a = 1): string {
  return a >= 1
    ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
    : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
}
export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
export function shade(c: RGB, k: number): RGB {
  return k >= 1 ? mix(c, [255, 250, 235], Math.min(1, k - 1)) : mix([18, 24, 48], c, Math.max(0, k));
}

/** Warm daylight atmosphere colour used for aerial perspective (distance haze). */
export const HAZE: RGB = [196, 214, 226];
/** Blend a colour toward the haze by `amount` (0 = near, 1 = lost in haze). */
export function haze(c: RGB, amount: number): RGB {
  return mix(c, HAZE, amount);
}

export function vgrad(g: Ctx, y0: number, y1: number, stops: Array<[number, string]>) {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  return gr;
}
export function hgrad(g: Ctx, x0: number, x1: number, stops: Array<[number, string]>) {
  const gr = g.createLinearGradient(x0, 0, x1, 0);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  return gr;
}

export function poly(g: Ctx, pts: Array<[number, number]>) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

export function rrect(g: Ctx, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** Soft elliptical contact shadow. */
export function softShadow(g: Ctx, cx: number, cy: number, rx: number, ry: number, alpha = 0.35) {
  g.save();
  g.translate(cx, cy);
  g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(30,32,52,${alpha})`);
  gr.addColorStop(0.6, `rgba(30,32,52,${alpha * 0.6})`);
  gr.addColorStop(1, "rgba(30,32,52,0)");
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, rx, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Fine speckle texture: many tiny translucent dots, clipped to the current path if `clip`. */
export function speckle(
  g: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  count: number,
  colors: string[],
  seed: number,
  size = [0.6, 1.6],
) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    const s = size[0] + r() * (size[1] - size[0]);
    g.fillRect(x + r() * w, y + r() * h, s, s * (0.6 + r() * 0.8));
  }
}

/**
 * A soft foliage canopy built from many overlapping lit/shaded leaf clusters.
 * Light comes from the upper left (the scene's sun), so clusters on the
 * upper-left are lighter and the lower-right falls into shade.
 */
export function canopy(
  g: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  palette: { dark: RGB; mid: RGB; light: RGB; glow: RGB },
  seed: number,
  density = 1,
) {
  const r = rng(seed);
  const n = Math.round(60 * density * Math.sqrt((rx * ry) / 2500));
  // Base mass in shadow tone so gaps never show sky through the middle.
  g.fillStyle = rgb(palette.dark);
  g.beginPath();
  g.ellipse(cx, cy + ry * 0.05, rx * 0.92, ry * 0.88, 0, 0, Math.PI * 2);
  g.fill();
  const clusters: Array<[number, number, number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    const x = cx + Math.cos(a) * rx * d * 0.95;
    const y = cy + Math.sin(a) * ry * d * 0.9;
    const s = (0.16 + r() * 0.2) * Math.min(rx, ry) * (1.15 - d * 0.35);
    // light factor: upper-left lit
    const lit = Math.max(0, Math.min(1, 0.55 - ((x - cx) / rx) * 0.28 - ((y - cy) / ry) * 0.5 + (r() - 0.5) * 0.25));
    clusters.push([x, y, s, lit]);
  }
  clusters.sort((a, b) => a[3] - b[3]);
  for (const [x, y, s, lit] of clusters) {
    const c = lit < 0.5 ? mix(palette.dark, palette.mid, lit * 2) : mix(palette.mid, palette.light, (lit - 0.5) * 2);
    g.fillStyle = rgb(c);
    g.beginPath();
    // Leaf clusters are slightly flattened, lumpy blobs.
    const k = 5 + Math.floor(r() * 3);
    for (let j = 0; j <= k; j++) {
      const t = (j / k) * Math.PI * 2;
      const rr = s * (0.82 + r() * 0.3);
      const px = x + Math.cos(t) * rr;
      const py = y + Math.sin(t) * rr * 0.82;
      if (j === 0) g.moveTo(px, py);
      else g.quadraticCurveTo(x + Math.cos(t - Math.PI / k) * rr * 1.2, y + Math.sin(t - Math.PI / k) * rr * 0.98, px, py);
    }
    g.fill();
    if (lit > 0.72) {
      g.fillStyle = rgb(palette.glow, 0.55);
      g.beginPath();
      g.ellipse(x - s * 0.25, y - s * 0.3, s * 0.42, s * 0.28, -0.4, 0, Math.PI * 2);
      g.fill();
    }
    // Self-shadow under each cluster so the crown reads as layered volume.
    if (lit < 0.6) {
      g.fillStyle = rgb(palette.dark, 0.22);
      g.beginPath();
      g.ellipse(x + s * 0.1, y + s * 0.55, s * 0.7, s * 0.22, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Leafy, broken silhouette: small tufts along the outline instead of a clean ellipse.
  const tufts = Math.round((Math.PI * (rx + ry)) / 9);
  for (let i = 0; i < tufts; i++) {
    const a = (i / tufts) * Math.PI * 2 + r() * 0.2;
    const x = cx + Math.cos(a) * rx * (0.9 + r() * 0.12);
    const y = cy + Math.sin(a) * ry * (0.86 + r() * 0.1);
    const lit = Math.max(0, Math.min(1, 0.55 - Math.cos(a) * 0.3 - Math.sin(a) * 0.5));
    g.fillStyle = rgb(lit < 0.5 ? mix(palette.dark, palette.mid, lit * 2) : mix(palette.mid, palette.light, (lit - 0.5) * 2));
    g.beginPath();
    g.arc(x, y, Math.min(rx, ry) * (0.04 + r() * 0.05), 0, Math.PI * 2);
    g.fill();
  }
  // Leaf texture: fine speckles, lighter on the sunlit upper left.
  const dots = Math.round(n * 5);
  for (let i = 0; i < dots; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    const x = cx + Math.cos(a) * rx * d * 0.92;
    const y = cy + Math.sin(a) * ry * d * 0.88;
    const lit = 0.55 - ((x - cx) / rx) * 0.3 - ((y - cy) / ry) * 0.5;
    g.fillStyle = lit > 0.55 ? rgb(palette.glow, 0.45) : rgb(palette.dark, 0.4);
    g.fillRect(x, y, 1.2, 1);
  }
}
