# 7, 8, 10. Directory structure, rendering and performance plan, integration plan

## Directory structure (this branch)

```
art/
  README.md                 index, how to regenerate and preview, verification log, limitations
  LICENSE-ART.md            authorship and licence of the art pack
  docs/                     research, style guide, world layout, technical plan, asset checklist
  tools/                    generator: raster.mjs (PNG writer), palette.mjs, font.mjs,
                            sprites.mjs, layout.mjs, generate.mjs, serve.mjs
  assets/
    manifest.json           every asset: file, size, anchor, in-atlas flag, usage
    atlas/lot49.png|json    1024x256 PixiJS spritesheet (all sprites, with anchors and 9-slice borders)
    vehicles/ vehicles/parked/ buildings/ vegetation/ props/ sky/ tiles/ ui/   loose PNGs
  data/
    lot49.layout.json       stalls, zones, scenery placement, validation result
    palette.json, lot49-daylight.gpl
  concept/                  composition screenshots, contact sheet, palette swatch, world overview
  preview/                  standalone Canvas2D preview + parking.mjs reference logic
```

Nothing under `app/`, `components/`, `lib/` or `tests/` was touched. `art/` is not imported by
the Next.js app and is not under `public/`, so it does not ship with the game yet.

**Proposed location after integration:** `public/art/atlas/lot49.{png,json}` and
`public/art/tiles/*.png` (served statically). Keep `art/tools`, `art/docs` and `art/concept` out of
`public/`. The layout JSON becomes a typed module (for example `lib/world/lot49.ts`) owned by the
gameplay code, because stall occupancy is game data, not art.

## Rendering plan for PixiJS 8.24

| Topic | Recommendation |
|---|---|
| Sampling | Set `TextureSource.defaultOptions.scaleMode = "nearest"` **before** `Assets.load`. Keep `antialias: false` (already set) |
| Resolution | `resolution: min(devicePixelRatio, 2)`, `autoDensity: true` (already set). Compute the integer world scale in *device* pixels: `s = max(1, floor(min(canvasH·res/180, canvasW·res/240))) / res`, then `world.scale.set(s)` |
| Pixel alignment | `roundPixels: true` on the renderer, **and** round every layer offset in code: `layer.x = Math.round(-camera.x * parallax)`, `sprite.x = Math.round(worldX)` |
| Texture atlas | One `Assets.load("/art/atlas/lot49.json")`. Frames carry `anchor`, so `new Sprite(sheet.textures.seir)` is already bottom-centre anchored. One atlas means the lot, cars and props batch into very few draw calls |
| Repeating ground | For strips (asphalt, sidewalk, curbs, grass), use one `TilingSprite` per strip spanning the world width, built from the **standalone tile PNGs** in `art/assets/tiles/`. Tiling a sub-frame of an atlas is not something we verified in v8, so load repeating tiles as their own textures (`wrapMode: "repeat"`). Stall lines are separate 2 px sprites (or one tiling sprite with a 32 px period) |
| Sky | `TilingSprite` of the 16x100 dithered tile across the viewport, with solid `sky0` above for tall screens |
| Layers | One `Container` per parallax layer under a `world` container; the lot and player share the 1.0 layer. Lot children are created once from the layout JSON |
| Camera | Explicit `camera.x` in world space, clamped to `[0, worldW − viewW]`, smoothed with `1 − exp(−k·dt)`. **This replaces the current approach**, which keeps the car at a fixed screen x and scrolls `% TILE_W` repeating tiles. That approach cannot hold stalls at stable world positions or show the world ending |
| Animation | Tween state lives in plain objects updated in one `app.ticker.add` callback using `ticker.deltaMS` clamped to 100 ms. Wheel frame comes from distance, not time. No `AnimatedSprite` needed (the frame swap is one line), though the atlas defines `animations` if preferred |
| Culling | ~96 stall lines, ~45 cars, ~40 trees and ~30 props are tiny. Skip culling unless profiling shows GPU pressure, then set `cullable = true` on lot children |
| Text | No text inside the canvas. All UI is HTML/CSS over it |
| Preloading | Load the atlas and tiles while the intro overlay is shown. Until they arrive, show only the sky colour (the canvas background), then build the full scene in a single frame. There is no loading route or screen. The atlas PNG is about 20 KB (plus 35 KB of JSON) |
| Memory | The 1024x256 RGBA atlas is about 1 MB of GPU memory. Tile PNGs are negligible. Safe on low-end phones |
| Lifecycle | Keep the current `PixiScene` pattern (single dynamic import, `cancelled` flag for Strict Mode double-mount). Load assets **inside** `createScene` after `app.init`. On `destroy`, call `app.destroy(true, { children: true })`, but do **not** `Assets.unload` the atlas, because a Strict Mode remount would then refetch it; the cache is the desired behaviour |
| Resize | Recompute `s`, `viewW`, vertical offset and camera clamp in the existing `renderer.on("resize")` handler. On portrait screens, position the 180 px band about 30% down the extra space so the bottom UI sits over grass, not over the aisle |
| Reduced motion | Shorter tweens, no cloud drift or pedestrians, no bob, and a snappier camera. The preview implements all of these |

Verified against installed typings: `TextureSource.defaultOptions`, `scaleMode`, renderer
`roundPixels`, `TilingSprite`, and spritesheet `anchor`/`borders`/`animations`. **Not yet run in
PixiJS:** the preview uses Canvas2D to stay independent of the game code. The first integration
step should be a quick check that the atlas loads in Pixi with crisp nearest sampling at 2x, 3x,
4x and 6x.

## Integration plan (Milestone 3B; only after Milestone 2 is reviewed and approved)

1. **Agree the world contract with gameplay.** Map M2's parking-slot model onto `stalls[]`
   (`id, x, y, w, h, orientation, kind, occupied`) and replace `ROUTE_LENGTH = 1400` with the
   route in `world.route`. Port `parking.mjs` to TS with a 0–700 Vitest sweep.
2. **Asset loader.** Copy the atlas and tiles to `public/art/`. Add `lib/scene/assets.ts`
   (`loadLot49Assets()`), set nearest sampling, and load before building layers.
3. **Swap placeholders behind the same interface.** Replace `placeholderArt.ts` functions with
   sprite-based builders one layer at a time (sky → far → mid → treeline → lot → player), keeping
   `SceneController` (`driveTo`, `park`, `reset`, `destroy`) unchanged so React code is untouched.
4. **World coordinates and camera.** Introduce `camera.x` and finite layers. Remove `% TILE_W`
   looping for everything except the far haze strip.
5. **Vehicle states.** Port the frame and tween table from `world-layout.md` into `scene.ts`.
   `park()` takes the stall chosen by game logic (rendering never computes scores or picks by
   itself).
6. **UI skin.** Add CSS tokens (palette subset), `border-image` panels and buttons from the 9-slice
   PNGs, the self-hosted pixel font, rarity badges and icons to the existing overlays. This is
   styling only, with no state changes.
7. **Audio** (separate PR): `AudioContext` unlocked on Start, music and effects toggles.
8. **Verify:** typecheck, tests, production build, and Playwright screenshots at 1280x720 and
   390x844. Confirm a single canvas, no console errors, and crisp pixels at every integer scale.
   Target 60 fps on a mid-range phone.

Constants that change at integration: `VIRTUAL_H` stays 180. `HORIZON_Y` (100) maps to the
sky/sidewalk boundary (96–100). `STALL_Y` (112) becomes `stallTop` 108. `LANE_Y` (150) becomes the
`laneWheelY` 165 tyre line.
