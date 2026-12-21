# 1. Research summary

Researched 21 Dec 2026. Each claim below is marked **Confirmed** (stated by a cited source), or
**Interpretation** (an art decision or a plausible but unverified assumption). The game is a
stylized interpretation of Lot 49, not a geographic simulation.

## Campus and Lot 49

| Topic | Finding | Status | Source |
|---|---|---|---|
| Lot 49 address | 1101 S. Cooper St. | Confirmed | [UTA PATS lot addresses](https://www.uta.edu/campus-ops/pats/parking/parking-lot-addresses) |
| Lot 49 location | South end of campus, across the Mitchell Street bridge from SEIR; used as free event parking | Confirmed | [UTA Biology open house](https://www.uta.edu/academics/schools-colleges/science/departments/biology/events/grad-program-open-house) |
| Nearby lots | Lots 50S/50N/51/52/53 appear alongside 49 on the visitor map; exact adjacency could not be read from the PDF text | Unverified | [Visitor Parking Map 2026 (PDF)](https://www.uta.edu/pats/maps/Visitor-Parking-Map---2026.pdf) |
| Lot 49 stall layout, row direction, lighting fixtures, signage style | Not found in any public text source | Interpretation | — |
| Mitchell Street bridge appearance | No source with a usable description or photo was reviewed | Interpretation | — |
| Cooper Street bridges | UTA renovated the north and south bridges over Cooper St. to create "an iconic welcome"; the page has no visual detail | Confirmed (existence only) | [UTA strategic plan: Cooper bridges](https://uta.edu/administration/president/strategic-plan/finance-infrastructure/cooper-bridges) |
| [uta.edu/maps](https://www.uta.edu/maps) | Interactive map; could not be read by the research tooling | Not reviewed | — |

## SEIR (Science and Engineering Innovation and Research building)

| Topic | Finding | Status | Source |
|---|---|---|---|
| Address | 655 W. Mitchell St. | Confirmed | [UTA SEIR page](https://www.uta.edu/research/centers/seir-building) |
| Exterior | Glass and aluminum curtainwall set on a local limestone base | Confirmed | [Carbonado: UTA SEIR](https://www.carbonado.design/projects/uta-seir) |
| Structure | Exposed concrete; Great Hall and exterior portico use 24 in. concrete columns about 48 ft tall | Confirmed | Carbonado |
| Great Hall | Large interior curtainwall that "displays research across four levels"; glass walls make labs visible ("science on display") | Confirmed | Carbonado, UTA SEIR page |
| Site | On Arlington Walk, the north-south pedestrian spine, built on a former parking lot | Confirmed | Carbonado |
| Overall massing, colour of stone, roofline, number of floors seen from Lot 49 | Not described in the sources reviewed | Interpretation | — |

How the sprite uses this: a tall limestone block, a glass-and-aluminum curtainwall block on a
stone base, and a portico of very tall, thin concrete columns in front of a four-level glazed
Great Hall with tiny people visible inside. The arrangement and proportions are invented.

## Colour and branding

| Topic | Finding | Status | Source |
|---|---|---|---|
| UTA primary colours | UTA Blue `#0064B1`, UTA Orange `#F58025`; orange is for accents, not text | Confirmed | [UTA colour standards](https://www.uta.edu/administration/mme/brand-standards/logo-design-identity/color-standards) |
| Use in Mavrillion | Palette uses its own nearby blue (`#1d5fae`) and orange (`#f07c22`) as accents only. No UTA logo, wordmark, seal or mascot appears anywhere | Interpretation | — |

The spec requires no implied endorsement. The pack has no institutional marks. The only text is
generic signage ("LOT 49", "P", "STUDENT PARKING") drawn with our own bitmap font.

## Vegetation and surroundings

Live oak, cedar elm and crape myrtle were chosen as typical North Texas campus and parking-lot
plantings. **This is an interpretation, not verified on site.** Pedestrians are generic students
with backpacks. No real people are depicted.

## Pixel-art rendering (PixiJS 8.24.0 as installed)

Installed versions (from `node_modules`): `pixi.js` 8.24.0, `next` 16.5.3, `react` 19.3.1.

| Topic | Finding | Source |
|---|---|---|
| Loading and atlases | `Assets.load('sheet.json')` returns a spritesheet; frames via `sheet.textures[name]`; many textures share one `TextureSource` | [Textures guide](https://pixijs.com/8.x/guides/components/textures) |
| Nearest-neighbour | `texture.source.scaleMode` is settable; `TextureSource.defaultOptions` exists (verified in installed `TextureSource.d.ts`) | Textures guide + installed typings |
| Pixel snapping | Renderer exposes `roundPixels` (verified in installed `AbstractRenderer.d.ts`) | Installed typings |
| Spritesheet frame data | Supports per-frame `anchor` and 9-slice `borders` (verified in installed `Spritesheet.d.ts`); our atlas JSON uses both | Installed typings |
| Cleanup | `Assets.unload` for loaded assets; `texture.destroy()` for self-created ones; `texture.source.unload()` frees GPU memory only | Textures guide |
| Performance | Spritesheets reduce texture count; sprites batch up to 16 textures; Graphics are fast when not rebuilt each frame; culling is off by default and helps only when GPU bound; `antialias: false` helps old mobiles | [Performance tips](https://pixijs.com/8.x/guides/concepts/performance-tips) |
| Application / ticker / resize plugin | The existing renderer already uses `resizeTo`, `autoDensity`, `ticker.deltaMS`. The resize-plugin and ticker guide pages were **not re-read** in this pass; recommendations that touch them are marked for verification in the integration milestone | [Application](https://pixijs.com/8.x/guides/components/application), [Ticker](https://pixijs.com/8.x/guides/components/ticker) |

## Recommended next research step (cheap, high value)

The owner is on campus. About 10 phone photos would replace most "Interpretation" rows: the Lot 49
entrance and sign, one stall row, a lamp post, the Mitchell Street bridge, and SEIR from the lot.
Use them only as private references. Do not ship or trace them.
