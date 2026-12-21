import { Application, Container, Graphics, Sprite, TilingSprite, type Texture } from "pixi.js";
import { loadLot49Assets, type Lot49Assets } from "./assets";
import {
  CAMERA_LEAD,
  LAYERS,
  LOT_END,
  SCENERY,
  SLOT_COUNT,
  SLOT_WIDTH,
  SPAWN_X,
  STALL_FIRST_X,
  VIRTUAL_H,
  WORLD_W,
  Y,
  buildSlots,
  chooseParkingSlot,
  scoreToWorldX,
  type ParkingSlot,
} from "./world";

export interface SceneController {
  /** Drive the car to the world position for a cumulative score. Resolves when it stops. */
  driveToScore(score: number): Promise<void>;
  /** Drive to and park in the best free stall for the score. Resolves with the stall index. */
  parkForScore(score: number): Promise<number>;
  /** Return the car to the entrance and clear the parked state. */
  reset(): void;
  destroy(): void;
}

/** Longest frame step we simulate, so a resumed background tab cannot teleport the car. */
const MAX_DT = 0.1;
/** Smallest visible width (virtual px) the integer scale may squeeze the view to. */
const MIN_VIEW_W = 240;
const SKY0 = 0x2f7fd6; // palette sky0: shows above the sky tile on tall screens

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Deterministic per-tile hash for asphalt wear variants (same lot for everyone). */
function tileNoise(x: number, y: number, seed: number) {
  const h = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
  return h - Math.floor(h);
}

interface Step {
  kind: "drive" | "move" | "hold";
  to: { x?: number; y?: number };
  dur: number;
  sprite?: string;
  done: () => void;
}

interface ActiveStep extends Step {
  t: number;
  from: { x: number; y: number };
}

/**
 * Mount the persistent scene exactly once into `host`. If `signal` aborts while
 * the async init is still running (React Strict Mode, fast unmount), the
 * Application is destroyed and null is returned, so no canvas or ticker leaks.
 */
export async function createScene(
  host: HTMLElement,
  signal?: AbortSignal,
): Promise<SceneController | null> {
  const app = new Application();
  await app.init({
    resizeTo: host,
    background: SKY0,
    antialias: false,
    roundPixels: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  let art: Lot49Assets;
  try {
    art = await loadLot49Assets();
  } catch (err) {
    app.destroy(true, { children: true });
    throw err;
  }
  if (signal?.aborted) {
    app.destroy(true, { children: true });
    return null;
  }
  host.appendChild(app.canvas);

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const F = art.frames;
  const px = (id: string) => LAYERS.find((l) => l.id === id)?.parallax ?? 1;
  /** Sprite with its top-left at (x, y); keeps the atlas anchor for later bottom-anchored use. */
  const placed = (name: string, x: number, y: number) => {
    const s = new Sprite(F[name]);
    s.position.set(x + s.anchor.x * s.width, y + s.anchor.y * s.height);
    return s;
  };
  /** Sprite using its atlas anchor at (x, y). */
  const anchored = (name: string, x: number, y: number) => {
    const s = new Sprite(F[name]);
    s.position.set(x, y);
    return s;
  };
  const layerSprites = (id: string) => {
    const c = new Container();
    for (const it of SCENERY.filter((q) => q.layer === id)) c.addChild(placed(it.sprite, it.x, it.y));
    return c;
  };

  // ---- containers, back to front. `world` is scaled by an integer so pixels stay square.
  const world = new Container();
  app.stage.addChild(world);

  const sky = new TilingSprite({ texture: art.tiles.sky_gradient, width: 320, height: Y.skyBottom });
  const sun = SCENERY.find((s) => s.sprite === "sun");
  const sunSprite = sun ? placed("sun", sun.x, sun.y) : null;
  const cloudLayer = new Container();
  const clouds = SCENERY.filter((s) => s.layer === "clouds").map((c) => ({
    sprite: placed(c.sprite, 0, c.y),
    x: c.x,
  }));
  clouds.forEach((c) => cloudLayer.addChild(c.sprite));
  const farLayer = new Container();
  const farTex = F.far_campus;
  const farSprites: Sprite[] = [];
  const midLayer = layerSprites("mid");
  const treeLayer = layerSprites("treeline");

  // lot layer (world coordinates; same coordinate space as the player)
  const lot = new Container();
  const ground = new Container();
  const addTiling = (tex: Texture, x: number, y: number, w: number, h: number) => {
    const t = new TilingSprite({ texture: tex, width: w, height: h });
    t.position.set(x, y);
    ground.addChild(t);
    return t;
  };
  addTiling(art.tiles.sidewalk, 0, Y.sidewalkTop, WORLD_W, 8);
  addTiling(art.tiles.curb_back, 0, Y.curbBackTop, WORLD_W, 4);
  // Asphalt, stall lines and the landscaped island at the end of the lot (the world ends).
  const islandX = LOT_END + 32;
  for (let wx = 0; wx < islandX; wx += 16) {
    const rows: Array<[number, boolean]> = [
      [Y.stallTop, true],
      [Y.stallTop + 16, true],
      [Y.aisleTop, false],
      [Y.aisleTop + 16, false],
    ];
    for (const [ty, stallRow] of rows) {
      const inStalls = wx >= STALL_FIRST_X && wx <= LOT_END;
      const line = stallRow && inStalls && (wx - STALL_FIRST_X) % SLOT_WIDTH === 0;
      const variant = tileNoise(wx, ty, 1) > 0.85 ? 1 : tileNoise(wx, ty, 2) > 0.9 ? 2 : 0;
      ground.addChild(placed(line ? "stall_line" : `asphalt_${variant}`, wx, ty));
    }
  }
  addTiling(art.tiles.grass, islandX, Y.stallTop, WORLD_W - islandX, Y.aisleBottom - Y.stallTop);
  addTiling(art.tiles.curb_front, 0, Y.curbFrontTop, WORLD_W, 4);
  const frontGrass = addTiling(art.tiles.grass, 0, Y.grassTop, WORLD_W, VIRTUAL_H - Y.grassTop);
  for (let wx = 64; wx < LOT_END - 32; wx += 320) ground.addChild(placed("aisle_arrow", wx, Y.aisleTop + 10));
  lot.addChild(ground);

  const slots: ParkingSlot[] = buildSlots();
  if (slots.length !== SLOT_COUNT) throw new Error("lot49 layout: stall count mismatch");
  for (const s of slots) {
    if (s.kind === "accessible") lot.addChild(placed("access_hatch", s.left + 8, s.y + 14));
    lot.addChild(anchored("wheel_stop", s.x, s.y + 6));
    if (s.car) {
      lot.addChild(anchored("car_shadow_rear", s.x + 1, Y.parkedCarBottom));
      lot.addChild(anchored(`car_rear_${s.car.model}_${s.car.paint}`, s.x, Y.parkedCarBottom));
    }
  }
  // closing curb at the end of the lot
  lot.addChild(new Graphics().rect(islandX, Y.stallTop, 2, Y.aisleBottom - Y.stallTop).fill(0xe2ddd2)
    .rect(islandX + 2, Y.stallTop, 1, Y.aisleBottom - Y.stallTop).fill(0x726e67));
  const bottomOf = (it: { sprite: string; y: number }) => it.y + F[it.sprite].height;
  for (const it of SCENERY.filter((q) => q.layer === "lot").sort((a, b) => bottomOf(a) - bottomOf(b)))
    lot.addChild(placed(it.sprite, it.x, it.y));

  // ambient pedestrians on the back sidewalk (hidden under reduced motion)
  const walkers = [0, 1, 2, 3].map((i) => {
    const s = anchored(`student_${i}_0`, 0, Y.curbBackTop - 1);
    s.visible = !reduceMotion;
    lot.addChild(s);
    return { sprite: s, i, speed: 12 + i * 3, base: 300 + i * 900 };
  });

  // player: shadow + car, same world coordinates as the lot
  const playerLayer = new Container();
  const shadow = anchored("car_shadow_side", 0, 0);
  const playerSprite = anchored("player_side_0", 0, 0);
  playerLayer.addChild(shadow, playerSprite);
  const foreLayer = layerSprites("fore");

  world.addChild(sky);
  if (sunSprite) world.addChild(sunSprite);
  world.addChild(cloudLayer, farLayer, midLayer, treeLayer, lot, playerLayer, foreLayer);

  // ---- viewport: integer scale in device pixels, 180 virtual px tall band
  let viewW = 320;
  let viewH = VIRTUAL_H;
  const clampCam = (c: number) => Math.max(0, Math.min(WORLD_W - viewW, c));
  let cam = 0;

  function layout() {
    const res = app.renderer.resolution;
    const k = Math.max(
      1,
      Math.floor(Math.min((app.screen.height * res) / VIRTUAL_H, (app.screen.width * res) / MIN_VIEW_W)),
    );
    const s = k / res;
    viewW = Math.ceil(app.screen.width / s);
    viewH = Math.ceil(app.screen.height / s);
    // Tall screens: keep the lot band about 30% down the extra space, sky above, grass below.
    const offY = Math.max(0, Math.round((viewH - VIRTUAL_H) * 0.3));
    world.scale.set(s);
    world.position.set(0, offY * s);
    sky.width = viewW;
    frontGrass.height = Math.max(8, viewH - offY - Y.grassTop);
    // far haze strip repeats; enough copies to cover any width
    const need = Math.ceil(viewW / farTex.width) + 2;
    while (farSprites.length < need) {
      const f = new Sprite(farTex);
      f.y = Y.farBase - farTex.height;
      farSprites.push(f);
      farLayer.addChild(f);
    }
    cam = clampCam(cam);
  }
  layout();
  app.renderer.on("resize", layout);

  // ---- simulation state
  const car = { x: SPAWN_X, y: Y.laneWheelY, sprite: "player_side_0", dist: 0, bump: 0 };
  let queue: Step[] = [];
  let active: ActiveStep | null = null;
  let ambient = 0;
  let epoch = 0; // bumped by reset() so an in-flight park cannot touch the fresh state
  cam = clampCam(car.x - viewW * CAMERA_LEAD);

  function enqueue(kind: Step["kind"], to: Step["to"], dur: number, sprite?: string): Promise<void> {
    return new Promise((done) => queue.push({ kind, to, dur, sprite, done }));
  }
  function driveTo(x: number): Promise<void> {
    const dist = Math.abs(x - car.x);
    if (dist < 0.5 && queue.length === 0 && !active) return Promise.resolve();
    const dur = reduceMotion ? 0.25 : Math.min(2.8, 0.55 + dist / 230); // rarer answers go farther and faster
    return enqueue("drive", { x }, dur);
  }

  function update(dt: number) {
    ambient += dt;
    if (!active && queue.length) {
      const q = queue.shift()!;
      active = { ...q, t: 0, from: { x: car.x, y: car.y } };
      if (q.kind === "drive") car.bump = 0.08;
    }
    const a = active;
    if (a) {
      a.t = Math.min(1, a.t + dt / Math.max(0.001, a.dur));
      const e = a.kind === "drive" ? easeInOut(a.t) : easeOut(a.t);
      const prevX = car.x;
      if (a.to.x !== undefined) car.x = a.from.x + (a.to.x - a.from.x) * e;
      if (a.to.y !== undefined) car.y = a.from.y + (a.to.y - a.from.y) * e;
      if (a.kind === "drive") {
        car.dist += Math.abs(car.x - prevX);
        car.sprite = a.t > 0.8 ? "player_side_brake" : `player_side_${Math.floor(car.dist / 3.5) % 4}`;
      } else if (a.sprite) car.sprite = a.sprite;
      if (a.t >= 1) {
        active = null;
        if (a.kind === "drive") {
          car.sprite = "player_side_0";
          car.bump = 0.08;
        }
        a.done();
      }
    }
    car.bump = Math.max(0, car.bump - dt);

    // camera: smooth follow, clamped to the finite world
    const target = clampCam(car.x - viewW * CAMERA_LEAD);
    cam += (target - cam) * (1 - Math.exp(-dt * (reduceMotion ? 30 : 5)));
  }

  function draw() {
    const c = Math.round(cam);
    const at = (id: string) => -Math.round(c * px(id));
    midLayer.x = at("mid");
    treeLayer.x = at("treeline");
    foreLayer.x = at("fore");
    lot.x = -c;
    playerLayer.x = -c;

    // clouds drift and wrap inside a band wider than the view
    const span = Math.max(720, viewW + 160);
    const cloudP = px("clouds");
    const drift = reduceMotion ? 0 : ambient * (LAYERS.find((l) => l.id === "clouds")?.driftPxPerSec ?? 3);
    for (const cl of clouds) {
      cl.sprite.x = Math.round((((cl.x - c * cloudP + drift) % span) + span) % span) - 80 + cl.sprite.anchor.x * cl.sprite.width;
    }
    const fw = farTex.width;
    const fx = -((((c * px("far")) % fw) + fw) % fw);
    farSprites.forEach((f, i) => (f.x = Math.round(fx + i * fw)));

    for (const w of walkers) {
      const wx = (w.base + (reduceMotion ? 0 : ambient * w.speed)) % WORLD_W;
      w.sprite.x = Math.round(wx);
      w.sprite.texture = F[`student_${w.i}_${Math.floor(ambient * 4 + w.i) % 2}`];
    }

    const side = car.sprite.startsWith("player_side");
    const lift = car.bump > 0 && !reduceMotion ? 1 : 0;
    playerSprite.texture = F[car.sprite];
    playerSprite.position.set(Math.round(car.x), Math.round(car.y - lift));
    shadow.texture = F[side ? "car_shadow_side" : "car_shadow_rear"];
    shadow.position.set(Math.round(car.x + 2), Math.round(car.y));
    host.dataset.carX = car.x.toFixed(1);
  }

  const tick = (ticker: { deltaMS: number }) => {
    update(Math.min(MAX_DT, ticker.deltaMS / 1000));
    draw();
  };
  app.ticker.add(tick);
  draw();

  function flush() {
    const pending = [...queue, ...(active ? [active] : [])];
    queue = [];
    active = null;
    pending.forEach((p) => p.done());
  }

  return {
    driveToScore: (score) => driveTo(scoreToWorldX(score)),
    async parkForScore(score) {
      const slot = chooseParkingSlot(slots, scoreToWorldX(score));
      const mine = epoch;
      const k = reduceMotion ? 0.35 : 1;
      // Drive right, stop just short of the stall, swing up through the 45 degree frame, glide in.
      const approachX = Math.max(car.x, slot.x - 16);
      await enqueue("drive", { x: approachX }, Math.min(2, 0.35 + Math.abs(approachX - car.x) / 200) * (reduceMotion ? 0.3 : 1));
      if (mine !== epoch) return slot.id;
      await enqueue("move", { x: slot.x - 3, y: 153 }, 0.5 * k, "player_turn_brake");
      if (mine !== epoch) return slot.id;
      await enqueue("move", { x: slot.x, y: Y.parkedCarBottom }, 0.7 * k, "player_rear_brake");
      if (mine !== epoch) return slot.id;
      await enqueue("hold", {}, 0.35 * k, "player_rear_brake");
      if (mine !== epoch) return slot.id;
      car.sprite = "player_rear";
      host.dataset.parkedSlot = slot.name;
      return slot.id;
    },
    reset() {
      epoch++;
      flush();
      Object.assign(car, { x: SPAWN_X, y: Y.laneWheelY, sprite: "player_side_0", dist: 0, bump: 0 });
      delete host.dataset.parkedSlot;
    },
    destroy() {
      app.ticker.remove(tick);
      app.destroy(true, { children: true });
    },
  };
}
