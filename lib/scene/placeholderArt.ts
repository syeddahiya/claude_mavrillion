import { Container, Graphics } from "pixi.js";

/** Virtual (pre-scale) scene height in "pixel-art pixels". */
export const VIRTUAL_H = 180;
export const HORIZON_Y = 100;
export const LANE_Y = 150;
export const STALL_Y = 112;

/** Width of every repeating parallax tile. */
export const TILE_W = 320;

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Original placeholder art: simple blocks only, no external assets. */
export function skyTile(): Graphics {
  const g = new Graphics();
  const bands = [0x6ec6ff, 0x7fd0ff, 0x93d9ff, 0xaee3ff, 0xc9eeff];
  const bh = HORIZON_Y / bands.length;
  bands.forEach((c, i) => g.rect(0, i * bh, TILE_W, bh + 1).fill(c));
  return g;
}

export function sun(): Graphics {
  return new Graphics().circle(0, 0, 14).fill(0xfff2a8).circle(0, 0, 10).fill(0xffe066);
}

export function cloudTile(): Graphics {
  const g = new Graphics();
  const r = rng(7);
  for (let i = 0; i < 4; i++) {
    const x = i * 80 + r() * 30;
    const y = 12 + r() * 40;
    g.rect(x, y, 30, 6).fill(0xffffff);
    g.rect(x + 6, y - 5, 18, 6).fill(0xffffff);
    g.rect(x + 3, y + 6, 24, 3).fill(0xe6f4ff);
  }
  return g;
}

/** Distant stylized campus skyline, including a glassy original "innovation" block. */
export function skylineTile(): Graphics {
  const g = new Graphics();
  const r = rng(21);
  const colors = [0x9fb8d6, 0x8da9cc, 0xa9c0da];
  let x = 0;
  while (x < TILE_W) {
    const w = 22 + Math.floor(r() * 26);
    const h = 18 + Math.floor(r() * 40);
    g.rect(x, HORIZON_Y - h, w, h).fill(colors[Math.floor(r() * colors.length)]);
    for (let wy = HORIZON_Y - h + 4; wy < HORIZON_Y - 4; wy += 7) {
      for (let wx = x + 3; wx < x + w - 4; wx += 6) g.rect(wx, wy, 3, 3).fill(0xdcecff);
    }
    x += w + 2;
  }
  // Glass tower with a slanted top
  g.rect(236, HORIZON_Y - 62, 34, 62).fill(0x5f8fb8);
  g.poly([236, HORIZON_Y - 62, 270, HORIZON_Y - 62, 270, HORIZON_Y - 72]).fill(0x4a7aa3);
  for (let wy = HORIZON_Y - 58; wy < HORIZON_Y - 4; wy += 6) g.rect(239, wy, 28, 2).fill(0xbfe2ff);
  return g;
}

export function treeTile(): Graphics {
  const g = new Graphics();
  const r = rng(99);
  for (let i = 0; i < 9; i++) {
    const x = i * 36 + r() * 14;
    g.rect(x + 7, HORIZON_Y - 8, 4, 10).fill(0x7a5230);
    g.rect(x, HORIZON_Y - 24, 18, 10).fill(0x3f9b4a);
    g.rect(x + 3, HORIZON_Y - 30, 12, 8).fill(0x52b85c);
  }
  return g;
}

/** Asphalt lot with painted stalls and a few parked placeholder cars. */
export function lotTile(): Graphics {
  const g = new Graphics();
  g.rect(0, HORIZON_Y, TILE_W, VIRTUAL_H - HORIZON_Y).fill(0x4b4f58);
  g.rect(0, HORIZON_Y, TILE_W, 3).fill(0x8a8f99); // curb
  const r = rng(5);
  const palette = [0xd84a4a, 0x4a7fd8, 0xe8c547, 0xf2f2f2, 0x6b4ad8];
  for (let x = 0; x <= TILE_W; x += 40) {
    g.rect(x, STALL_Y, 2, 28).fill(0xe9e9e9);
    if (x < TILE_W && r() > 0.35) {
      const c = palette[Math.floor(r() * palette.length)];
      g.rect(x + 7, STALL_Y + 8, 26, 12).fill(c);
      g.rect(x + 12, STALL_Y + 3, 16, 7).fill(c);
      g.rect(x + 14, STALL_Y + 5, 12, 4).fill(0xcfe9ff);
    }
  }
  // lane dashes
  for (let x = 0; x < TILE_W; x += 32) g.rect(x, LANE_Y + 10, 16, 2).fill(0xe8d34a);
  return g;
}

export interface CarSprite {
  container: Container;
  wheels: Graphics[];
}

export function makeCar(): CarSprite {
  const container = new Container();
  const body = new Graphics();
  body.rect(-18, -10, 36, 9).fill(0xd62f3a);
  body.rect(-10, -17, 20, 8).fill(0xd62f3a);
  body.rect(-8, -15, 7, 5).fill(0xcfe9ff);
  body.rect(1, -15, 7, 5).fill(0xcfe9ff);
  body.rect(15, -8, 3, 3).fill(0xfff2a8);
  body.rect(-18, -8, 2, 3).fill(0xff9a3c);
  const wheels = [-11, 9].map((x) => {
    const w = new Graphics().rect(0, 0, 7, 7).fill(0x20232a).rect(2, 2, 3, 3).fill(0xb8bcc6);
    w.position.set(x - 3, -4);
    return w;
  });
  container.addChild(body, ...wheels);
  return { container, wheels };
}
