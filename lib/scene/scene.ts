import { Application, Container } from "pixi.js";
import {
  LANE_Y,
  SLOT_DEPTH,
  SLOT_TOP_Y,
  SLOT_WIDTH,
  buildSlots,
  chooseParkingSlot,
  scoreToWorldX,
  type ParkingSlot,
} from "./world";
import {
  TILE_W,
  VIRTUAL_H,
  cloudTile,
  lotTile,
  makeCar,
  skyTile,
  skylineTile,
  stallLines,
  sun,
  treeTile,
} from "./placeholderArt";
import type { Graphics } from "pixi.js";

export interface SceneController {
  /** Drive the car to the world position for a cumulative score. Resolves when it stops. */
  driveToScore(score: number): Promise<void>;
  /** Drive to and park in the best free slot for the score. Resolves with the slot id. */
  parkForScore(score: number): Promise<number>;
  /** Return the car to the entrance and clear the parked state. */
  reset(): void;
  destroy(): void;
}

interface Layer {
  container: Container;
  speed: number; // parallax factor relative to the lot (1 = same as road)
}

function tiled(make: () => Graphics, copies = 4): Container {
  const c = new Container();
  for (let i = 0; i < copies; i++) {
    const g = make();
    g.x = i * TILE_W;
    c.addChild(g);
  }
  return c;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
/** Longest frame step we simulate, so a resumed background tab cannot teleport the car. */
const MAX_DT = 0.1;

interface Tween {
  from: number;
  to: number;
  t: number;
  dur: number;
  done: Array<() => void>;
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
    background: 0x6ec6ff,
    antialias: false,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  if (signal?.aborted) {
    app.destroy(true, { children: true });
    return null;
  }
  host.appendChild(app.canvas);

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const world = new Container();
  app.stage.addChild(world);

  const layers: Layer[] = [
    { container: tiled(skyTile), speed: 0 },
    { container: tiled(cloudTile), speed: 0.05 },
    { container: tiled(skylineTile), speed: 0.2 },
    { container: tiled(treeTile), speed: 0.5 },
    { container: tiled(lotTile), speed: 1 },
  ];
  const sunSprite = sun();
  world.addChild(layers[0].container, sunSprite);
  layers.slice(1).forEach((l) => world.addChild(l.container));

  // World objects in world coordinates; the container scrolls with the camera.
  const slots: ParkingSlot[] = buildSlots();
  const lot = new Container();
  for (const s of slots) {
    const lines = stallLines(SLOT_WIDTH, SLOT_DEPTH);
    lines.position.set(s.x, s.y);
    lot.addChild(lines);
    if (s.occupied) {
      const c = makeCar(s.color).container;
      c.position.set(s.x, SLOT_TOP_Y + 22);
      lot.addChild(c);
    }
  }
  world.addChild(lot);

  const player = makeCar();
  world.addChild(player.container);

  let virtualW = 320;
  let carScreenX = 100;
  let carX = 0; // world x of the player's car
  let carY = LANE_Y; // world y of the car baseline
  let tween: Tween | null = null;
  let parkTween: { t: number; from: ParkingSlot | null; slot: ParkingSlot; done: Array<() => void> } | null =
    null;
  let moving = false;
  let ambient = 0;
  let wheelPhase = 0;

  function layout() {
    const scale = app.screen.height / VIRTUAL_H;
    world.scale.set(scale);
    virtualW = app.screen.width / scale;
    carScreenX = Math.min(100, virtualW * 0.32);
    sunSprite.position.set(virtualW * 0.8, 26);
  }
  layout();
  app.renderer.on("resize", layout);

  const duration = (dist: number) => (reduceMotion ? 0.2 : Math.min(3.2, 0.7 + dist / 220));

  function driveTo(x: number): Promise<void> {
    return new Promise((resolve) => {
      const dist = Math.abs(x - carX);
      if (dist < 0.5) {
        resolve();
        return;
      }
      tween?.done.forEach((r) => r());
      tween = { from: carX, to: x, t: 0, dur: duration(dist), done: [resolve] };
    });
  }

  const tick = (ticker: { deltaMS: number }) => {
    const dt = Math.min(MAX_DT, ticker.deltaMS / 1000);
    ambient += dt;

    moving = false;
    if (tween) {
      tween.t = Math.min(1, tween.t + dt / tween.dur);
      const next = tween.from + (tween.to - tween.from) * smooth(tween.t);
      wheelPhase += Math.abs(next - carX);
      carX = next;
      moving = true;
      if (tween.t >= 1) {
        carX = tween.to;
        const done = tween.done;
        tween = null;
        done.forEach((r) => r());
      }
    }

    // Turn-in: blend from the lane into the chosen stall (deterministic, no physics).
    let rot = 0;
    if (parkTween && !tween) {
      parkTween.t = Math.min(1, parkTween.t + dt / (reduceMotion ? 0.2 : 1.4));
      const e = smooth(parkTween.t);
      carY = LANE_Y + (SLOT_TOP_Y + 22 - LANE_Y) * e;
      rot = -0.12 * Math.sin(e * Math.PI);
      moving = parkTween.t < 1;
      if (parkTween.t >= 1) {
        const done = parkTween.done;
        parkTween.done = [];
        done.forEach((r) => r());
      }
    }

    const cameraX = carX - carScreenX;
    layers.forEach((l, i) => {
      const drift = i === 1 && !reduceMotion ? ambient * 3 : 0;
      l.container.x = -(((cameraX * l.speed + drift) % TILE_W) + TILE_W) % TILE_W;
    });
    lot.x = -cameraX;

    const bob = reduceMotion ? 0 : moving ? Math.sin(ambient * 18) * 0.5 : Math.sin(ambient * 2) * 0.3;
    player.container.position.set(carScreenX, carY + bob);
    player.container.rotation = rot;
    player.wheels.forEach((w) => (w.alpha = tween && Math.floor(wheelPhase / 3) % 2 ? 0.6 : 1));
    host.dataset.carX = carX.toFixed(1);
  };
  app.ticker.add(tick);

  return {
    driveToScore: (score) => driveTo(scoreToWorldX(score)),
    async parkForScore(score) {
      const slot = chooseParkingSlot(slots, scoreToWorldX(score));
      await driveTo(slot.x);
      await new Promise<void>((resolve) => {
        parkTween = { t: 0, from: null, slot, done: [resolve] };
      });
      host.dataset.parkedSlot = String(slot.id);
      return slot.id;
    },
    reset() {
      tween?.done.forEach((r) => r());
      tween = null;
      parkTween?.done.forEach((r) => r());
      parkTween = null;
      carX = 0;
      carY = LANE_Y;
      delete host.dataset.parkedSlot;
    },
    destroy() {
      app.ticker.remove(tick);
      app.destroy(true, { children: true });
    },
  };
}
