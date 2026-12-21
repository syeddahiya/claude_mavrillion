import { Application, Container, Graphics } from "pixi.js";
import {
  HORIZON_Y,
  LANE_Y,
  STALL_Y,
  TILE_W,
  VIRTUAL_H,
  cloudTile,
  lotTile,
  makeCar,
  skyTile,
  skylineTile,
  sun,
  treeTile,
  type CarSprite,
} from "./placeholderArt";

/** Designed route length in virtual pixels (stylized, not a campus map). */
export const ROUTE_LENGTH = 1400;
const MAX_SPEED = 170; // virtual px / second
const MIN_SPEED = 14;

export interface SceneController {
  /** Drive the car along the route to a fraction (0..1). Resolves when it stops. */
  driveTo(fraction: number): Promise<void>;
  /** Pull into a parking stall. Resolves when parked. */
  park(): Promise<void>;
  /** Return the car to the start of the route (used by "play again"). */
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

/** Mount the persistent scene exactly once into `host`. */
export async function createScene(host: HTMLElement): Promise<SceneController> {
  const app = new Application();
  await app.init({
    resizeTo: host,
    background: 0x6ec6ff,
    antialias: false,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  host.appendChild(app.canvas);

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

  const car: CarSprite = makeCar();
  world.addChild(car.container);

  // Finish-line stall marker, drawn on the lot layer at the end of the route.
  const stall = new Graphics()
    .rect(0, STALL_Y - 2, 40, 2)
    .fill(0xffffff)
    .rect(0, STALL_Y + 26, 40, 2)
    .fill(0xffffff)
    .rect(4, STALL_Y + 6, 32, 14)
    .fill({ color: 0xffe066, alpha: 0.35 });
  world.addChild(stall);
  world.setChildIndex(car.container, world.children.length - 1);

  let virtualW = 320;
  let carScreenX = 100;
  let distance = 0; // world distance travelled
  let target = 0;
  let parked = false;
  let parkT = 0; // 0..1 parking blend
  let parking = false;
  let resolvers: Array<() => void> = [];
  let parkResolvers: Array<() => void> = [];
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

  app.ticker.add((ticker) => {
    const dt = ticker.deltaMS / 1000;
    ambient += dt;

    // Drive toward target with ease-in/out speed.
    const diff = target - distance;
    let moving = false;
    if (Math.abs(diff) > 0.05 && !parked) {
      const speed = Math.min(MAX_SPEED, MIN_SPEED + Math.abs(diff) * 1.4);
      const step = Math.min(Math.abs(diff), speed * dt);
      distance += Math.sign(diff) * step;
      wheelPhase += step;
      moving = true;
    } else if (resolvers.length) {
      distance = target;
      resolvers.forEach((r) => r());
      resolvers = [];
    }

    // Parallax scroll (clouds also drift while parked)
    layers.forEach((l, i) => {
      const drift = i === 1 ? ambient * 3 : 0;
      l.container.x = -((distance * l.speed + drift) % TILE_W);
    });
    stall.x = carScreenX - 20 + ROUTE_LENGTH - distance;

    // Car: idle bob, wheel flicker, parking maneuver.
    if (parking) {
      parkT = Math.min(1, parkT + dt / 1.6);
      if (parkT >= 1) {
        parking = false;
        parked = true;
        parkResolvers.forEach((r) => r());
        parkResolvers = [];
      }
    }
    const e = parkT * parkT * (3 - 2 * parkT);
    const bob = moving ? Math.sin(ambient * 18) * 0.5 : Math.sin(ambient * 2) * 0.3;
    const laneY = LANE_Y;
    const stallY = STALL_Y + 22;
    car.container.position.set(carScreenX, laneY + (stallY - laneY) * e + bob);
    car.container.rotation = -0.12 * Math.sin(e * Math.PI);
    car.wheels.forEach((w) => (w.alpha = moving && Math.floor(wheelPhase / 3) % 2 ? 0.6 : 1));
  });

  return {
    driveTo(fraction) {
      target = Math.max(0, Math.min(1, fraction)) * ROUTE_LENGTH;
      return new Promise((resolve) => {
        if (Math.abs(target - distance) <= 0.05) resolve();
        else resolvers.push(resolve);
      });
    },
    park() {
      // Drive the rest of the way forward first only if already at the end; otherwise park in place.
      parking = true;
      return new Promise((resolve) => parkResolvers.push(resolve));
    },
    reset() {
      distance = 0;
      target = 0;
      parked = false;
      parking = false;
      parkT = 0;
    },
    destroy() {
      app.destroy(true, { children: true });
    },
  };
}
