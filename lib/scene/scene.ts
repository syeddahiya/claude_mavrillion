import {
  Application, CanvasSource, Container, DisplacementFilter, Graphics, Sprite, Texture, TilingSprite,
} from "pixi.js";
import type { Tier } from "@/lib/game/types";
import { type Painted, rng } from "./art/canvas";
import { CAR_MODELS, PAINTS, PLAYER_PAINT, type CarFrame, carDims, renderCar, renderWheel } from "./art/car3d";
import {
  paintActivitiesCenter, paintCentralLibrary, paintCollegeParkCenter, paintContactShadow, paintERB, paintFarCampus,
  paintLifeScience, paintNedderman, paintResidenceHall, paintSEIR, paintSocialWorkSmart, paintUniversityCenter, type Landmark,
} from "./art/buildings";
import {
  paintArrow, paintAsphalt, paintCirrus, paintCloud, paintConcrete, paintGrass, paintGrassTuft, paintIsland, paintLamp, paintPond,
  paintCharger, paintRock, paintShrub, paintSign, paintStallStencil, paintSky, paintStallLine, paintSunBloom, paintTree, paintTreeShadow, paintTreeStrip,
  paintWheelStop, type TreeKind,
} from "./art/env";
import {
  paintBird, paintButterfly, paintCyclist, paintDuck, paintLeaf, paintMote, paintShuttle, paintSquirrel, paintStudent, paintTurtle,
} from "./art/life";
import { paintMascot } from "./art/mascot";
import { MascotRig } from "./mascotRig";
import {
  MIN_TURN_LEAD, STALL_CENTER_D, TURN_LEAD, cameraTarget, depthToY, driveDuration, driveEase, driveEaseVel, parkingPose, smoothing,
} from "./motion";
import {
  AISLE_SOUTH_Y, BACK_CURB_Y, FRONT_CURB_Y, LANE_CENTER_Y, NEAR_STALL_BOTTOM_Y, LOT_BACK_Y, P, STALL_BOTTOM_Y, STALL_TOP_Y, UNITS_PER_METRE as U, VIRTUAL_H,
  groundYAt, lerpParallax, unitsPerMetreAt,
} from "./projection";
import {
  FIRST_SLOT_X, ROUTE_LENGTH, SCENERY, occupancyAt, WORLD_END_X, WORLD_START_X, buildSlots, chooseParkingSlot, hash01,
  scoreToWorldX, worldXToMetres, type ParkingSlot,
} from "./world";

export type SceneMode = "intro" | "play" | "results";

export interface SceneStats {
  fps: number;
  frameMsP95: number;
  /** JavaScript cost of the scene update per frame (excludes GPU work). */
  updateMsAvg: number;
  quality: "high" | "low";
  bakeScale: number;
  sprites: number;
}

export interface SceneController {
  /** Drive the car to the world position for a cumulative score. Resolves when it stops. */
  driveToScore(score: number, tier?: Tier | null): Promise<void>;
  /** Drive to and park in the best free slot for the score. Resolves with the slot id. */
  parkForScore(score: number): Promise<number>;
  /** Scene-side part of the rarity reveal (particles, light, mascot). Resolves when it may fade. */
  celebrate(tier: Tier): Promise<void>;
  /** Brief nudge for a wrong answer (no movement). */
  shake(): void;
  setMode(mode: SceneMode): void;
  /** Subscribe to travelled game-metres; called as the car physically moves. */
  onTravel(cb: (metres: number) => void): () => void;
  /** Return the car to the entrance and clear the parked state. */
  reset(): void;
  stats(): SceneStats;
  destroy(): void;
}

const TIER_COLOR: Record<Tier, number> = {
  common: 0xdfe6ea,
  familiar: 0x9fdc8f,
  uncommon: 0x6fd0ea,
  rare: 0x8f9bff,
  exceptional: 0xd08cff,
  mavrillion: 0xffc94a,
};
const TIER_PARTICLES: Record<Tier, number> = { common: 0, familiar: 10, uncommon: 18, rare: 32, exceptional: 52, mavrillion: 96 };
const TIER_HOLD: Record<Tier, number> = { common: 0.55, familiar: 0.7, uncommon: 0.85, rare: 1.05, exceptional: 1.25, mavrillion: 2.3 };

/** Bake scale steps: art is re-painted only when the needed resolution changes by a step. */
function quantizeBake(s: number) {
  return Math.min(3, Math.max(0.5, Math.ceil(s * 4) / 4));
}

interface Culled {
  obj: Container;
  x0: number;
  x1: number;
}

interface Particle {
  s: Sprite;
  vx: number;
  vy: number;
  life: number;
  max: number;
  spin: number;
}

/**
 * Mount the persistent scene exactly once into `host`. If `signal` aborts while
 * the async init is still running (React Strict Mode, fast unmount), the
 * Application is destroyed and null is returned, so no canvas or ticker leaks.
 */
export async function createScene(host: HTMLElement, signal?: AbortSignal): Promise<SceneController | null> {
  const app = new Application();
  await app.init({
    resizeTo: host,
    background: 0x86b4dc,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
    powerPreference: "high-performance",
  });
  if (signal?.aborted) {
    app.destroy(true, { children: true });
    return null;
  }
  host.appendChild(app.canvas);

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const params = new URLSearchParams(window.location.search);
  let quality: "high" | "low" = params.get("quality") === "low" ? "low" : "high";

  // ---------------- persistent state (survives re-bakes) ----------------
  const slots: ParkingSlot[] = buildSlots();
  let mode: SceneMode = "intro";
  let carX = 0;
  let carD = 0; // metres north of lane centre
  let carYaw = 0;
  let camX = 0;
  let camInit = false;
  let time = 0;
  let wheelAngle = 0;
  let speed = 0; // units/s
  let accel = 0;
  let brakeT = 0;
  let signalT = 0;
  let shakeT = 0;
  let pulse = 0;
  let raysT = 0;
  let pulseColor = 0xffffff;
  let drive: { from: number; to: number; t: number; dur: number; done: Array<() => void> } | null = null;
  let park: { slot: ParkingSlot; lead: number; t: number; dur: number; phase: "signal" | "turn" | "settle"; wait: number; done: Array<(id: number) => void> } | null = null;
  let parked: ParkingSlot | null = null;
  let mascotMode: "intro" | "leaving" | "hidden" | "celebrate" | "alongside" | "exit" = "intro";
  let mascotX = 0;
  let mascotT = 0;
  const travelSubs = new Set<(m: number) => void>();
  let lastMetres = -1;
  const frameTimes: number[] = [];
  const updateMs: number[] = [];

  // ---------------- view metrics ----------------
  let viewScale = 1;
  let visW = 1280;
  let topExtra = 0; // world units of sky above the 1000-unit band (portrait screens)
  let lead = 0.3;

  function measure() {
    const W = app.screen.width;
    const H = app.screen.height;
    viewScale = Math.min(H / VIRTUAL_H, W / 720);
    visW = W / viewScale;
    topExtra = H / viewScale - VIRTUAL_H;
    lead = visW < 1000 ? 0.2 : 0.3;
  }
  measure();

  // ---------------- scene graph (rebuilt on re-bake) ----------------
  let G: ReturnType<typeof build> | null = null;
  let bake = 0;
  const ownTextures: Texture[] = [];

  function makeTex(p: Painted): Texture {
    // Resolution = painted pixels per world unit, so every sprite is sized in world units.
    const t = new Texture({ source: new CanvasSource({ resource: p.canvas, resolution: p.canvas.width / p.w }) });
    ownTextures.push(t);
    return t;
  }

  function build(s: number) {
    const tex = (p: Painted) => makeTex(p);
    const spr = (p: Painted, t?: Texture) => {
      const sp = new Sprite(t ?? tex(p));
      sp.anchor.set(p.ax / sp.texture.width, p.ay / sp.texture.height);
      return sp;
    };

    const root = new Container();
    const world = new Container();
    root.addChild(world);

    // Sky (in world units, stretched across the view and up into any extra portrait sky).
    const sky = spr(paintSky());
    sky.anchor.set(0, 0);
    const bloom = spr(paintSunBloom());
    bloom.blendMode = "add";
    bloom.alpha = 0.95;
    world.addChild(sky, bloom);

    // Clouds (very slow parallax + drift).
    const clouds = new Container();
    const cloudSprites: Array<{ s: Sprite; x: number; y: number; v: number }> = [];
    // Varied fair-weather sky: high cirrus, a few large cumulus and small scattered puffs.
    for (let i = 0; i < 3; i++) {
      const r = rng(950 + i);
      const c = spr(paintCirrus(960 + i, 420 + r() * 300, s));
      c.alpha = 0.8;
      cloudSprites.push({ s: c, x: 300 + i * 1300 + r() * 300, y: 40 + r() * 70, v: 2 + r() * 2 });
      clouds.addChild(c);
    }
    for (let i = 0; i < 4; i++) {
      const r = rng(900 + i);
      const w = 240 + r() * 280;
      const c = spr(paintCloud(910 + i, w, w * (0.36 + r() * 0.14), s));
      c.alpha = 0.94;
      cloudSprites.push({ s: c, x: i * 1100 + r() * 260, y: 90 + r() * 170, v: 4 + r() * 5 });
      clouds.addChild(c);
    }
    for (let i = 0; i < 4; i++) {
      const r = rng(930 + i);
      const w = 90 + r() * 70;
      const c = spr(paintCloud(940 + i, w, w * 0.5, s));
      c.alpha = 0.9;
      cloudSprites.push({ s: c, x: 600 + i * 1000 + r() * 400, y: 200 + r() * 110, v: 6 + r() * 4 });
      clouds.addChild(c);
    }
    world.addChild(clouds);

    // Birds (screen-anchored flock that crosses occasionally).
    const birdTex = [0, 1, 2].map((f) => tex(paintBird(f, s)));
    const birds = new Container();
    world.addChild(birds);

    // Far campus (p .12)
    const far = new Container();
    const farPaint = paintFarCampus(s);
    const farTex = tex(farPaint);
    for (let i = -1; i < 3; i++) {
      const sp = new Sprite(farTex);
      sp.anchor.set(0, 1);
      sp.x = i * farPaint.w;
      if (i % 2) {
        sp.scale.x = -1;
        sp.x += farPaint.w;
      }
      sp.y = groundYAt(P.far);
      far.addChild(sp);
    }
    world.addChild(far);

    // Distant treeline (p .2)
    const treesFar = new Container();
    const stripPaint = paintTreeStrip(3, 2400, P.treesFar, s, 0.4);
    const stripTex = tex(stripPaint);
    for (let i = -1; i < 4; i++) {
      const sp = new Sprite(stripTex);
      sp.anchor.set(0, 1);
      sp.position.set(i * 2400, groundYAt(P.treesFar) + 4);
      treesFar.addChild(sp);
    }
    world.addChild(treesFar);

    // Landmarks (p .3): SEIR aligned so its bridge door meets the pedestrian bridge.
    const landmarks = new Container();
    const seir = paintSEIR(s) as Landmark;
    const seirSp = spr(seir);
    const doorLayerX = SCENERY.bridge * P.landmarks;
    const seirLeft = doorLayerX - seir.bridgeDoor!.x;
    seirSp.position.set(seirLeft, groundYAt(P.landmarks));
    const ls = paintLifeScience(s);
    const lsSp = spr(ls);
    lsSp.position.set(seirLeft + seir.linkRight!.x, groundYAt(P.landmarks) + 1);
    // The rest of the campus, in route order (positions in world x; see SCENERY and docs/3B-GEOGRAPHY.md).
    const placed: Array<{ sp: Sprite; x0: number; x1: number }> = [];
    const contact: Sprite[] = [];
    const place = (p: Landmark, worldX: number) => {
      const sp = spr(p);
      const x = worldX * P.landmarks;
      sp.position.set(x, groundYAt(P.landmarks) + 1);
      placed.push({ sp, x0: x, x1: x + p.w });
      const sh = spr(paintContactShadow(p.w, s));
      sh.position.set(x, groundYAt(P.landmarks) + 1);
      contact.push(sh);
      return sp;
    };
    const buildingSprites = [
      place(paintSocialWorkSmart(s), SCENERY.socialWork),
      place(paintCentralLibrary(s), SCENERY.library),
      place(paintUniversityCenter(s), SCENERY.universityCenter),
      place(paintNedderman(s), SCENERY.nedderman),
      place(paintERB(s), SCENERY.erb),
      place(paintActivitiesCenter(s), SCENERY.activitiesCenter),
      place(paintResidenceHall(s), SCENERY.residenceHall),
      place(paintCollegeParkCenter(s), SCENERY.arena),
    ];
    // Mid-distance trees between buildings (the campus is well treed); none in front of SEIR's hall.
    const midTrees: Sprite[] = [];
    const midTreeTex: Record<string, Texture> = {};
    const kinds: TreeKind[] = ["elm", "oak", "redoak", "crape"];
    for (let i = 0; i < 4; i++) {
      const k = kinds[i];
      midTreeTex[k + i] = tex(paintTree(k, 300 + i, P.landmarks, s, 0.12));
    }
    const lsEnd = seirLeft + seir.linkRight!.x + ls.w;
    const r1 = rng(5);
    for (let x = seirLeft - 900; x < WORLD_END_X * P.landmarks + 600; x += 90 + r1() * 160) {
      const inSEIR = x > seirLeft + 360 && x < seirLeft + 820;
      // Keep tree trunks off building fronts, but let a few overlap the ends for depth.
      const inBuilding = placed.some((b) => x > b.x0 + 60 && x < b.x1 - 60);
      if (inSEIR || inBuilding || (x > seirLeft + 820 && x < lsEnd - 40 && r1() < 0.75)) continue;
      const key = Object.keys(midTreeTex)[Math.floor(r1() * 4)];
      const t = new Sprite(midTreeTex[key]);
      t.anchor.set(0.5, 1);
      t.position.set(x, groundYAt(P.landmarks) + 6 + r1() * 6);
      if (r1() < 0.5) t.scale.x = -1;
      t.scale.y = 0.85 + r1() * 0.3;
      midTrees.push(t);
    }
    landmarks.addChild(...midTrees.filter((t) => t.y < groundYAt(P.landmarks) + 8), ...contact, seirSp, lsSp, ...buildingSprites, ...midTrees.filter((t) => t.y >= groundYAt(P.landmarks) + 8));
    world.addChild(landmarks);

    // Mitchell Street (p .42): a thin road with occasional traffic.
    const mitchell = new Container();
    const asphaltPaint = paintAsphalt(s);
    const asphaltTex = tex(asphaltPaint);
    asphaltTex.source.addressMode = "repeat";
    const road = new TilingSprite({ texture: asphaltTex, width: 10, height: 14 });
    road.tileScale.set(P.mitchell);
    road.y = groundYAt(P.mitchell) - 8;
    const roadCurb = new Graphics();
    mitchell.addChild(road, roadCurb);
    const traffic: Array<{ s: Sprite; x: number; dir: number; v: number; y: number }> = [];
    const trafficTex = [0, 1, 2, 3].map((i) =>
      tex(renderCar({ model: CAR_MODELS[i % CAR_MODELS.length], paint: Object.values(PAINTS)[(i * 3) % Object.keys(PAINTS).length], yaw: i % 2 ? Math.PI : 0, scale: s * P.mitchell, noShadow: true })),
    );
    const shuttleTex = tex(paintShuttle(s * P.mitchell));
    const trafficLayer = new Container();
    mitchell.addChild(trafficLayer);
    world.addChild(mitchell);

    // Lawn + pond (p .62)
    const pondLayer = new Container();
    const grassPaint = paintGrass(s);
    const grassTex = tex(grassPaint);
    grassTex.source.addressMode = "repeat";
    const lawn = new TilingSprite({ texture: grassTex, width: 10, height: LOT_BACK_Y - groundYAt(P.mitchell) + 4 });
    lawn.y = groundYAt(P.mitchell) + 2;
    lawn.tileScale.set(0.6, 0.45);
    world.addChild(lawn);
    const pondW = 980;
    const pondH = 46;
    const pondPaint = paintPond(pondW, pondH, s);
    const pond = spr(pondPaint);
    const pondX = (SCENERY.bridge - 120) * P.pond;
    pond.position.set(pondX, groundYAt(P.pond) - 2);
    pondLayer.addChild(pond);
    // Water shimmer: displacement on the pond only (skipped in low quality).
    const noise = makeNoise();
    const dispTex = tex(noise);
    dispTex.source.addressMode = "repeat";
    const dispSprite = new Sprite(dispTex);
    dispSprite.renderable = false;
    pondLayer.addChild(dispSprite);
    const disp = new DisplacementFilter({ sprite: dispSprite, scale: 6 });
    // Reflection of the bridge piers / trees: soft dark strokes, animated.
    const ripples = new Graphics();
    pondLayer.addChild(ripples);
    const rock = spr(paintRock(s));
    rock.position.set(pondX + 250, groundYAt(P.pond) + 6);
    const rock2 = spr(paintRock(s));
    rock2.position.set(pondX - 300, groundYAt(P.pond) + 10);
    rock2.scale.set(0.8);
    pondLayer.addChild(rock, rock2);
    const turtleTex = tex(paintTurtle(s));
    const turtleSwimTex = tex(paintTurtle(s, true));
    const turtles = [
      Object.assign(new Sprite(turtleTex), {}),
      Object.assign(new Sprite(turtleTex), {}),
      Object.assign(new Sprite(turtleSwimTex), {}),
    ];
    turtles.forEach((t) => t.anchor.set(0.46, 0.64));
    turtles[0].position.set(pondX + 244, groundYAt(P.pond) + 2);
    turtles[1].position.set(pondX + 260, groundYAt(P.pond) + 3);
    turtles[1].scale.set(-0.85, 0.85);
    turtles[2].position.set(pondX - 120, groundYAt(P.pond) + 4);
    turtles[2].scale.set(0.9);
    pondLayer.addChild(...turtles);
    const duckTex = [tex(paintDuck(0, s)), tex(paintDuck(1, s)), tex(paintDuck(0, s, false)), tex(paintDuck(1, s, false))];
    const ducks = [0, 1, 2, 3].map((i) => {
      const d = new Sprite(duckTex[(i % 2) * 2]);
      d.anchor.set(0.5, 0.7);
      d.scale.set(0.85);
      pondLayer.addChild(d);
      return { s: d, x: pondX - 320 + i * 140, y: groundYAt(P.pond) - 6 + (i % 2) * 9, dir: i % 2 ? -1 : 1, v: 6 + i * 1.5, drake: i % 2 === 0, phase: i };
    });
    world.addChild(pondLayer);

    // Pedestrian bridge (depth-spanning; redrawn when the camera moves).
    const bridge = new Graphics();
    world.addChild(bridge);
    const bridgeWalkers = new Container();
    world.addChild(bridgeWalkers);

    // ---------------- the lot (p = 1) ----------------
    const ground = new Container();
    const concreteTex = tex(paintConcrete(s));
    concreteTex.source.addressMode = "repeat";
    const sidewalkBack = new TilingSprite({ texture: concreteTex, width: 10, height: BACK_CURB_Y - LOT_BACK_Y });
    sidewalkBack.y = LOT_BACK_Y;
    sidewalkBack.tileScale.set(1, (BACK_CURB_Y - LOT_BACK_Y) / 64);
    const asphalt = new TilingSprite({ texture: asphaltTex, width: 10, height: FRONT_CURB_Y - STALL_TOP_Y + 2 });
    asphalt.y = STALL_TOP_Y - 1;
    asphalt.tileScale.set(1, 0.5); // foreshortened by the lot projection
    const sidewalkFront = new TilingSprite({ texture: concreteTex, width: 10, height: 24 });
    sidewalkFront.y = FRONT_CURB_Y + 8;
    sidewalkFront.tileScale.set(1, 24 / 64);
    const verge = new TilingSprite({ texture: grassTex, width: 10, height: 400 });
    verge.y = FRONT_CURB_Y + 32;
    verge.tileScale.set(1, 0.5);
    const curbs = new Graphics();
    ground.addChild(sidewalkBack, asphalt, sidewalkFront, verge, curbs);
    world.addChild(ground);

    const lot = new Container();
    lot.sortableChildren = true;
    const culled: Culled[] = [];
    const add = (o: Container, x: number, y: number, z: number, half = 120) => {
      o.position.set(x, y);
      o.zIndex = z;
      lot.addChild(o);
      culled.push({ obj: o, x0: x - half, x1: x + half });
    };

    // Stall lines, wheel stops, islands and parked cars.
    const lineTex = tex(paintStallLine(STALL_BOTTOM_Y - STALL_TOP_Y, s));
    const stopTex = tex(paintWheelStop(s));
    const islandPaint = paintIsland(100, STALL_BOTTOM_Y - STALL_TOP_Y - 6, s);
    const islandTex = tex(islandPaint);
    const carCache = new Map<string, { t: Texture; p: CarFrame }>();
    const parkedCar = (model: number, paintIdx: number, reverse: boolean) => {
      const m = CAR_MODELS[model % CAR_MODELS.length];
      const pk = Object.keys(PAINTS)[paintIdx % Object.keys(PAINTS).length];
      const key = `${m}:${pk}:${reverse}`;
      let c = carCache.get(key);
      if (!c) {
        const p = renderCar({ model: m, paint: PAINTS[pk], yaw: reverse ? -Math.PI / 2 : Math.PI / 2, scale: s });
        c = { t: tex(p), p };
        carCache.set(key, c);
      }
      const sp = new Sprite(c.t);
      sp.anchor.set(c.p.ax / sp.texture.width, c.p.ay / sp.texture.height);
      return sp;
    };
    const stallY = depthToY(STALL_CENTER_D);
    const evTex = tex(paintStallStencil("ev", s));
    const compactTex = tex(paintStallStencil("compact", s));
    const chargerTex = tex(paintCharger(s));
    const stallStencil = (id: number, x: number): "ev" | "compact" | null => {
      if (x < 0 || x > ROUTE_LENGTH + 1200) return null;
      if (Math.floor(id / 4) % 9 === 3) return "ev"; // runs of four EV bays
      if (x < ROUTE_LENGTH * 0.88 && hash01(id + 4400) < 0.05) return "compact";
      return null;
    };
    const treeTex: Partial<Record<string, { t: Texture; p: Painted }>> = {};
    const tree = (kind: TreeKind, seed: number, heightM?: number) => {
      const key = `${kind}:${seed % 4}:${heightM ?? 0}`;
      let tt = treeTex[key];
      if (!tt) {
        const p = paintTree(kind, 50 + (seed % 4) * 7, 1, s, 0, heightM);
        tt = { t: tex(p), p };
        treeTex[key] = tt;
      }
      const sp = new Sprite(tt.t);
      sp.anchor.set(tt.p.ax / sp.texture.width, tt.p.ay / sp.texture.height);
      return sp;
    };
    const shadowPaint = paintTreeShadow(8 * U, s, true);
    const shadowTex = tex(shadowPaint);
    const swaying: Array<{ s: Sprite; phase: number }> = [];

    for (const slot of slots) {
      const left = slot.x - slot.width / 2;
      const line = new Sprite(lineTex);
      line.anchor.set(0.5, 0);
      add(line, left, STALL_TOP_Y, 1);
      if (slot.kind === "island") {
        const isl = new Sprite(islandTex);
        isl.anchor.set(0.5, 0);
        add(isl, slot.x, STALL_TOP_Y + 3, 2);
        const premium = slot.shaded;
        // Island planting: small ornamentals so the campus stays visible; shade oaks in the premium row.
        const pick = hash01(slot.id + 31);
        const [kind, hM]: [TreeKind, number | undefined] = premium
          ? pick < 0.5 ? ["oak", 6.8] : ["redoak", 7]
          : pick < 0.3 ? ["crape", undefined] : pick < 0.55 ? ["redbud", undefined] : pick < 0.75 ? ["yaupon", undefined] : ["elm", 7.5];
        const t = tree(kind, slot.id, hM);
        add(t, slot.x, stallY - 6, stallY - 6, 260);
        swaying.push({ s: t, phase: slot.id });
        // Canopy shade falls up-right (north-east) of the trunk, sized to the crown.
        const sh = new Sprite(shadowTex);
        sh.anchor.set(0.25, 0.5);
        const crown = premium ? 1 : kind === "elm" ? 0.8 : kind === "yaupon" ? 0.45 : 0.6;
        sh.scale.set(crown, 0.7 + crown * 0.3);
        sh.alpha = premium ? 1 : 0.75;
        add(sh, slot.x + 20, stallY - 4, 2.5, 400);
        continue;
      }
      const stop = new Sprite(stopTex);
      stop.anchor.set(0.5, 0.5);
      add(stop, slot.x, STALL_TOP_Y + 12, 3);
      // Stall variety (decoration only; assignment rules are unchanged): EV bays with a kerb
      // charger in short runs, and the odd compact stall.
      const stencil = stallStencil(slot.id, slot.x);
      if (stencil === "ev" || (stencil === "compact" && !slot.occupied)) {
        const st = new Sprite(stencil === "ev" ? evTex : compactTex);
        st.anchor.set(0.5);
        add(st, slot.x, stallY + 22, 2);
        if (stencil === "ev" && slot.id % 2 === 0) {
          const ch = new Sprite(chargerTex);
          ch.anchor.set(0.5, 1);
          add(ch, slot.x + slot.width / 2, STALL_TOP_Y + 2, STALL_TOP_Y + 2, 40);
        }
      }
      if (slot.occupied && slot.car) {
        const c = parkedCar(slot.car.model, slot.car.paint, slot.car.reverse);
        add(c, slot.x + (hash01(slot.id + 9) - 0.5) * 6, stallY + (hash01(slot.id + 7) - 0.5) * 4, stallY + 10);
      }
    }
    // Closing stall line
    const lastSlot = slots[slots.length - 1];
    const endLine = new Sprite(lineTex);
    endLine.anchor.set(0.5, 0);
    add(endLine, lastSlot.x + lastSlot.width / 2, STALL_TOP_Y, 1);

    // Near (south) stall row across the aisle: decorative, nose-in toward the viewer, same
    // deterministic occupancy rule. The player never parks here, and its cars sit below
    // the aisle so they cannot overlap the player's car.
    const nearLine = tex(paintStallLine(NEAR_STALL_BOTTOM_Y - AISLE_SOUTH_Y, s));
    const nearY = (AISLE_SOUTH_Y + NEAR_STALL_BOTTOM_Y) / 2 + 4;
    for (const slot of slots) {
      const left = slot.x - slot.width / 2 + 40;
      const line = new Sprite(nearLine);
      line.anchor.set(0.5, 0);
      add(line, left, AISLE_SOUTH_Y, AISLE_SOUTH_Y + 1);
      const occ = hash01(slot.id + 7000) < Math.max(0.15, occupancyAt(slot.x) - 0.1) && slot.id % 9 !== 4;
      if (occ) {
        const c = parkedCar(Math.floor(hash01(slot.id + 7100) * 1000), Math.floor(hash01(slot.id + 7200) * 1000), true);
        add(c, slot.x + 40 + (hash01(slot.id + 7300) - 0.5) * 6, nearY, nearY + 20);
      }
    }

    // Back sidewalk: trees, lamps, signs, shrubs. Kept clear around the bridge stairs.
    const lampPaint = paintLamp(s);
    const lampTex = tex(lampPaint);
    const r2 = rng(17);
    for (let x = WORLD_START_X + 200; x < WORLD_END_X; x += 1050) {
      if (Math.abs(x - SCENERY.bridge) < 160) continue;
      const l = new Sprite(lampTex);
      l.anchor.set(lampPaint.ax / l.texture.width, lampPaint.ay / l.texture.height);
      add(l, x, LOT_BACK_Y + 22, LOT_BACK_Y + 22, 80);
    }
    for (let x = WORLD_START_X + 500; x < WORLD_END_X; x += 520 + r2() * 600) {
      if (Math.abs(x - SCENERY.bridge) < 380) continue;
      if (x > -700 && x < 300 && r2() < 0.7) continue; // keep the opening view open toward SEIR
      const premium = x > ROUTE_LENGTH * 0.86;
      // Sidewalk trees stay low (ornamentals, occasional mid-size shade tree) so they frame
      // the buildings behind instead of hiding them.
      const roll = r2();
      const [kind, hM]: [TreeKind, number | undefined] = premium
        ? ["oak", 6.5]
        : roll < 0.28 ? ["crape", undefined] : roll < 0.5 ? ["redbud", undefined] : roll < 0.68 ? ["yaupon", undefined] : roll < 0.84 ? ["elm", 7] : ["redoak", 7.5];
      const t = tree(kind, Math.floor(r2() * 1000), hM);
      add(t, x, LOT_BACK_Y + 14, LOT_BACK_Y + 14, 300);
      swaying.push({ s: t, phase: x });
    }
    // A few fallen leaves on the back sidewalk.
    const groundLeafTex = [0, 1, 2, 3].map((i) => tex(paintLeaf(i + 2, s)));
    for (let x = WORLD_START_X; x < WORLD_END_X; x += 60 + r2() * 220) {
      const lf = new Sprite(groundLeafTex[Math.floor(r2() * 4)]);
      lf.anchor.set(0.5);
      lf.rotation = r2() * 6.28;
      lf.scale.set(0.7, 0.35);
      lf.alpha = 0.85;
      add(lf, x, LOT_BACK_Y + 4 + r2() * 22, 1.5, 20);
    }
    const shrubTex = [tex(paintShrub(3, 1, s)), tex(paintShrub(4, 1, s, true)), tex(paintShrub(5, 1, s))];
    for (let x = WORLD_START_X; x < WORLD_END_X; x += 120 + r2() * 260) {
      if (Math.abs(x - SCENERY.bridge) < 110) continue;
      const sh = new Sprite(shrubTex[Math.floor(r2() * 3)]);
      sh.anchor.set(0.5, 0.95);
      add(sh, x, LOT_BACK_Y + 6, LOT_BACK_Y + 6, 60);
    }
    const signs: Array<[Painted, number, number]> = [
      [paintSign("lot49", s), -330, LOT_BACK_Y + 26],
      [paintSign("student", s), -120, LOT_BACK_Y + 24],
      [paintSign("p", s), 2400, LOT_BACK_Y + 24],
      [paintSign("student", s), 7400, LOT_BACK_Y + 24],
      [paintSign("p", s), 13000, LOT_BACK_Y + 24],
      [paintSign("p", s), 18500, LOT_BACK_Y + 24],
      [paintSign("shade", s), ROUTE_LENGTH * 0.88 + 60, LOT_BACK_Y + 24],
    ];
    // An EV sign at the start of each EV run.
    const evSign = paintSign("ev", s);
    for (const slot of slots) {
      if (slot.kind === "standard" && stallStencil(slot.id, slot.x) === "ev" && slot.id % 4 === 0) {
        signs.push([evSign, slot.x - slot.width / 2 + 8, LOT_BACK_Y + 24]);
      }
    }
    const signTex = new Map<Painted, Texture>();
    for (const [p, x, y] of signs) {
      if (!signTex.has(p)) signTex.set(p, tex(p));
      const sp = spr(p, signTex.get(p));
      add(sp, x, y, y, 120);
    }
    // Aisle arrows.
    const arrowTex = tex(paintArrow(s));
    for (let x = FIRST_SLOT_X + 300; x < WORLD_END_X; x += 1700) {
      const a = new Sprite(arrowTex);
      a.anchor.set(0.5);
      a.alpha = 0.8;
      add(a, x, LANE_CENTER_Y + 30, 0, 80);
    }

    // Students on the back sidewalk, a squirrel by a tree.
    const studentTex = Array.from({ length: 6 }, (_, v) => Array.from({ length: 6 }, (_, f) => tex(paintStudent(v, f, s))));
    const walkers: Array<{ s: Sprite; v: number; x: number; dir: number; variant: number; y: number }> = [];
    for (let i = 0; i < 7; i++) {
      const sp = new Sprite(studentTex[i % 6][0]);
      sp.anchor.set(0.5, 1);
      const w = { s: sp, v: 34 + (i % 3) * 6, x: -900 + i * 560, dir: i % 2 ? -1 : 1, variant: i % 6, y: LOT_BACK_Y + 10 + (i % 3) * 7 };
      sp.zIndex = w.y;
      lot.addChild(sp);
      walkers.push(w);
    }
    // Cyclists on the back sidewalk (faster than walkers).
    const riderTex = Array.from({ length: 3 }, (_, v) => Array.from({ length: 4 }, (_, f) => tex(paintCyclist(v, f, s))));
    const riders: Array<{ s: Sprite; v: number; x: number; dir: number; variant: number; y: number; ph: number }> = [];
    for (let i = 0; i < 2; i++) {
      const sp = new Sprite(riderTex[i][0]);
      sp.anchor.set(0.5, 1);
      const w = { s: sp, v: 150 + i * 30, x: 300 + i * 1300, dir: i ? -1 : 1, variant: i, y: LOT_BACK_Y + 20 + i * 6, ph: 0 };
      sp.zIndex = w.y;
      lot.addChild(sp);
      riders.push(w);
    }
    // Butterflies over the lawn verge and islands.
    const butterflyTex = [
      [tex(paintButterfly(0, s)), tex(paintButterfly(1, s))],
      [tex(paintButterfly(0, s, "#f5f0e2")), tex(paintButterfly(1, s, "#f5f0e2"))],
    ];
    const butterflies = Array.from({ length: 3 }, (_, i) => {
      const sp = new Sprite(butterflyTex[i % 2][0]);
      sp.anchor.set(0.5);
      sp.zIndex = LOT_BACK_Y + 40;
      lot.addChild(sp);
      return { s: sp, x: 200 + i * 900, y: LOT_BACK_Y - 30, ph: i * 2.1, kind: i % 2 };
    });
    const squirrelTex = [tex(paintSquirrel(0, s)), tex(paintSquirrel(1, s))];
    const squirrel = { s: new Sprite(squirrelTex[0]), x: 1500, home: 1500, t: 0, dir: 1 };
    squirrel.s.anchor.set(0.5, 0.86);
    squirrel.s.zIndex = LOT_BACK_Y + 30;
    lot.addChild(squirrel.s);

    // Player car: yaw frames 0..90°, brake variants; side-on wheels animate separately.
    const player = new Container();
    const yawFrames: Array<{ n: { t: Texture; p: CarFrame }; b: { t: Texture; p: CarFrame } }> = [];
    for (let i = 0; i <= 9; i++) {
      const yaw = (i / 9) * (Math.PI / 2);
      const pn = renderCar({ model: "hatch", paint: PLAYER_PAINT, yaw, scale: s, noWheels: i === 0, brake: false });
      const pb = renderCar({ model: "hatch", paint: PLAYER_PAINT, yaw, scale: s, noWheels: i === 0, brake: true });
      yawFrames.push({ n: { t: tex(pn), p: pn }, b: { t: tex(pb), p: pb } });
    }
    const body = new Sprite(yawFrames[0].n.t);
    const wheelPaint = renderWheel("hatch", s);
    const wheelTex = tex(wheelPaint);
    const dims = carDims("hatch");
    const wheels = dims.wheelX.map((wx) => {
      const w = new Sprite(wheelTex);
      w.anchor.set(0.5);
      // near-side wheel centre: x along length, raised by radius, lowered by half width in depth
      w.position.set(wx * U, -(dims.wheelR * 0.94 - (dims.width / 2 - 0.1) * 0.34) * U);
      return w;
    });
    const glowTex = tex(glowPaint());
    const tailGlows = [new Sprite(glowTex), new Sprite(glowTex)];
    const turnGlows = [new Sprite(glowTex), new Sprite(glowTex)];
    tailGlows.forEach((g) => {
      g.anchor.set(0.5);
      g.tint = 0xff4030;
      g.blendMode = "add";
      g.scale.set(0.5);
    });
    turnGlows.forEach((g) => {
      g.anchor.set(0.5);
      g.tint = 0xffa526;
      g.blendMode = "add";
      g.scale.set(0.42);
      g.visible = false;
    });
    const carBody = new Container();
    carBody.addChild(body, ...wheels, ...tailGlows, ...turnGlows);
    player.addChild(carBody);
    lot.addChild(player);

    // Mascot.
    const mascotParts = paintMascot(s);
    const mascot = new MascotRig(mascotParts, tex);
    mascot.root.scale.set(0.72);
    lot.addChild(mascot.root);
    const mascotShadow = spr(paintTreeShadow(150, s));
    mascotShadow.anchor.set(0.5, 0.5);
    mascotShadow.alpha = 0.7;
    mascotShadow.scale.set(0.5, 0.4);
    lot.addChild(mascotShadow);

    world.addChild(lot);

    // Foreground (p 1.22): low plants along the verge, never as high as the lane.
    const fore = new Container();
    const grass: Array<{ s: Sprite; phase: number; k: number }> = [];
    const tuftTex = [0, 1, 2].map((i) => tex(paintGrassTuft(60 + i, s, 1 + i * 0.3)));
    const foreShrubTex = [tex(paintShrub(8, 1.22, s, true)), tex(paintShrub(9, 1.22, s))];
    const r3 = rng(23);
    for (let x = WORLD_START_X * P.fore; x < WORLD_END_X * P.fore + 1000; x += 140 + r3() * 380) {
      const isShrub = r3() < 0.3;
      const sp = new Sprite(isShrub ? foreShrubTex[Math.floor(r3() * 2)] : tuftTex[Math.floor(r3() * 3)]);
      sp.anchor.set(0.5, 1);
      sp.position.set(x, 1000 + r3() * 10);
      fore.addChild(sp);
      grass.push({ s: sp, phase: x * 0.01, k: isShrub ? 0.4 : 1 });
    }
    world.addChild(fore);

    // Sunlit air: pollen motes and the odd drifting leaf, in screen space with a little parallax.
    const air = new Container();
    const moteTex = tex(paintMote(s));
    const leafTex = [0, 1, 2, 3].map((i) => tex(paintLeaf(i, s)));
    const r4 = rng(41);
    const motes = Array.from({ length: 24 }, () => {
      const sp = new Sprite(moteTex);
      sp.anchor.set(0.5);
      sp.blendMode = "add";
      air.addChild(sp);
      return { s: sp, x: r4() * 2000, y: 200 + r4() * 700, ph: r4() * 6.28, sz: 0.5 + r4() * 0.9, k: 0.8 + r4() * 0.5 };
    });
    const leaves = Array.from({ length: 5 }, (_, i) => {
      const sp = new Sprite(leafTex[i % 4]);
      sp.anchor.set(0.5);
      air.addChild(sp);
      return { s: sp, x: r4() * 2000, y: r4() * 900, ph: r4() * 6.28, v: 18 + r4() * 16 };
    });
    world.addChild(air);

    // Screen-space effects.
    const rays = new Sprite(tex(raysPaint()));
    rays.anchor.set(0.5);
    rays.blendMode = "add";
    rays.alpha = 0;
    rays.zIndex = 1;
    lot.addChild(rays);
    const pin = new Graphics();
    pin.circle(0, 0, 13).fill({ color: 0xdf7236 }).stroke({ color: 0xffffff, width: 3 });
    pin.poly([-7, 9, 7, 9, 0, 24]).fill({ color: 0xdf7236 });
    pin.circle(0, 0, 4.5).fill({ color: 0xffffff });
    pin.visible = false;
    pin.zIndex = 5000;
    lot.addChild(pin);
    const fx = new Container();
    const sparkTex = tex(sparkPaint());
    const flash = new Sprite(tex(glowPaint()));
    flash.anchor.set(0.5);
    flash.blendMode = "add";
    flash.alpha = 0;
    fx.addChild(flash);
    world.addChild(fx);

    app.stage.addChild(root);

    return {
      root, world, sky, bloom, clouds, cloudSprites, birds, birdTex, far, treesFar, landmarks, mitchell, road, roadCurb,
      trafficLayer, traffic, trafficTex, lawn, pondLayer, pond, disp, dispSprite, ripples, turtles, ducks, duckTex, bridge,
      bridgeWalkers, studentTex, riderTex, riders, butterflyTex, butterflies, air, motes, leaves, shuttleTex, ground, sidewalkBack, asphalt, sidewalkFront, verge, curbs, lot, culled, swaying, grass, walkers,
      squirrel, squirrelTex, player, carBody, body, wheels, yawFrames, tailGlows, turnGlows, mascot, mascotShadow, fore, fx,
      sparkTex, flash, rays, pin, particles: [] as Particle[], bridgeKey: "",
    };
  }

  function rebuild() {
    const want = quantizeBake(viewScale * (app.renderer.resolution || 1));
    if (G && want === bake) return;
    const old = G;
    const oldTextures = ownTextures.splice(0);
    bake = want;
    G = build(bake);
    G.mascot.root.alpha = old ? old.mascot.root.alpha : 0;
    if (old) {
      old.root.destroy({ children: true });
      oldTextures.forEach((t) => t.destroy(true));
    }
    applyQuality();
  }

  function applyQuality() {
    if (!G) return;
    G.pond.filters = quality === "high" && !reduceMotion ? [G.disp] : [];
  }

  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  const onResize = () => {
    measure();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(rebuild, 350);
  };
  app.renderer.on("resize", onResize);
  rebuild();

  // ---------------- per-frame update ----------------
  let birdTimer = 4;
  let trafficTimer = 1;
  const bridgeStudents: Array<{ s: Sprite; t: number; v: number; variant: number; frame: number }> = [];

  function layerX(p: number) {
    return visW / 2 - camX * p;
  }

  function drawBridge(g: Graphics) {
    // Pedestrian bridge from Lot 49's north sidewalk (d = 0) over the pond and Mitchell St to SEIR (p = .3).
    const key = `${camX.toFixed(1)}|${visW.toFixed(0)}`;
    if (G!.bridgeKey === key) return;
    G!.bridgeKey = key;
    g.clear();
    const D0 = 15; // metres: p = D0 / (D0 + d)
    const dFar = D0 / P.landmarks - D0; // 35 m
    const X = SCENERY.bridge;
    const half = 1.7; // metres
    const deckZ = 5;
    const pt = (dx: number, d: number, z: number): [number, number] => {
      const p = D0 / (D0 + d);
      const x = visW / 2 + (X + dx * U - camX) * p;
      return [x, groundYAt(p) - z * unitsPerMetreAt(p)];
    };
    const quad = (a: [number, number], b: [number, number], c: [number, number], d: [number, number], color: number, alpha = 1) => {
      g.poly([a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]).fill({ color, alpha });
    };
    const N = 14;
    const d0 = 4.2; // stair top
    // Piers (far to near)
    for (const pd of [33, 21, 9.5]) {
      const p = D0 / (D0 + pd);
      const hz = 0.35;
      const a = pt(-0.35, pd, 0);
      const b = pt(0.35, pd, 0);
      const c = pt(0.35, pd, deckZ - hz);
      const d = pt(-0.35, pd, deckZ - hz);
      quad(a, b, c, d, mixColor(0xcdc7ba, 0xc4d6e2, 1 - p));
      g.poly([b[0], b[1], c[0], c[1], c[0] + 2 * p, c[1], b[0] + 2 * p, b[1]]).fill({ color: 0x8b8577, alpha: 0.8 });
    }
    // Deck: draw from far to near so nearer slices overlap correctly.
    for (let i = N - 1; i >= 0; i--) {
      const da = d0 + ((dFar - d0) * i) / N;
      const db = d0 + ((dFar - d0) * (i + 1)) / N;
      const p = lerpParallax(1, P.landmarks, (da - d0) / (dFar - d0));
      const hz = Math.min(0.5, 1 - p);
      // fascia (west side face, visible when the bridge is right of the view centre) and east side face
      quad(pt(-half, da, deckZ - 0.6), pt(-half, db, deckZ - 0.6), pt(-half, db, deckZ), pt(-half, da, deckZ), mixColor(0xe8e6e0, 0xc4d6e2, hz));
      quad(pt(half, da, deckZ - 0.6), pt(half, db, deckZ - 0.6), pt(half, db, deckZ), pt(half, da, deckZ), mixColor(0xb9b6ae, 0xc4d6e2, hz));
      // deck top
      quad(pt(-half, da, deckZ), pt(half, da, deckZ), pt(half, db, deckZ), pt(-half, db, deckZ), mixColor(0xd7d1c4, 0xc4d6e2, hz));
      // glass balustrades
      for (const side of [-half, half]) {
        quad(pt(side, da, deckZ), pt(side, db, deckZ), pt(side, db, deckZ + 1.1), pt(side, da, deckZ + 1.1), mixColor(0x9fc4d8, 0xc4d6e2, hz), 0.42);
        const a = pt(side, da, deckZ + 1.1);
        const b = pt(side, db, deckZ + 1.1);
        g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ color: mixColor(0x8d959c, 0xc4d6e2, hz), width: Math.max(0.8, 2.4 * p) });
        const post = pt(side, da, deckZ);
        g.moveTo(post[0], post[1]).lineTo(a[0], a[1]).stroke({ color: mixColor(0x7f878e, 0xc4d6e2, hz), width: Math.max(0.6, 1.8 * p) });
      }
    }
    // Stairs down to the lot sidewalk (risers face south toward the viewer and catch the sun).
    const steps = 12;
    for (let i = steps - 1; i >= 0; i--) {
      const dA = (d0 * i) / steps;
      const dB = (d0 * (i + 1)) / steps;
      const zA = (deckZ * i) / steps;
      const zB = (deckZ * (i + 1)) / steps;
      quad(pt(-half, dA, zA), pt(half, dA, zA), pt(half, dA, zB), pt(-half, dA, zB), 0xe7e1d4); // riser
      quad(pt(-half, dA, zB), pt(half, dA, zB), pt(half, dB, zB), pt(-half, dB, zB), 0xc9c2b4); // tread
    }
    // Stair stringers + handrails
    for (const side of [-half - 0.1, half + 0.1]) {
      const a = pt(side, 0, 0);
      const b = pt(side, d0, deckZ);
      const c = pt(side, d0, deckZ - 0.7);
      const d = pt(side, 0.4, 0);
      g.poly([a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]).fill({ color: side < 0 ? 0xe9e6df : 0xb2aea5 });
      const h1 = pt(side, 0, 1);
      const h2 = pt(side, d0, deckZ + 1.05);
      g.moveTo(h1[0], h1[1]).lineTo(h2[0], h2[1]).stroke({ color: 0x7f878e, width: 2.4 });
      for (let k = 0; k <= 4; k++) {
        const pd = (d0 * k) / 4;
        const pz = (deckZ * k) / 4;
        const b0 = pt(side, pd, pz);
        const b1 = pt(side, pd, pz + 1.05);
        g.moveTo(b0[0], b0[1]).lineTo(b1[0], b1[1]).stroke({ color: 0x7f878e, width: 1.6 });
      }
    }
  }

  function bridgePoint(t: number): { x: number; y: number; p: number } {
    // t: 0 at the stair foot, 1 at the SEIR door. Students walk at deck height.
    const D0 = 15;
    const dFar = D0 / P.landmarks - D0;
    const d0 = 4.2;
    const d = t < 0.12 ? (t / 0.12) * d0 : d0 + ((t - 0.12) / 0.88) * (dFar - d0);
    const z = t < 0.12 ? (t / 0.12) * 5 : 5;
    const p = D0 / (D0 + d);
    return { x: visW / 2 + (SCENERY.bridge - camX) * p, y: groundYAt(p) - z * unitsPerMetreAt(p), p };
  }

  function frameFor(yaw: number) {
    const i = Math.round((Math.max(0, Math.min(Math.PI / 2, yaw)) / (Math.PI / 2)) * 9);
    return G!.yawFrames[i];
  }

  function emitParticles(tier: Tier, x: number, y: number) {
    if (!G) return;
    const n = Math.round(TIER_PARTICLES[tier] * (quality === "low" ? 0.4 : 1) * (reduceMotion ? 0.2 : 1));
    const r = rng(Math.floor(time * 1000));
    for (let i = 0; i < n; i++) {
      const s = new Sprite(G.sparkTex);
      s.anchor.set(0.5);
      s.tint = r() < 0.7 ? TIER_COLOR[tier] : 0xfffbe8;
      const a = -Math.PI / 2 + (r() - 0.5) * 2.6;
      const v = 160 + r() * (tier === "mavrillion" ? 420 : 260);
      s.position.set(x + (r() - 0.5) * 60, y + (r() - 0.5) * 20);
      s.scale.set(0.5 + r() * 0.8);
      G.fx.addChild(s);
      G.particles.push({ s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.8 + r() * 0.9, spin: (r() - 0.5) * 6 });
    }
  }

  const tick = (ticker: { deltaMS: number }) => {
    if (!G) return;
    const t0 = performance.now();
    const dt = Math.min(0.1, ticker.deltaMS / 1000);
    time += dt;

    // --- car motion ---
    const prevX = carX;
    if (drive) {
      drive.t = Math.min(1, drive.t + dt / drive.dur);
      carX = drive.from + (drive.to - drive.from) * driveEase(drive.t);
      if (drive.t >= 1) {
        carX = drive.to;
        brakeT = 0.7;
        const done = drive.done;
        drive = null;
        done.forEach((r) => r());
      }
    }
    if (park && !drive) {
      if (park.phase === "signal") {
        park.wait -= dt;
        signalT += dt;
        if (park.wait <= 0) park.phase = "turn";
      } else if (park.phase === "turn") {
        park.t = Math.min(1, park.t + dt / park.dur);
        const e = park.t < 0.5 ? 2 * park.t * park.t : 1 - Math.pow(-2 * park.t + 2, 2) / 2;
        const pose = parkingPose(park.slot.x, e, park.lead);
        carX = pose.x;
        carD = pose.d;
        carYaw = pose.yaw;
        signalT += dt;
        if (park.t >= 1) {
          park.phase = "settle";
          park.wait = reduceMotion ? 0.1 : 0.6;
          brakeT = 0.8;
        }
      } else {
        park.wait -= dt;
        if (park.wait <= 0) {
          parked = park.slot;
          const done = park.done;
          const id = park.slot.id;
          park = null;
          signalT = 0;
          done.forEach((r) => r(id));
        }
      }
    }
    const newSpeed = (carX - prevX) / Math.max(dt, 1e-3);
    accel += ((newSpeed - speed) / Math.max(dt, 1e-3) - accel) * smoothing(dt, 0.12);
    speed = newSpeed;
    if (brakeT > 0) brakeT -= dt;
    const braking = brakeT > 0 || (drive !== null && drive.t > 0.62) || (park?.phase === "turn" && park.t > 0.6);
    wheelAngle += (carX - prevX) / (carDims("hatch").wheelR * U);

    // --- camera ---
    const target = cameraTarget(mode === "results" && parked ? parked.x - visW * 0.06 : carX, visW, lead);
    if (!camInit) {
      camX = target;
      camInit = true;
    }
    camX += (target - camX) * smoothing(dt, drive ? 0.22 : 0.35);
    if (shakeT > 0) shakeT -= dt;

    // --- view transform ---
    G.world.scale.set(viewScale);
    G.world.position.set(0, topExtra * viewScale);
    G.sky.position.set(0, -topExtra - 2);
    G.sky.width = visW;
    G.sky.height = topExtra + 580;
    G.bloom.position.set(visW * 0.1, -topExtra + 70);
    G.bloom.scale.set(1.9 + Math.sin(time * 0.4) * 0.03);

    // clouds drift + very slow parallax, wrapped
    const span = visW + 900;
    for (const c of G.cloudSprites) {
      const x = (((c.x + time * c.v * (reduceMotion ? 0.3 : 1) - camX * P.clouds) % span) + span) % span - 450;
      c.s.position.set(x, c.y - topExtra * 0.25);
    }
    G.far.x = layerX(P.far);
    G.treesFar.x = layerX(P.treesFar);
    G.landmarks.x = layerX(P.landmarks);
    G.mitchell.x = layerX(P.mitchell);
    G.road.x = camX * P.mitchell - visW / 2 - 40;
    G.road.width = visW + 80;
    G.road.tilePosition.x = -(camX * P.mitchell - visW / 2 - 40);
    G.pondLayer.x = layerX(P.pond);
    G.lawn.width = visW + 20;
    G.lawn.x = -10;
    G.lawn.tilePosition.x = -camX * P.pond;
    for (const t of [G.sidewalkBack, G.asphalt, G.sidewalkFront, G.verge]) {
      t.x = -10;
      t.width = visW + 20;
      t.tilePosition.x = -(camX - visW / 2) - 10;
    }
    const lotX = layerX(1);
    G.lot.x = lotX;
    G.fore.x = layerX(P.fore);
    // curbs (screen-wide strips)
    G.curbs.clear();
    G.curbs.rect(-10, BACK_CURB_Y, visW + 20, 6).fill(0xb9b2a3);
    G.curbs.rect(-10, BACK_CURB_Y - 1, visW + 20, 1.5).fill(0xe6e0d2);
    G.curbs.rect(-10, FRONT_CURB_Y, visW + 20, 8).fill(0xcfc8b9);
    G.curbs.rect(-10, FRONT_CURB_Y + 6, visW + 20, 2).fill(0x9c9586);
    G.roadCurb.clear();
    G.roadCurb.rect(camX * P.mitchell - visW / 2 - 40, groundYAt(P.mitchell) + 6, visW + 80, 2).fill(0xd3ccbc);
    G.roadCurb.rect(camX * P.mitchell - visW / 2 - 40, groundYAt(P.mitchell) - 1, visW + 80, 1).fill({ color: 0xf0e6b0, alpha: 0.7 });

    // culling of lot objects
    const viewL = camX - visW / 2 - 200;
    const viewR = camX + visW / 2 + 200;
    for (const c of G.culled) c.obj.visible = c.x1 > viewL && c.x0 < viewR;

    drawBridge(G.bridge);

    // --- player car ---
    const f = frameFor(carYaw);
    const useBrake = braking && Math.abs(carYaw) < 1.6;
    const fr = useBrake ? f.b : f.n;
    G.body.texture = fr.t;
    G.body.anchor.set(fr.p.ax / fr.t.width, fr.p.ay / fr.t.height);
    const side = carYaw < 0.05;
    G.wheels.forEach((w) => {
      w.visible = side;
      w.rotation = wheelAngle;
    });
    const pitch = reduceMotion ? 0 : Math.max(-0.035, Math.min(0.035, -accel / 26000));
    const bounce = reduceMotion ? 0 : Math.abs(speed) > 30 ? Math.sin(time * 23) * 0.6 : Math.sin(time * 2.4) * 0.25;
    G.carBody.rotation = side ? pitch : 0;
    G.carBody.y = bounce;
    G.body.y = 0;
    const py = depthToY(carD);
    G.player.position.set(carX, py + (shakeT > 0 ? 0 : 0));
    G.player.x += shakeT > 0 ? Math.sin(shakeT * 70) * 3 * shakeT : 0;
    G.player.zIndex = py + 12;
    const lamps = fr.p.lamps;
    G.tailGlows.forEach((g, i) => {
      g.visible = useBrake && (lamps.rearVisible || side);
      const p = lamps.tail[i];
      g.position.set(p[0], p[1]);
    });
    const blinkOn = signalT > 0 && Math.floor(signalT * 3) % 2 === 0;
    // Left (north) indicator: far-side lamps in side view, left lamps from behind.
    G.turnGlows.forEach((g, i) => {
      g.visible = blinkOn;
      const p = i === 0 ? lamps.tail[0] : lamps.head[0];
      g.position.set(p[0], p[1]);
    });

    // --- mascot ---
    updateMascot(dt);

    // --- ambient life ---
    if (!reduceMotion) {
      for (const s of G.swaying) s.s.skew.x = Math.sin(time * 0.9 + s.phase * 0.37) * 0.012 + Math.sin(time * 2.3 + s.phase) * 0.004;
      // Grass and verge plants ripple in gusts that travel along the lot.
      const gust = 0.5 + 0.5 * Math.sin(time * 0.35);
      for (const g of G.grass) g.s.skew.x = (Math.sin(time * 2.6 + g.phase) * 0.05 + 0.03) * g.k * (0.4 + gust * 0.6);
    }
    G.dispSprite.x = (time * 14) % 256;
    G.dispSprite.y = (time * 6) % 256;
    // ducks paddle and turn at the pond ends
    const pondL = (SCENERY.bridge - 120) * P.pond - 420;
    const pondR = (SCENERY.bridge - 120) * P.pond + 420;
    G.ripples.clear();
    for (const d of G.ducks) {
      if (!reduceMotion) d.x += d.dir * d.v * dt;
      if (d.x < pondL) d.dir = 1;
      if (d.x > pondR) d.dir = -1;
      const bobF = Math.floor(time * 2 + d.phase) % 2;
      d.s.texture = G.duckTex[(d.drake ? 0 : 2) + bobF];
      d.s.scale.x = 0.85 * d.dir;
      d.s.position.set(d.x, d.y);
      const ph = (time * 0.7 + d.phase * 0.3) % 1;
      G.ripples.ellipse(d.x - d.dir * 8, d.y + 2, 8 + ph * 18, 1.6 + ph * 2.4).stroke({ color: 0xe6f2f4, alpha: 0.4 * (1 - ph), width: 0.8 });
    }
    // Sun glints scattered across the water: each twinkles on its own short cycle.
    const pondY = groundYAt(P.pond) - 2;
    for (let i = 0; i < 14; i++) {
      const gx = pondL + 60 + ((i * 137.7) % 740);
      const gy = pondY + 6 + ((i * 53.3) % 30);
      const tw = Math.sin(time * (1.6 + (i % 5) * 0.35) + i * 2.1);
      if (tw > 0.55) G.ripples.rect(gx, gy, 3 + (i % 3) * 2, 1).fill({ color: 0xffffff, alpha: (tw - 0.55) * 1.6 });
    }
    const swim = G.turtles[2];
    if (!reduceMotion) {
      swim.x += Math.sin(time * 0.1) * 4 * dt;
      swim.alpha = 0.75 + Math.sin(time * 0.5) * 0.25;
      G.turtles[0].rotation = Math.sin(time * 0.6) * 0.02;
    }
    // Mitchell traffic
    trafficTimer -= dt;
    if (trafficTimer <= 0 && !reduceMotion) {
      trafficTimer = 3 + Math.random() * 6;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const bus = Math.random() < 0.22;
      const sp = new Sprite(bus ? G.shuttleTex : G.trafficTex[(dir > 0 ? 0 : 1) + 2 * Math.floor(Math.random() * 2)]);
      sp.anchor.set(0.5, bus ? 0.9 : 0.78);
      sp.scale.set(P.mitchell * (bus && dir < 0 ? -1 : 1), P.mitchell);
      const lx = camX * P.mitchell + (dir > 0 ? -visW / 2 - 120 : visW / 2 + 120);
      const y = groundYAt(P.mitchell) + (dir > 0 ? 3 : -3);
      G.trafficLayer.addChild(sp);
      G.traffic.push({ s: sp, x: lx, dir, v: 120 + Math.random() * 60, y });
    }
    for (let i = G.traffic.length - 1; i >= 0; i--) {
      const c = G.traffic[i];
      c.x += c.dir * c.v * dt;
      c.s.position.set(c.x, c.y);
      if (Math.abs(c.x - camX * P.mitchell) > visW / 2 + 400) {
        c.s.destroy();
        G.traffic.splice(i, 1);
      }
    }
    // Students on the sidewalk: wrap around the camera so there is always someone about.
    for (const w of G.walkers) {
      if (!reduceMotion) w.x += w.dir * w.v * dt;
      const rel = w.x - camX;
      if (rel > visW / 2 + 300) w.x -= visW + 600;
      if (rel < -visW / 2 - 300) w.x += visW + 600;
      const frame = Math.floor((w.x / 9) % 6 + 6) % 6;
      w.s.texture = G.studentTex[w.variant][reduceMotion ? 0 : frame];
      w.s.scale.x = w.dir;
      w.s.position.set(w.x, w.y);
    }
    // Cyclists
    for (const w of G.riders) {
      if (!reduceMotion) {
        w.x += w.dir * w.v * dt;
        w.ph += dt * w.v * 0.08;
      }
      const rel = w.x - camX;
      if (rel > visW / 2 + 400) w.x -= visW + 800;
      if (rel < -visW / 2 - 400) w.x += visW + 800;
      w.s.texture = G.riderTex[w.variant][Math.floor(w.ph) % 4];
      w.s.scale.x = w.dir;
      w.s.position.set(w.x, w.y);
    }
    // Butterflies flutter along the verge, staying near the camera.
    for (const b of G.butterflies) {
      if (!reduceMotion) {
        b.ph += dt;
        b.x += Math.sin(b.ph * 0.7) * 40 * dt + 12 * dt;
      }
      const rel = b.x - camX;
      if (rel > visW / 2 + 200) b.x -= visW + 400;
      if (rel < -visW / 2 - 200) b.x += visW + 400;
      b.s.texture = G.butterflyTex[b.kind][Math.floor(b.ph * 14) % 2];
      b.s.position.set(b.x, b.y + Math.sin(b.ph * 2.3) * 14 + Math.sin(b.ph * 5.1) * 4);
    }
    // Sunlit motes and drifting leaves (screen space, slight parallax, wrapped).
    {
      const wrapW = visW + 200;
      for (const m of G.motes) {
        if (!reduceMotion) m.ph += dt * 0.6;
        const x = ((((m.x - camX * 1.15 * 0.25 + Math.sin(m.ph) * 30) % wrapW) + wrapW) % wrapW) - 100;
        m.s.position.set(x, m.y + Math.sin(m.ph * 0.8) * 20 - topExtra * 0.2);
        m.s.alpha = quality === "low" ? 0 : 0.35 + 0.35 * Math.sin(m.ph * 1.7) ** 2;
        m.s.scale.set(m.sz * m.k);
      }
      for (const l of G.leaves) {
        if (!reduceMotion) {
          l.ph += dt;
          l.y += l.v * dt;
          if (l.y > 1000) {
            l.y = 150 + Math.random() * 200;
            l.x = Math.random() * wrapW;
          }
        }
        const x = ((((l.x - camX * 0.35 + Math.sin(l.ph * 1.3) * 40) % wrapW) + wrapW) % wrapW) - 100;
        l.s.position.set(x, l.y);
        l.s.rotation = Math.sin(l.ph * 2) * 0.9;
        l.s.scale.y = 0.5 + 0.5 * Math.abs(Math.cos(l.ph * 2));
      }
    }
    // Students crossing the bridge
    if (bridgeStudents.length < (quality === "high" ? 3 : 1) && Math.random() < dt * 0.3 && !reduceMotion) {
      const v = Math.floor(Math.random() * 6);
      const sp = new Sprite(G.studentTex[v][0]);
      sp.anchor.set(0.5, 1);
      G.bridgeWalkers.addChild(sp);
      const up = Math.random() < 0.5;
      bridgeStudents.push({ s: sp, t: up ? 0 : 1, v: (up ? 1 : -1) * (0.025 + Math.random() * 0.01), variant: v, frame: 0 });
    }
    for (let i = bridgeStudents.length - 1; i >= 0; i--) {
      const b = bridgeStudents[i];
      b.t += b.v * dt;
      b.frame += dt * 8;
      if (b.t < 0 || b.t > 1) {
        b.s.destroy();
        bridgeStudents.splice(i, 1);
        continue;
      }
      const bp = bridgePoint(b.t);
      b.s.texture = G.studentTex[b.variant][Math.floor(b.frame) % 6];
      b.s.position.set(bp.x + (b.v > 0 ? -0.6 : 0.6) * U * bp.p, bp.y);
      b.s.scale.set(bp.p * (b.v > 0 ? 1 : -1) * 0.95, bp.p * 0.95);
    }
    // Squirrel: hops a little, then sits.
    const sq = G.squirrel;
    sq.t -= dt;
    if (sq.t <= 0) {
      sq.t = 1.2 + Math.random() * 3;
      sq.dir = sq.x > sq.home + 60 ? -1 : sq.x < sq.home - 60 ? 1 : Math.random() < 0.5 ? -1 : 1;
    }
    const hopping = sq.t > 0.9 && !reduceMotion;
    if (hopping) sq.x += sq.dir * 60 * dt;
    sq.s.texture = G.squirrelTex[hopping && Math.floor(time * 8) % 2 ? 1 : 0];
    sq.s.scale.set(sq.dir * 0.9, 0.9);
    sq.s.position.set(sq.x, LOT_BACK_Y + 30 - (hopping ? Math.abs(Math.sin(time * 16)) * 4 : 0));
    // Birds
    birdTimer -= dt;
    if (birdTimer <= 0 && G.birds.children.length === 0 && !reduceMotion) {
      birdTimer = 14 + Math.random() * 12;
      const n = 3 + Math.floor(Math.random() * 3);
      const baseY = 120 + Math.random() * 160 - topExtra * 0.3;
      const dir = Math.random() < 0.6 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const b = new Sprite(G.birdTex[0]);
        b.anchor.set(0.5);
        b.position.set(dir > 0 ? -60 - i * 26 : visW + 60 + i * 26, baseY + (i % 2) * 14 + i * 4);
        b.scale.set(0.9 - i * 0.05);
        (b as Sprite & { _v?: number; _p?: number })._v = dir * (70 + Math.random() * 20);
        (b as Sprite & { _v?: number; _p?: number })._p = Math.random() * 3;
        G.birds.addChild(b);
      }
    }
    for (const c of [...G.birds.children] as Array<Sprite & { _v?: number; _p?: number }>) {
      c.x += (c._v ?? 60) * dt;
      c._p = (c._p ?? 0) + dt * 9;
      c.texture = G.birdTex[[0, 1, 2, 1][Math.floor(c._p) % 4]];
      c.y += Math.sin(time * 1.3 + (c._p ?? 0) * 0.1) * 0.15;
      if (c.x < -200 || c.x > visW + 200) c.destroy();
    }

    // --- particles + light pulse ---
    for (let i = G.particles.length - 1; i >= 0; i--) {
      const p = G.particles[i];
      p.life += dt;
      p.vy += 380 * dt;
      p.vx *= 1 - dt * 0.8;
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      p.s.rotation += p.spin * dt;
      p.s.alpha = Math.max(0, 1 - p.life / p.max);
      if (p.life >= p.max) {
        p.s.destroy();
        G.particles.splice(i, 1);
      }
    }
    if (pulse > 0) pulse = Math.max(0, pulse - dt * 0.9);
    G.flash.alpha = Math.min(1, pulse) * 0.55;
    G.flash.tint = pulseColor;
    G.flash.position.set(carX + lotX, py - 60);
    G.flash.scale.set(5 + (1 - Math.min(1, pulse)) * 4);
    // "You parked here" pin, only once the car is parked.
    G.pin.visible = parked !== null && !park;
    if (G.pin.visible) G.pin.position.set(carX, py - 92 - (reduceMotion ? 0 : Math.abs(Math.sin(time * 2.2)) * 8));
    // Golden sunburst behind the car for the Mavrillion moment.
    if (raysT > 0) raysT = Math.max(0, raysT - dt);
    const ra = raysT > 0 ? Math.min(1, raysT / 0.6, (3.2 - raysT) / 0.35) : 0;
    G.rays.alpha = ra * 0.85;
    G.rays.visible = ra > 0;
    G.rays.rotation += dt * 0.25;
    G.rays.position.set(carX + 40, py - 70);
    G.rays.scale.set(2.4 + (1 - ra) * 0.4);

    // --- travel reporting (synchronised with the actual car position) ---
    const metres = reportTravel ? Math.round(worldXToMetres(carX) * 10) / 10 : lastMetres;
    if (metres !== lastMetres) {
      lastMetres = metres;
      travelSubs.forEach((cb) => cb(metres));
    }
    host.dataset.carX = carX.toFixed(1);
    // Car bounding box in CSS pixels (evidence scripts check it stays visible and uncovered).
    {
      const sx = (carX - camX + visW / 2) * viewScale;
      const sy = (py + topExtra) * viewScale;
      host.dataset.carScreen = [sx - 95 * viewScale, sy - 95 * viewScale, 190 * viewScale, 110 * viewScale].map((v) => v.toFixed(0)).join(",");
    }
    host.dataset.metres = metres.toFixed(1);

    updateMs.push(performance.now() - t0);
    if (updateMs.length > 240) updateMs.shift();
    frameTimes.push(ticker.deltaMS);
    if (frameTimes.length > 240) frameTimes.shift();
  };
  app.ticker.add(tick);

  function updateMascot(dt: number) {
    if (!G) return;
    const m = G.mascot;
    // Intro: the horse stands in the south half of the aisle, ahead of the car.
    // Celebrations: it runs on the north side of the car (drawn behind it), so the car is never covered.
    const near = mascotMode === "intro" || mascotMode === "leaving";
    const y = near ? LANE_CENTER_Y + 52 : LANE_CENTER_Y - 34;
    mascotT += dt;
    switch (mascotMode) {
      case "intro":
        mascotX = carX + 270;
        m.pose = "idle";
        m.root.scale.x = -0.72; // facing the car
        m.root.alpha = Math.min(1, m.root.alpha + dt * 2);
        break;
      case "leaving":
        m.pose = "trot";
        m.root.scale.x = 0.72;
        mascotX += 260 * dt;
        m.root.alpha = Math.max(0, m.root.alpha - dt * 0.9);
        if (m.root.alpha <= 0) mascotMode = "hidden";
        break;
      case "hidden":
        m.root.alpha = 0;
        break;
      case "celebrate":
        // Gallop in from behind, then rear beside the car.
        m.root.scale.x = 0.72;
        m.root.alpha = Math.min(1, m.root.alpha + dt * 4);
        if (mascotX < carX + 95) {
          m.pose = "gallop";
          mascotX = Math.min(carX + 100, mascotX + (carX + 100 - mascotX) * smoothing(dt, 0.22) + 120 * dt);
        } else {
          m.pose = mascotT % 2.4 < 1.3 ? "rear" : "idle";
        }
        break;
      case "alongside":
        m.pose = Math.abs(speed) > 20 ? "gallop" : "idle";
        m.root.scale.x = 0.72;
        // Locked just ahead of the car while it drives (no lag, so it never slides onto the car).
        mascotX = carX + 100 + Math.sin(mascotT * 1.3) * 12;
        if (!drive && Math.abs(speed) < 5 && mascotT > 0.5) {
          mascotMode = "exit";
          mascotT = 0;
        }
        break;
      case "exit":
        m.pose = mascotT < 1 ? "rear" : "gallop";
        if (mascotT > 1) {
          mascotX += 320 * dt;
          m.root.alpha = Math.max(0, m.root.alpha - dt * 0.8);
          if (m.root.alpha <= 0) mascotMode = "hidden";
        }
        break;
    }
    m.speed = speed;
    m.update(dt, reduceMotion);
    m.root.position.set(mascotX, y);
    m.root.zIndex = near ? y + 40 : depthToY(carD) + 4;
    m.root.visible = m.root.alpha > 0.01;
    G.mascotShadow.visible = m.root.visible;
    // Contact shadow stays under the hooves: narrower and shifted to the hind legs when the
    // horse rears, lighter at the top of each gallop stride.
    const facing = Math.sign(m.root.scale.x) || 1;
    const rear = m.rearing;
    G.mascotShadow.alpha = m.root.alpha * (0.72 - m.lift * 0.22 - rear * 0.12);
    G.mascotShadow.scale.set(0.5 * (1 - rear * 0.38) * (1 - m.lift * 0.1), 0.4 * (1 - rear * 0.2));
    G.mascotShadow.position.set(mascotX + 10 * facing - rear * 22 * facing, y - 2);
    G.mascotShadow.zIndex = y - 1;
  }

  let reportTravel = true;
  function driveToRaw(x: number): Promise<void> {
    reportTravel = false;
    return driveTo(x);
  }

  function driveTo(x: number): Promise<void> {
    return new Promise((resolve) => {
      const dist = Math.abs(x - carX);
      if (dist < 0.5) {
        resolve();
        return;
      }
      drive?.done.forEach((r) => r());
      drive = { from: carX, to: x, t: 0, dur: driveDuration(dist, reduceMotion), done: [resolve] };
    });
  }


  const controller: SceneController = {
    driveToScore(score, tier) {
      if (tier === "mavrillion" && mascotMode !== "hidden") {
        mascotMode = "alongside";
        mascotT = 0;
      }
      return driveTo(scoreToWorldX(score));
    },
    async parkForScore(score) {
      // The nearest free standard stall at least a short turn-in ahead of the earned position,
      // so the car never reverses. The distance readout stays at the earned score while it parks.
      const earned = scoreToWorldX(score);
      await driveTo(earned);
      reportTravel = false; // the manoeuvre into the stall is not journey distance
      const slot = chooseParkingSlot(slots, earned + MIN_TURN_LEAD);
      const lead = Math.min(TURN_LEAD, slot.x - carX);
      if (slot.x - lead > carX + 0.5) await driveToRaw(slot.x - lead);
      const id = await new Promise<number>((resolve) => {
        park = { slot, lead, t: 0, dur: reduceMotion ? 0.4 : 2.1, phase: "signal", wait: reduceMotion ? 0 : 0.9, done: [resolve] };
      });
      host.dataset.parkedSlot = String(id);
      return id;
    },
    celebrate(tier) {
      pulse = tier === "common" ? 0.15 : tier === "familiar" ? 0.25 : tier === "uncommon" ? 0.35 : tier === "rare" ? 0.5 : tier === "exceptional" ? 0.7 : 1.4;
      pulseColor = TIER_COLOR[tier];
      const sx = (carX - camX) + visW / 2;
      emitParticles(tier, sx, depthToY(carD) - 80);
      if (tier === "mavrillion") {
        raysT = reduceMotion ? 0 : 3.2;
        mascotMode = "celebrate";
        mascotT = 0;
        mascotX = carX - visW * 0.5;
        if (G) G.mascot.root.alpha = 0;
      }
      const hold = reduceMotion ? 0.35 : TIER_HOLD[tier];
      return new Promise((r) => setTimeout(r, hold * 1000));
    },
    shake() {
      shakeT = reduceMotion ? 0 : 0.35;
    },
    setMode(m) {
      if (m === mode) return;
      if (m === "play" && mascotMode === "intro") {
        mascotMode = "leaving";
        mascotT = 0;
      }
      if (m === "intro") {
        mascotMode = "intro";
      }
      mode = m;
    },
    onTravel(cb) {
      travelSubs.add(cb);
      cb(worldXToMetres(carX));
      return () => travelSubs.delete(cb);
    },
    reset() {
      drive?.done.forEach((r) => r());
      drive = null;
      park?.done.forEach((r) => r(-1));
      park = null;
      parked = null;
      carX = 0;
      carD = 0;
      carYaw = 0;
      signalT = 0;
      reportTravel = true;
      mascotMode = "intro";
      delete host.dataset.parkedSlot;
    },
    stats() {
      const sorted = [...frameTimes].sort((a, b) => a - b);
      const avg = frameTimes.reduce((a, b) => a + b, 0) / Math.max(1, frameTimes.length);
      return {
        fps: avg ? 1000 / avg : 0,
        frameMsP95: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
        updateMsAvg: +(updateMs.reduce((a, b) => a + b, 0) / Math.max(1, updateMs.length)).toFixed(2),
        quality,
        bakeScale: bake,
        sprites: G ? countSprites(G.root) : 0,
      };
    },
    destroy() {
      clearTimeout(resizeTimer);
      app.renderer.off("resize", onResize);
      app.ticker.remove(tick);
      travelSubs.clear();
      app.destroy(true, { children: true });
      ownTextures.splice(0).forEach((t) => t.destroy(true));
    },
  };
  // Expose for the development preview and the evidence scripts only.
  (host as HTMLElement & { __scene?: SceneController; __setQuality?: (q: "high" | "low") => void }).__scene = controller;
  (host as HTMLElement & { __setQuality?: (q: "high" | "low") => void }).__setQuality = (q) => {
    quality = q;
    applyQuality();
  };
  return controller;
}

function countSprites(c: Container): number {
  let n = 0;
  const walk = (o: Container) => {
    if (o.visible === false) return;
    n++;
    o.children.forEach((ch) => walk(ch as Container));
  };
  walk(c);
  return n;
}

function mixColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const k = Math.min(1, Math.max(0, t));
  return (Math.round(ar + (br - ar) * k) << 16) | (Math.round(ag + (bg - ag) * k) << 8) | Math.round(ab + (bb - ab) * k);
}

function glowPaint(): Painted {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.3, "rgba(255,255,255,0.5)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return { canvas: c, w: 64, h: 64, ax: 32, ay: 32 };
}

function raysPaint(): Painted {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.translate(128, 128);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const gr = g.createRadialGradient(0, 0, 8, 0, 0, 128);
    gr.addColorStop(0, "rgba(255,214,110,0.75)");
    gr.addColorStop(0.5, "rgba(255,190,80,0.28)");
    gr.addColorStop(1, "rgba(255,180,60,0)");
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 128, a - 0.07, a + 0.07);
    g.closePath();
    g.fill();
  }
  const core = g.createRadialGradient(0, 0, 0, 0, 0, 60);
  core.addColorStop(0, "rgba(255,236,170,0.8)");
  core.addColorStop(1, "rgba(255,220,140,0)");
  g.fillStyle = core;
  g.fillRect(-60, -60, 120, 120);
  return { canvas: c, w: 256, h: 256, ax: 128, ay: 128 };
}

function sparkPaint(): Painted {
  // A four-point sparkle with a soft halo, readable over sky and asphalt alike.
  const c = document.createElement("canvas");
  c.width = c.height = 40;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(20, 20, 0, 20, 20, 20);
  gr.addColorStop(0, "rgba(255,255,255,0.75)");
  gr.addColorStop(0.35, "rgba(255,255,255,0.25)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 40, 40);
  g.fillStyle = "#fff";
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 2.6 : 13;
    g.lineTo(20 + Math.cos(a) * r, 20 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  return { canvas: c, w: 40, h: 40, ax: 20, ay: 20 };
}

function makeNoise(): Painted {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = rng(99);
  g.fillStyle = "rgb(128,128,128)";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 220; i++) {
    const x = r() * 256;
    const y = r() * 256;
    const rad = 10 + r() * 30;
    const v = Math.floor(80 + r() * 96);
    for (const ox of [-256, 0, 256])
      for (const oy of [-256, 0, 256]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        gr.addColorStop(0, `rgba(${v},${255 - v},128,0.5)`);
        gr.addColorStop(1, `rgba(${v},${255 - v},128,0)`);
        g.fillStyle = gr;
        g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
  }
  return { canvas: c, w: 256, h: 256, ax: 0, ay: 0 };
}
