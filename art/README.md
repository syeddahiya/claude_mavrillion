# Mavrillion art pack: Milestone 3A (technical art direction)

This is an original 16-bit-style art direction and proof-of-style asset pack for the Lot 49 scene.
It is **standalone**: nothing here is imported by the Next.js game yet, and no gameplay or
rendering source file was changed. Integration waits until Milestone 2 is reviewed and approved.

![Final parking with SEIR across the bridge](concept/composition-final@4x.png)

## Deliverables

| # | Deliverable | Where |
|---|---|---|
| 1 | Research summary with sources (confirmed vs interpretation) | [docs/research.md](docs/research.md) |
| 2 | Visual style guide and palette | [docs/style-guide.md](docs/style-guide.md), `data/palette.json`, `data/lot49-daylight.gpl` |
| 3 | Perspective recommendation | [style-guide.md § 3](docs/style-guide.md#3-perspective-recommendation) |
| 4 | Concept composition | `concept/composition-*.png`, `concept/parking-*.png`, `concept/preview-mobile-portrait.png` |
| 5 | Asset checklist (done and still needed) | [docs/asset-checklist.md](docs/asset-checklist.md) |
| 6 | Original proof-of-style assets | `assets/` (108 PNGs) + `assets/atlas/lot49.{png,json}` + `concept/contact-sheet@2x.png` |
| 7 | Directory structure and asset manifest | [docs/technical-plan.md](docs/technical-plan.md), `assets/manifest.json` |
| 8 | Rendering and performance plan (PixiJS 8.24) | [docs/technical-plan.md](docs/technical-plan.md) |
| 9 | Parking-lot world layout | [docs/world-layout.md](docs/world-layout.md), `data/lot49.layout.json`, `concept/world-overview.png` |
| 10 | Integration plan for the existing renderer | [technical-plan.md § Integration](docs/technical-plan.md#integration-plan-milestone-3b-only-after-milestone-2-is-reviewed-and-approved) |
| 11 | Uncertainties and remaining assets | below + asset checklist |
| + | UI and audio direction | [style-guide.md § 9–10](docs/style-guide.md#9-ui-art-direction) |

## Commands

No new dependencies. Node 20+ only.

```bash
node art/tools/generate.mjs     # regenerate every PNG, the atlas, manifest, palette and layout (deterministic)
node art/tools/serve.mjs        # static server → http://localhost:4173/preview/
```

Preview controls: **Sample run** (7 rounds totalling 340), **Perfect 700**, **Zero**, a score
slider, **Park now** and a reduced-motion toggle. URL stills: `?score=340&hud=0`,
`?score=700&parked=1`.

## How the art was made

Image-generation models were **not** used. All art is procedural pixel art written in code
(`tools/sprites.mjs`) on a dependency-free raster and PNG writer (`tools/raster.mjs`), using one
master palette, one light direction and one pixel density. Code-drawn art is consistent and
reproducible, but it is not hand-painted professional artwork. Treat it as a strong style target
and a working placeholder that a pixel artist could refine sprite-by-sprite, using the same sizes,
anchors and names, without touching code.

## Verification performed (21 Dec 2026)

- `node art/tools/generate.mjs` produced 108 sprites and a 1024x256 atlas. The layout validator
  checked all 701 integer scores: every score finds a free standard stall, the worst distance is
  119 px (27 points), stall ids are unique, there are no overlapping stalls, and the stall width
  is at least widest car + 4 px.
- Playwright (bundled Chromium) on the preview:
  - Desktop 1280x720 and 1600x720, and iPhone 13 portrait: rendered, **no console errors**.
  - Full animated runs for 340, 700 and 0 points. Each finished parked at the stall centre
    (`x === stall.cx`, `y === 137`) in a free, standard (non-accessible) stall: L49-049, L49-096
    and L49-004 respectively.
- Images were reviewed visually at 2x to 5x: contact sheet, compositions, turn frame and final state.
- `npm run typecheck` and `npm test` on the repo were unaffected (art files are `.mjs`/`.js`
  outside the TS include and test globs).

**Not verified:** the assets have not been loaded in PixiJS yet (that is integration step 2), and
nothing was tested on physical phones.

## Uncertainties and limitations

- **Geography and look are partly interpretive.** Lot 49's address and its position across the
  Mitchell Street bridge from SEIR are confirmed. Its stall layout, signage style, lighting,
  vegetation species and the bridge's appearance are not. SEIR's massing comes from written
  descriptions (limestone base, glass and aluminum curtainwall, very tall portico columns,
  four-level Great Hall), not photos. A short on-campus photo pass would settle most of this
  (see research.md).
- **Procedural art quality.** Cars, trees and buildings are good placeholders but not final
  professional art. The 45° turn frame is the roughest sprite.
- **Mobile portrait** shows the 180 px band with extra sky and grass. It works, but a
  portrait-specific foreground (extra grass detail and trees) would look richer.
- **Parking precision.** The stall chosen can be up to ~27 points' distance ahead of the exact
  score position in the crowded zone. That is a deliberate trade-off for a dense-looking entrance
  and a car that never reverses.
- **Single development layout.** Occupancy is seeded and fixed. Per-day layouts would just mean
  per-day seeds or data.
- **Still needed:** audio, favicon and share image, more tree and building variants, crosswalk
  and edge tiles, celebration effect (see the checklist).
- **Licence:** the repository has no LICENSE yet. See [LICENSE-ART.md](LICENSE-ART.md).
