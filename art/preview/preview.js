// Standalone Canvas2D preview of the Lot 49 art pack. It is NOT the game and is not
// imported by the Next.js app. It exists to review art, parallax, scale and parking paths.
// The production renderer stays PixiJS; see art/docs/technical-plan.md for the mapping.
import { routeX as routeXFor, selectStall as selectStallFor } from "./parking.mjs";

const params = new URLSearchParams(location.search);
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");

const [sheet, layout, atlasImg] = await Promise.all([
  fetch("../assets/atlas/lot49.json").then((r) => r.json()),
  fetch("../data/lot49.layout.json").then((r) => r.json()),
  new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = "../assets/atlas/lot49.png"; }),
]);
// Large mid-layer buildings are shipped as separate PNGs (kept out of the 1024 atlas on purpose).
const loose = {};
await Promise.all(
  Object.keys(Object.fromEntries(layout.scenery.map((s) => [s.sprite, 1])))
    .filter((n) => !sheet.frames[n])
    .map((n) => new Promise((res) => { const i = new Image(); i.onload = () => { loose[n] = i; res(); }; i.src = `../assets/buildings/${n}.png`; })),
);

const W = layout.world, Y = W.y;
const routeX = (s) => routeXFor(W.route, s);
const layerPx = Object.fromEntries(layout.layers.map((l) => [l.id, l.parallax]));

function size(name) {
  const f = sheet.frames[name];
  return f ? f.frame : { w: loose[name].width, h: loose[name].height };
}
/** Draw a sprite with its top-left at integer virtual coords. */
function spr(name, x, y) {
  const f = sheet.frames[name];
  x = Math.round(x); y = Math.round(y);
  if (f) ctx.drawImage(atlasImg, f.frame.x, f.frame.y, f.frame.w, f.frame.h, x, y, f.frame.w, f.frame.h);
  else ctx.drawImage(loose[name], x, y);
}
/** Draw using the sprite's anchor (from the atlas JSON). */
function sprA(name, x, y) {
  const f = sheet.frames[name];
  const a = f?.anchor ?? { x: 0.5, y: 1 };
  const s = size(name);
  spr(name, x - a.x * s.w, y - a.y * s.h);
}

// ------------------------------------------------------------------ viewport (integer scaling)
let scale = 1, viewW = 320, viewH = 180, offY = 0;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  // Integer scale chosen so the 180 px scene fits vertically and at least ~240 px are visible horizontally.
  scale = Math.max(1, Math.floor(Math.min(canvas.height / W.virtualHeight, canvas.width / 240)));
  viewW = Math.ceil(canvas.width / scale);
  viewH = Math.ceil(canvas.height / scale);
  // Portrait / tall screens: keep the lot in the upper-middle, extend sky up and grass down.
  offY = Math.max(0, Math.round((viewH - W.virtualHeight) * 0.3));
  ctx.imageSmoothingEnabled = false;
}
addEventListener("resize", resize);
resize();

// ------------------------------------------------------------------ state
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const rmBox = document.getElementById("rm");
rmBox.checked = reduced.matches;
const state = {
  t: 0, score: 0,
  car: { x: W.spawnX, y: Y.laneWheelY, sprite: "player_side_0", dist: 0, bump: 0 },
  cam: 0,
  tween: null, // { kind, from, to, dur, t, ease, onDone }
  queue: [],
  parkedStall: null,
};

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const rm = () => rmBox.checked;

function driveTo(x) {
  return new Promise((done) => {
    const dist = Math.abs(x - state.car.x);
    const dur = rm() ? 0.25 : Math.min(2.8, 0.55 + dist / 230); // rarer answers -> longer, faster drive
    state.queue.push({ kind: "drive", from: { x: state.car.x }, to: { x }, dur, onDone: done });
  });
}

function park() {
  const stall = selectStallFor(layout.stalls, W.route, state.score);
  if (!stall) return Promise.resolve(); // layout validation guarantees this does not happen
  state.parkedStall = stall;
  const k = rm() ? 0.35 : 1;
  const step = (kind, to, dur, sprite) =>
    new Promise((done) => state.queue.push({ kind, to, dur: dur * k, sprite, onDone: done }));
  // Driving right and turning left (north) into a nose-in stall: stop just short of the stall,
  // swing up-right through the 45-degree frame, then settle straight in with the rear frame.
  const approachX = Math.max(state.car.x, stall.cx - 16);
  return step("drive", { x: approachX }, Math.min(2, 0.35 + Math.abs(approachX - state.car.x) / 200), null)
    .then(() => step("move", { x: stall.cx - 3, y: 153 }, 0.5, "player_turn_brake"))
    .then(() => step("move", { x: stall.cx, y: Y.parkedCarBottom }, 0.7, "player_rear_brake"))
    .then(() => step("hold", {}, 0.35, "player_rear_brake"))
    .then(() => { state.car.sprite = "player_rear"; });
}

function reset() {
  state.queue = []; state.tween = null; state.score = 0; state.parkedStall = null;
  Object.assign(state.car, { x: W.spawnX, y: Y.laneWheelY, sprite: "player_side_0", dist: 0 });
}

async function playRun(points) {
  reset();
  await driveTo(routeX(0));
  for (const p of points) {
    await new Promise((r) => setTimeout(r, rm() ? 150 : 450)); // stand-in for the question phase
    state.score += p;
    sync();
    await driveTo(routeX(state.score));
  }
  await park();
  sync();
}

// ------------------------------------------------------------------ simulation (frame-rate independent)
function update(dt) {
  state.t += dt;
  if (!state.tween && state.queue.length) {
    const q = state.queue.shift();
    state.tween = { ...q, t: 0, from: { x: state.car.x, y: state.car.y } };
    if (q.kind === "drive") state.car.bump = 0.08; // 1-px lift on pull-away
  }
  const tw = state.tween;
  if (tw) {
    tw.t = Math.min(1, tw.t + dt / Math.max(0.001, tw.dur));
    const e = tw.kind === "drive" ? easeInOut(tw.t) : easeOut(tw.t);
    const prevX = state.car.x;
    if (tw.to.x !== undefined) state.car.x = tw.from.x + (tw.to.x - tw.from.x) * e;
    if (tw.to.y !== undefined) state.car.y = tw.from.y + (tw.to.y - tw.from.y) * e;
    if (tw.kind === "drive") {
      state.car.dist += Math.abs(state.car.x - prevX);
      const braking = tw.t > 0.8;
      state.car.sprite = braking ? "player_side_brake" : `player_side_${Math.floor(state.car.dist / 3.5) % 4}`;
    } else if (tw.sprite) state.car.sprite = tw.sprite;
    if (tw.t >= 1) {
      state.tween = null;
      if (tw.kind === "drive") { state.car.sprite = "player_side_0"; state.car.bump = 0.08; }
      tw.onDone?.();
    }
  }
  state.car.bump = Math.max(0, state.car.bump - dt);
  // camera: smooth follow, clamped to the finite world (no endless loop)
  const target = Math.max(0, Math.min(W.width - viewW, state.car.x - viewW * W.camera.leadFraction));
  state.cam += (target - state.cam) * (1 - Math.exp(-dt * (rm() ? 30 : 5)));
}

// ------------------------------------------------------------------ rendering
const tileAt = (x, y, seed) => {
  const h = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
  return h - Math.floor(h);
};

function draw() {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const cam = Math.round(state.cam);
  const vy = (y) => y + offY;
  const L = (id) => (x) => Math.round(x - cam * layerPx[id]);

  // sky
  ctx.fillStyle = "#2f7fd6";
  ctx.fillRect(0, 0, viewW, vy(0) + 1);
  const sg = sheet.frames.sky_gradient.frame;
  for (let x = 0; x < viewW; x += sg.w) spr("sky_gradient", x, vy(0)); // repeat the dithered 16 px tile
  const sun = layout.scenery.find((s) => s.sprite === "sun");
  spr("sun", sun.x, vy(sun.y));
  // clouds drift and wrap inside a band wider than the view
  const span = Math.max(720, viewW + 160);
  for (const c of layout.scenery.filter((s) => s.layer === "clouds")) {
    const drift = rm() ? 0 : state.t * 3;
    const x = ((((c.x - cam * layerPx.clouds + drift) % span) + span) % span) - 80;
    spr(c.sprite, x, vy(c.y));
  }
  // far campus strip (repeats; it is distant haze, the playable world itself is finite)
  const far = sheet.frames.far_campus.frame;
  const fx = -(((cam * layerPx.far) % far.w) + far.w) % far.w;
  for (let x = fx; x < viewW; x += far.w) spr("far_campus", x, vy(Y.farBase - far.h));
  // mid landmarks + treeline
  for (const id of ["mid", "treeline"])
    for (const s of layout.scenery.filter((q) => q.layer === id)) {
      const x = L(id)(s.x), w = size(s.sprite).w;
      if (x > viewW || x + w < 0) continue;
      spr(s.sprite, x, vy(s.y));
    }

  // ---- lot layer (world coordinates)
  const x0 = Math.floor(cam / 16) * 16;
  const lotEnd = W.stall.firstX + W.stall.width * W.stall.count;
  for (let wx = x0; wx < cam + viewW + 16; wx += 16) {
    const sx = wx - cam;
    for (let x = 0; x < 16; x += 16) spr("sidewalk", sx, vy(Y.sidewalkTop));
    spr("curb_back", sx, vy(Y.curbBackTop));
    if (wx >= lotEnd + 32) {
      // landscaped island at the end of the lot
      for (let gy = Y.stallTop; gy < Y.aisleBottom; gy += 8) spr("grass", sx, vy(gy));
      spr("curb_front", sx, vy(Y.curbFrontTop));
      for (let gy = Y.grassTop; gy < viewH - offY; gy += 8) spr("grass", sx, vy(gy));
      continue;
    }
    for (const ty of [Y.stallTop, Y.stallTop + 16]) {
      const inStalls = wx >= W.stall.firstX && wx <= lotEnd;
      const line = inStalls && (wx - W.stall.firstX) % W.stall.width === 0;
      spr(line ? "stall_line" : `asphalt_${tileAt(wx, ty, 1) > 0.85 ? 1 : tileAt(wx, ty, 2) > 0.9 ? 2 : 0}`, sx, vy(ty));
    }
    for (let ty = Y.aisleTop; ty < Y.aisleBottom; ty += 16) spr(`asphalt_${tileAt(wx, ty, 3) > 0.9 ? 1 : 0}`, sx, vy(ty));
    spr("curb_front", sx, vy(Y.curbFrontTop));
    for (let gy = Y.grassTop; gy < viewH - offY; gy += 8) spr("grass", sx, vy(gy));
  }
  for (let wx = Math.floor(cam / 320) * 320 + 64; wx < Math.min(cam + viewW, lotEnd - 32); wx += 320) spr("aisle_arrow", wx - cam, vy(Y.aisleTop + 10));
  // stall details + parked cars
  for (const s of layout.stalls) {
    const sx = s.x - cam;
    if (sx > viewW || sx + s.w < 0) continue;
    if (s.kind === "accessible") spr("access_hatch", sx + 8, vy(s.y + 14));
    sprA("wheel_stop", s.cx - cam, vy(s.y + 6));
    if (s.car) {
      sprA("car_shadow_rear", s.cx - cam + 1, vy(Y.parkedCarBottom));
      sprA(`car_rear_${s.car.model}_${s.car.paint}`, s.cx - cam, vy(Y.parkedCarBottom));
    }
  }
  // closing curb at the end of the lot (the world ends; it does not loop)
  if (lotEnd + 32 - cam < viewW) {
    ctx.fillStyle = "#e2ddd2";
    ctx.fillRect(lotEnd + 32 - cam, vy(Y.stallTop), 2, Y.aisleBottom - Y.stallTop);
    ctx.fillStyle = "#726e67";
    ctx.fillRect(lotEnd + 34 - cam, vy(Y.stallTop), 1, Y.aisleBottom - Y.stallTop);
  }
  // lot props (sorted by bottom y)
  for (const p of layout.scenery.filter((q) => q.layer === "lot").sort((a, b) => a.y + size(a.sprite).h - (b.y + size(b.sprite).h))) {
    const sx = p.x - cam, s = size(p.sprite);
    if (sx > viewW || sx + s.w < 0) continue;
    spr(p.sprite, sx, vy(p.y));
  }
  // pedestrians walking on the back sidewalk (ambient, deterministic)
  for (let i = 0; i < 4; i++) {
    const speed = 12 + i * 3, base = 300 + i * 900;
    const wx = ((base + (rm() ? 0 : state.t * speed)) % W.width);
    const frame = Math.floor(state.t * 4 + i) % 2;
    if (wx - cam > -10 && wx - cam < viewW + 10) sprA(`student_${i}_${frame}`, wx - cam, vy(Y.curbBackTop - 1));
  }

  // ---- player
  const c = state.car;
  const side = c.sprite.startsWith("player_side");
  sprA(side ? "car_shadow_side" : "car_shadow_rear", c.x - cam + 2, vy(c.y));
  sprA(c.sprite, c.x - cam, vy(c.y - (c.bump > 0 && !rm() ? 1 : 0)));

  // ---- foreground
  for (const p of layout.scenery.filter((q) => q.layer === "fore")) {
    const x = L("fore")(p.x);
    if (x > viewW || x < -40) continue;
    spr(p.sprite, x, vy(p.y));
  }
}

// ------------------------------------------------------------------ loop + UI
const stat = document.getElementById("stat");
const slider = document.getElementById("score");
function zoneAt(x) {
  return layout.zones.find((z) => x >= z.startX && x <= z.endX)?.id ?? (x < W.route.startX ? "entrance" : "final");
}
function sync() {
  slider.value = state.score;
}
let last = performance.now(), fps = 60;
function frame(now) {
  // Clamp dt so a backgrounded tab does not teleport the car; tweens finish on the next frames.
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  fps += (1 / Math.max(dt, 0.001) - fps) * 0.05;
  update(dt);
  draw();
  stat.textContent = `score ${state.score}/700 · zone ${zoneAt(state.car.x)} · x ${Math.round(state.car.x)}` +
    (state.parkedStall ? ` · parked ${state.parkedStall.id}` : "") + ` · ${scale}x, view ${viewW}x${viewH} · ${fps.toFixed(0)} fps`;
  requestAnimationFrame(frame);
}

document.getElementById("run").onclick = () => playRun([25, 70, 10, 100, 45, 0, 90]);
document.getElementById("perfect").onclick = () => playRun([100, 100, 100, 100, 100, 100, 100]);
document.getElementById("zero").onclick = () => playRun([0, 0, 0, 0, 0, 0, 0]);
document.getElementById("park").onclick = () => park();
document.getElementById("reset").onclick = reset;
document.getElementById("toggle").onclick = (e) => {
  const hud = document.getElementById("hud");
  hud.classList.toggle("min");
  e.currentTarget.textContent = hud.classList.contains("min") ? "+" : "–";
};
slider.oninput = () => {
  state.queue = []; state.tween = null; state.parkedStall = null;
  state.score = +slider.value;
  state.car.y = Y.laneWheelY;
  driveTo(routeX(state.score));
};

// Still frames for docs/screenshots: ?score=340 (car stopped there) and &parked=1.
if (params.has("score")) {
  state.score = +params.get("score");
  if (params.get("parked") === "1") {
    const s = selectStallFor(layout.stalls, W.route, state.score);
    Object.assign(state.car, { x: s.cx, y: Y.parkedCarBottom, sprite: "player_rear" });
    state.parkedStall = s;
  } else {
    state.car.x = routeX(state.score);
    state.car.sprite = params.get("sprite") ?? "player_side_1";
  }
  state.cam = Math.max(0, Math.min(W.width - viewW, state.car.x - viewW * W.camera.leadFraction));
  sync();
}
if (params.get("hud") === "0") document.getElementById("hud").style.display = "none";
window.__preview = { state, layout, ready: true };
requestAnimationFrame(frame);
