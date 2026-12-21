// Minimal dependency-free raster + PNG writer used to generate the Mavrillion art pack.
// Everything here is original code; no third-party images are read or embedded.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** Parse "#rrggbb" (optionally with alpha 0..255) into [r,g,b,a]. */
export function rgba(hex, a = 255) {
  if (Array.isArray(hex)) return hex;
  const h = hex.slice(1);
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, h.length === 8 ? parseInt(h.slice(6), 16) : a];
}

/** Deterministic PRNG (mulberry32) so every regeneration is byte-identical. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable per-pixel hash in [0,1) for texture noise. */
export function hash2(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bayer = (x, y) => BAYER4[(y & 3) * 4 + (x & 3)];

export class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Uint8ClampedArray(w * h * 4);
  }
  in(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  get(x, y) {
    if (!this.in(x, y)) return [0, 0, 0, 0];
    const i = (y * this.w + x) * 4;
    return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]];
  }
  alpha(x, y) {
    return this.in(x, y) ? this.d[(y * this.w + x) * 4 + 3] : 0;
  }
  px(x, y, c) {
    x |= 0;
    y |= 0;
    if (!this.in(x, y) || c == null) return this;
    const [r, g, b, a] = rgba(c);
    const i = (y * this.w + x) * 4;
    if (a === 255 || this.d[i + 3] === 0) {
      this.d.set([r, g, b, a], i);
    } else if (a > 0) {
      // Source-over blend (used only for translucent shadows/glass).
      const da = this.d[i + 3] / 255;
      const sa = a / 255;
      const oa = sa + da * (1 - sa);
      for (let k = 0; k < 3; k++)
        this.d[i + k] = ([r, g, b][k] * sa + this.d[i + k] * da * (1 - sa)) / oa;
      this.d[i + 3] = oa * 255;
    }
    return this;
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
    return this;
  }
  hline(x, y, w, c) {
    return this.rect(x, y, w, 1, c);
  }
  vline(x, y, h, c) {
    return this.rect(x, y, 1, h, c);
  }
  line(x0, y0, x1, y1, c) {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return this;
  }
  /** Fill an ellipse centred at (cx,cy). fn(x,y,nx,ny) may return a colour per pixel. */
  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) this.px(x, y, typeof c === "function" ? c(x, y, nx, ny) : c);
      }
    return this;
  }
  /** Scanline fill of a simple polygon given as [x0,y0,x1,y1,...]. */
  poly(pts, c) {
    const ys = pts.filter((_, i) => i % 2);
    const minY = Math.floor(Math.min(...ys)), maxY = Math.ceil(Math.max(...ys));
    for (let y = minY; y <= maxY; y++) {
      const sy = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i += 2) {
        const x0 = pts[i], y0 = pts[i + 1];
        const x1 = pts[(i + 2) % pts.length], y1 = pts[(i + 3) % pts.length];
        if ((y0 <= sy && y1 > sy) || (y1 <= sy && y0 > sy)) xs.push(x0 + ((sy - y0) / (y1 - y0)) * (x1 - x0));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.px(x, y, c);
    }
    return this;
  }
  /** Copy src onto this image (alpha aware). */
  blit(src, ox, oy, { flipX = false } = {}) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const c = src.get(flipX ? src.w - 1 - x : x, y);
        if (c[3]) this.px(ox + x, oy + y, c);
      }
    return this;
  }
  /** Replace every pixel whose colour equals `from` with `to`. */
  recolor(map) {
    const keys = new Map(Object.entries(map).map(([k, v]) => [rgba(k).slice(0, 3).join(), rgba(v)]));
    for (let i = 0; i < this.d.length; i += 4) {
      if (!this.d[i + 3]) continue;
      const t = keys.get(`${this.d[i]},${this.d[i + 1]},${this.d[i + 2]}`);
      if (t) this.d.set([t[0], t[1], t[2], this.d[i + 3]], i);
    }
    return this;
  }
  /** 1px outline on transparent pixels touching opaque ones (4-neighbour). */
  outline(c, { sides = "all" } = {}) {
    const marks = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.alpha(x, y) > 128) continue;
        const n = [
          sides !== "bottomRight" && this.alpha(x, y + 1) > 128,
          sides !== "bottomRight" && this.alpha(x + 1, y) > 128,
          this.alpha(x, y - 1) > 128,
          this.alpha(x - 1, y) > 128,
        ];
        if (n.some(Boolean)) marks.push([x, y]);
      }
    marks.forEach(([x, y]) => this.px(x, y, c));
    return this;
  }
  clone() {
    const o = new Img(this.w, this.h);
    o.d.set(this.d);
    return o;
  }
  crop(x, y, w, h) {
    const o = new Img(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const c = this.get(x + i, y + j);
      if (c[3]) o.px(i, j, c);
    }
    return o;
  }
  scale(n) {
    const o = new Img(this.w * n, this.h * n);
    for (let y = 0; y < o.h; y++)
      for (let x = 0; x < o.w; x++) {
        const si = (((y / n) | 0) * this.w + ((x / n) | 0)) * 4;
        o.d.set(this.d.subarray(si, si + 4), (y * o.w + x) * 4);
      }
    return o;
  }
  png() {
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h);
    for (let y = 0; y < this.h; y++) {
      raw[y * (this.w * 4 + 1)] = 0;
      Buffer.from(this.d.buffer, y * this.w * 4, this.w * 4).copy(raw, y * (this.w * 4 + 1) + 1);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr.set([8, 6, 0, 0, 0], 8);
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", ihdr),
      chunk("IDAT", deflateSync(raw, { level: 9 })),
      chunk("IEND", Buffer.alloc(0)),
    ]);
  }
  save(path) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, this.png());
    return this;
  }
}
