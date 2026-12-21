#!/usr/bin/env node
// Regenerates the whole Mavrillion proof-of-style art pack:
//   node art/tools/generate.mjs
// Output is deterministic; re-running produces identical files.
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Img } from "./raster.mjs";
import { PAL, CAR_PAINTS } from "./palette.mjs";
import * as S from "./sprites.mjs";
import { buildLayout } from "./layout.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "assets");

// name -> { img, category, anchor, usage }
const reg = new Map();
const add = (name, category, img, anchor, usage) => reg.set(name, { img, category, anchor, usage });
const BOTTOM = { x: 0.5, y: 1 };
const TOPLEFT = { x: 0, y: 0 };

// vehicles: player
for (let f = 0; f < 4; f++) add(`player_side_${f}`, "vehicles", S.carSide({ frame: f }), BOTTOM, "Player driving right, wheel frame " + f);
add("player_side_brake", "vehicles", S.carSide({ frame: 0, brake: true }), BOTTOM, "Player braking / stopping");
add("player_turn", "vehicles", S.carTurn(), BOTTOM, "Player mid-turn into a stall (45 degrees)");
add("player_turn_brake", "vehicles", S.carTurn({ brake: true }), BOTTOM, "Mid-turn with brake lights");
add("player_rear", "vehicles", S.carRear("hatch", S.PLAYER_PAINT, { stripe: true }), BOTTOM, "Player parked (nose-in)");
add("player_rear_brake", "vehicles", S.carRear("hatch", S.PLAYER_PAINT, { stripe: true, brake: true }), BOTTOM, "Player settling into stall");
add("car_shadow_side", "vehicles", S.carShadow(54, 5), { x: 0.5, y: 0.5 }, "Ground shadow under side-view car");
add("car_shadow_rear", "vehicles", S.carShadow(26, 4), { x: 0.5, y: 0.5 }, "Ground shadow under rear-view car");
for (let f = 0; f < 4; f++) add(`wheel_${f}`, "vehicles", S.wheel(f), { x: 0.5, y: 0.5 }, "Standalone wheel frame (if wheels are animated separately)");
// vehicles: parked
for (const model of S.REAR_MODEL_IDS)
  for (const paint of Object.keys(CAR_PAINTS))
    add(`car_rear_${model}_${paint}`, "vehicles/parked", S.carRear(model, CAR_PAINTS[paint]), BOTTOM, `Parked ${paint} ${model}`);

// buildings
add("seir", "buildings", S.seir(), BOTTOM, "SEIR-inspired landmark (mid layer)");
add("brick_hall", "buildings", S.brickHall(), BOTTOM, "Brick academic hall (mid layer)");
add("garage", "buildings", S.garage(), BOTTOM, "Parking garage near entrance (mid layer)");
add("lab_block", "buildings", S.labBlock(), BOTTOM, "Glass/concrete teaching lab (mid layer)");
add("bridge", "buildings", S.bridge(), BOTTOM, "Interpretive Mitchell Street bridge (mid layer)");
add("far_campus", "buildings", S.farCampus(), TOPLEFT, "Distant skyline strip, repeat horizontally (far layer)");

// vegetation
add("tree_live_oak", "vegetation", S.treeLiveOak(5), BOTTOM, "Live oak");
add("tree_elm", "vegetation", S.treeElm(8), BOTTOM, "Cedar elm");
add("tree_crape", "vegetation", S.treeCrape(3), BOTTOM, "Crape myrtle");
add("shrub", "vegetation", S.shrub(4), BOTTOM, "Low shrub (foreground)");

// props + signage
add("lamp_post", "props", S.lampPost(), { x: 7 / 16, y: 1 }, "Lot lamp post with banner");
add("sign_lot49", "props", S.lot49Sign(), BOTTOM, "Lot 49 entrance monument");
add("sign_p", "props", S.signP(), BOTTOM, "Parking 'P' sign");
add("sign_student", "props", S.signStudent(), BOTTOM, "Student parking sign");
add("sign_accessible", "props", S.signAccessible(), BOTTOM, "Accessible stall sign (no gameplay meaning)");
add("wheel_stop", "props", S.wheelStop(), BOTTOM, "Concrete wheel stop at stall head");
add("trash_can", "props", S.trashCan(), BOTTOM, "Trash can");
for (let v = 0; v < 4; v++) for (let f = 0; f < 2; f++) add(`student_${v}_${f}`, "props", S.student(v, f), BOTTOM, `Pedestrian ${v}, walk frame ${f}`);

// sky
add("sky_gradient", "sky", S.skyGradient(100), TOPLEFT, "Dithered sky, stretch horizontally (TilingSprite)");
add("sun", "sky", S.sun(), { x: 0.5, y: 0.5 }, "Sun (screen-fixed, upper left)");
add("cloud_l", "sky", S.cloud(64, 20, 3), BOTTOM, "Large cloud");
add("cloud_m", "sky", S.cloud(44, 15, 9), BOTTOM, "Medium cloud");
add("cloud_s", "sky", S.cloud(28, 10, 12), BOTTOM, "Small cloud");

// tiles (16 px grid)
for (let v = 0; v < 3; v++) add(`asphalt_${v}`, "tiles", S.asphalt(v), TOPLEFT, "Asphalt variant " + v);
add("stall_line", "tiles", S.stallLine(), TOPLEFT, "Asphalt with stall line on the left edge");
add("aisle_arrow", "tiles", S.aisleArrow(), TOPLEFT, "Painted direction arrow (32x16)");
add("access_hatch", "tiles", S.accessHatch(), TOPLEFT, "Blue hatching for accessible stall aisle");
add("sidewalk", "tiles", S.sidewalk(), TOPLEFT, "Back sidewalk (16x8)");
add("curb_back", "tiles", S.curbBack(), TOPLEFT, "Curb between sidewalk and stalls (16x4)");
add("curb_front", "tiles", S.curbFront(), TOPLEFT, "Front curb (16x4)");
add("grass", "tiles", S.grass(), TOPLEFT, "Grass strip (16x8)");

// UI
add("ui_title", "ui", S.title(), TOPLEFT, "MAVRILLION title treatment (scale x2 or x3)");
add("ui_panel_9s", "ui", S.panel9(), TOPLEFT, "9-slice panel, 8px borders");
add("ui_button_9s", "ui", S.button9(), TOPLEFT, "9-slice button, 6px borders");
for (const t of S.RARITY) add(`ui_badge_${t.id}`, "ui", S.rarityBadge(t), TOPLEFT, `Rarity badge: ${t.label} (${t.points})`);
for (const k of ["sound", "mute", "music", "help"]) add(`ui_icon_${k}`, "ui", S.icon(k), TOPLEFT, `Icon: ${k}`);

// ---------------------------------------------------------------- write
rmSync(OUT, { recursive: true, force: true });
for (const [name, e] of reg) e.img.save(join(OUT, e.category, `${name}.png`));

// Atlas: simple shelf packer, 2 px gutter, power-of-two width.
const ATLAS_W = 1024, PAD = 2;
const order = [...reg.entries()].filter(([, e]) => e.img.w <= 512).sort((a, b) => b[1].img.h - a[1].img.h);
let x = PAD, y = PAD, shelf = 0;
const frames = {};
for (const [name, e] of order) {
  if (x + e.img.w + PAD > ATLAS_W) { x = PAD; y += shelf + PAD; shelf = 0; }
  frames[name] = { x, y, w: e.img.w, h: e.img.h };
  x += e.img.w + PAD;
  shelf = Math.max(shelf, e.img.h);
}
let atlasH = 1;
while (atlasH < y + shelf + PAD) atlasH *= 2;
const atlas = new Img(ATLAS_W, atlasH);
for (const [name, f] of Object.entries(frames)) atlas.blit(reg.get(name).img, f.x, f.y);
atlas.save(join(OUT, "atlas", "lot49.png"));
const borders = { ui_panel_9s: { left: 8, top: 8, right: 8, bottom: 8 }, ui_button_9s: { left: 6, top: 6, right: 6, bottom: 6 } };
const sheet = {
  frames: Object.fromEntries(
    Object.entries(frames).map(([n, f]) => [n, {
      frame: f, rotated: false, trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: f.w, h: f.h }, sourceSize: { w: f.w, h: f.h },
      anchor: reg.get(n).anchor, ...(borders[n] ? { borders: borders[n] } : {}),
    }]),
  ),
  animations: {
    player_drive: [0, 1, 2, 3].map((f) => `player_side_${f}`),
    wheel: [0, 1, 2, 3].map((f) => `wheel_${f}`),
    ...Object.fromEntries([0, 1, 2, 3].map((v) => [`student_${v}_walk`, [`student_${v}_0`, `student_${v}_1`]])),
  },
  meta: { app: "art/tools/generate.mjs", version: "1", image: "lot49.png", format: "RGBA8888", size: { w: ATLAS_W, h: atlasH }, scale: "1" },
};
writeFileSync(join(OUT, "atlas", "lot49.json"), JSON.stringify(sheet, null, 1));

// Manifest (every asset, its file, size, anchor, usage)
const manifest = {
  generatedBy: "art/tools/generate.mjs",
  license: "Original work created for Mavrillion; see art/LICENSE-ART.md",
  pixelScale: "1 art px = 1 virtual px; scene height 180 virtual px",
  assets: [...reg.entries()].map(([name, e]) => ({
    name, file: `${e.category}/${name}.png`, w: e.img.w, h: e.img.h, anchor: e.anchor,
    inAtlas: name in frames, usage: e.usage,
  })),
};
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1));

// Palette: GIMP/Aseprite .gpl + swatch PNG + JSON
mkdirSync(join(ROOT, "data"), { recursive: true });
const entries = Object.entries(PAL);
writeFileSync(join(ROOT, "data", "lot49-daylight.gpl"), ["GIMP Palette", "Name: Lot 49 Daylight", "Columns: 8", "#",
  ...entries.map(([n, h]) => { const v = parseInt(h.slice(1), 16); return `${(v >> 16) & 255}\t${(v >> 8) & 255}\t${v & 255}\t${n}`; })].join("\n") + "\n");
writeFileSync(join(ROOT, "data", "palette.json"), JSON.stringify(PAL, null, 1));
const sw = new Img(8 * 10, Math.ceil(entries.length / 8) * 10);
entries.forEach(([, h], i) => sw.rect((i % 8) * 10, Math.floor(i / 8) * 10, 10, 10, h));
sw.scale(4).save(join(ROOT, "concept", "palette@4x.png"));

// World layout
const sizes = Object.fromEntries([...reg.entries()].map(([n, e]) => [n, { w: e.img.w, h: e.img.h }]));
const layout = buildLayout(sizes);
writeFileSync(join(ROOT, "data", "lot49.layout.json"), JSON.stringify(layout, null, 1));

// Contact sheet of the main sprites (x3) for quick review
const pick = [...reg.entries()].filter(([n, e]) => !n.startsWith("car_rear_") && e.category !== "tiles" && n !== "far_campus" && n !== "sky_gradient");
const parked = [...reg.entries()].filter(([n]) => n.startsWith("car_rear_"));
const CW = 640;
let cx = 4, cy = 4, row = 0;
const pos = [];
for (const [n, e] of pick) {
  if (cx + e.img.w + 4 > CW) { cx = 4; cy += row + 6; row = 0; }
  pos.push([e.img, cx, cy]); cx += e.img.w + 6; row = Math.max(row, e.img.h);
}
cy += row + 8; cx = 4; row = 0;
for (const [, e] of parked) {
  if (cx + e.img.w + 4 > CW) { cx = 4; cy += row + 4; row = 0; }
  pos.push([e.img, cx, cy]); cx += e.img.w + 4; row = Math.max(row, e.img.h);
}
cy += row + 8; cx = 4;
for (const [, e] of [...reg.entries()].filter(([, e]) => e.category === "tiles")) { pos.push([e.img, cx, cy]); cx += e.img.w + 4; }
const contact = new Img(CW, cy + 24);
contact.rect(0, 0, CW, contact.h, PAL.sky4);
pos.forEach(([img, px, py]) => contact.blit(img, px, py));
contact.scale(2).save(join(ROOT, "concept", "contact-sheet@2x.png"));

console.log(`${reg.size} sprites, atlas ${ATLAS_W}x${atlasH} (${Object.keys(frames).length} frames)`);
console.log(`stalls: ${layout.stalls.length}, occupied: ${layout.stalls.filter((s) => s.occupied).length}, validation:`, layout.validation);

// ---------------------------------------------------------------- world overview map (lot layer only)
{
  const { text3 } = await import("./font.mjs");
  const Wd = layout.world, Yy = Wd.y;
  const top = 20, oy = top - Yy.sidewalkTop; // shift so the sidewalk starts at y=top
  const map = new Img(Wd.width, top + (Yy.aisleBottom - Yy.sidewalkTop) + 22);
  map.rect(0, 0, map.w, map.h, PAL.cloud2);
  const zc = { crowded: PAL.red2, middle: PAL.yellow2, rare: PAL.plum2, exceptional: PAL.teal2, final: PAL.green2 };
  for (const z of layout.zones) {
    map.rect(z.startX, 2, z.endX - z.startX, 14, zc[z.id]);
    text3(map, z.id.toUpperCase(), z.startX + 4, 6, PAL.ink);
  }
  const tile = (n) => reg.get(n).img;
  for (let x = 0; x < Wd.width; x += 16) {
    map.blit(tile("sidewalk"), x, Yy.sidewalkTop + oy).blit(tile("curb_back"), x, Yy.curbBackTop + oy);
    for (let y = Yy.stallTop; y < Yy.aisleBottom; y += 16) map.blit(tile("asphalt_0"), x, y + oy);
  }
  for (const s of layout.stalls) {
    map.blit(tile("stall_line").crop(0, 0, 2, 16), s.x, s.y + oy).blit(tile("stall_line").crop(0, 0, 2, 16), s.x, s.y + 16 + oy);
    if (s.kind === "accessible") map.blit(tile("access_hatch"), s.x + 8, s.y + 14 + oy);
    if (s.car) { const c = tile(`car_rear_${s.car.model}_${s.car.paint}`); map.blit(c, Math.round(s.cx - c.w / 2), Yy.parkedCarBottom - c.h + oy); }
  }
  for (let sc = 0; sc <= 700; sc += 100) {
    const x = Math.round(layout.world.route.startX + (sc / 700) * (layout.world.route.endX - layout.world.route.startX));
    map.vline(x, Yy.aisleTop + oy, Yy.aisleBottom - Yy.aisleTop + 4, PAL.orange1);
    text3(map, `${sc} PTS`, x + 2, map.h - 12, PAL.ink);
  }
  map.save(join(ROOT, "concept", "world-overview.png"));
}
