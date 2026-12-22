# Milestone 3B: art direction and style guide

Status: Stage A visual proof plus Stage B representative round. Awaiting visual approval before Stage C.

## Direction

High-resolution, stylized cinematic 2D. A warm late-afternoon Texas campus seen from a low
crane shot over Lot 49: the player's orange hatchback drives east along the aisle, SEIR and the
pedestrian bridge rise behind the far stalls, and campus life moves in the middle distance.
The pixel-art direction of Milestone 3 (PR 4) is abandoned: no nearest-neighbour sampling, no
integer scaling, no tile grid.

Reference qualities (not copied): illustrated travel-poster depth, soft painterly gradients,
clean readable silhouettes, warm key light with cool shadows, atmospheric haze on distance.

## How the art is made

All art is **code-authored illustration**. Canvas 2D painters in `lib/scene/art/` draw each
element with gradients, soft shadows, foliage clusters and speckle textures, and the scene bakes
them once into Pixi textures at a resolution matched to the screen ("bake scale"). Sprites are
sized in world units, so a re-bake on resize changes sharpness, not layout.

This is a deliberate trade-off: the environment has no image-generation or painting tools, so
production-painted art was not possible here. The code-authored set is consistent and sharp at
any resolution, but it is not hand-painted art. See "Replacing art" below.

## One projection

| Item | Value |
|---|---|
| World band | 1000 units tall (`VIRTUAL_H`), extra sky added above on portrait screens |
| Scale | 39 units = 1 m (`UNITS_PER_METRE`); a 4.6 m car is 180 units long |
| Lot | orthographic, 20° pitch: heights ×0.94, ground depth ×0.34 |
| Far field | perspective parallax `p`; ground y = 499 + 119·p; heights p·39·0.94 per metre |
| Bridge | spans depth with per-vertex parallax p = 15/(15 + d), redrawn as the camera moves |
| Sun | from the south-west behind the viewer, (−0.5, −0.42, 0.76); shadows fall up and right |

Parallax factors: clouds .04, far campus .12, far trees .2, landmarks .3, Mitchell St .42,
pond and lawn .62, lot 1, foreground tufts 1.22.

Camera: view scale = min(H/1000, W/720). The car is about 10.7% of a 1280 px desktop width
(measured: 137 px), inside the 8–12% target. On a 390 px phone it is 103 px wide.

## Palette

| Role | Colour |
|---|---|
| Player car | `#df7236` (UTA-adjacent orange, not a brand mark) |
| Buttons | `#b9501a` (4.97:1 with white text), hover `#a84714` |
| UI ink | `#fffdf6` on a dark halo `rgb(7,17,36)` |
| Accent | `#ffbf5a` |
| Rarity tiers | common `#dfe6ea`, familiar `#a6e394`, uncommon `#7fd8ef`, rare `#a4adff`, exceptional `#dba1ff`, mavrillion `#ffd25e` (animated gold) |
| Parked cars | 11 muted paints (greys, silver, navy, sage, burgundy, sand, white) so the player car stays the most saturated object in the lot |

## Elements

- **Cars**: five 3D extruded-profile models (sedan, coupe, hatch, SUV, pickup) rendered at any
  yaw with back-face culling. The player uses hatch frames from 0° to 90° in 10 steps, with brake
  variants, rotating wheels when side-on, and tail and turn-signal glows.
- **Landmarks**: SEIR (classroom wing, five-storey glass Great Hall with portico columns, lab
  wing with fins and louvres on a limestone base), the Life Science Building with its two-storey
  glass link, the Central Library with the Library Mall and flags, the University Center, a
  residence hall, the Maverick Activities Center (gym), the arena, and a far campus skyline.
- **Lot**: asphalt texture, stall lines, wheel stops, arrows, islands with trees and dappled
  shade, lamps, signs with our own lettering (no UTA marks), curbs, sidewalks, lawn verge.
- **Life**: students walking (6-frame cycles), cyclists, ducks and turtles on the pond, birds,
  butterflies, a squirrel, Mitchell Street traffic with a campus shuttle bus, sunlit pollen motes
  and drifting leaves, cloud drift, tree sway. Audio ambience adds a breeze, doves and a distant
  cicada chorus to the birdsong and water.
- **Sky**: a clear, saturated afternoon sky with a visible sun and soft rays in the upper left.
  The sky is fixed to the screen; clouds drift and everything below moves with the car.
- **Trees**: layered crowns with self-shadowed leaf clusters, broken leafy outlines and fine leaf
  texture; cedar elms have irregular vase-shaped crowns instead of a single ball.
- **Mascot "Dash"**: an original buckskin horse with a dark mane, blue neckerchief with orange
  trim and cream socks. A small rig (body, neck/head, tail, four legs, eyelid) gives idle,
  trot, gallop and rear poses with breathing, blinking and tail swish. It is not Blaze or any
  UTA mascot.

## Motion rules

- 0–700 points map to 0–700 game metres; 1 game metre = 35 world units. 100 points move the car
  10× as far as 10 points (measured 350 vs 3500 units).
- Drive time = min(5.2, 0.55 + 1.05·√(d/350)) s with a quintic ease: short hops feel quick, long
  drives feel long without dragging.
- The camera follows with exponential smoothing and a lead of 30% of the width (20% on narrow
  screens), so the car never leaves the frame.
- Parking: signal, a cubic turn that squares the car before the stall line, then a straight
  pull-in. Tested for every score 0–700 not to cross a neighbouring stall.
- Reduced motion: no shake, no sway, no pop animations, mascot holds still.

## Lighting and effects

Restrained: a sun bloom, soft drop shadows, dappled tree shade, a water displacement filter on
the pond (high quality only), golden rays and a flash pulse for the 100-point celebration.
Low-quality mode drops the displacement filter and reduces particles.

## UI

Two faces. Atkinson Hyperlegible (SIL OFL, designed for low-vision readability) carries the
question prompt, the typed answer, hints, the reward line and other longer text. Everything else
keeps the arcade-instrument style the user referenced: a pixel monospace face
(VT323, SIL OFL), with uppercase letter-spaced labels ("DISTANCE", "SCORE", "ROUND 2 OF 7", shown once, in the HUD), large
coloured readouts (distance in cyan, score in gold), square round pips, a big spaced tier word
with a tier-coloured glow, the answer in quotes, "+70 PTS · drive 70m", and a short tier line.
Copy is our own. Floating text over the scene; only the readouts, small labels and input have
backing. Each label gets a dense dark halo (WCAG treats a
wide halo as the text's background); 10–12 px labels sit on a small translucent plate. Measured
contrast is in `docs/3B-EVIDENCE.md`.

## Replacing art (external asset-generation spec)

If painted production art is commissioned later, these are the slots to fill. Each painter in
`lib/scene/art/` returns `{canvas, w, h, ax, ay}` in world units; a replacement image only needs
the same size and anchor.

| Asset | Size (world units) | Anchor | Notes |
|---|---|---|---|
| Sky | full width × 1000 | top-left | vertical gradient, tileable horizontally |
| SEIR | 1420 × ~420 | bottom-left | sun from the south-west, limestone base, glass Great Hall |
| Life Science Building | ~900 × ~300 | bottom-left | brick, two-storey glass link to SEIR |
| Residence hall | ~800 × ~320 | bottom-left | four to five storeys, brick and stucco |
| Arena | ~1100 × ~260 | bottom-left | low dome, distant haze |
| Cars | 180 × 76 footprint, 10 yaw frames for the player | centre of footprint | three-quarter top view at 20° pitch |
| Trees | oak ~260 tall, elm ~300, crape ~170 | trunk base | lit from the upper left |
| Mascot parts | body, neck/head, tail, near and far leg, eyelid | joints listed in `RIG` | 2× bake for celebrations |

Deliver PNG or WebP at 2× the world size (for a 2× bake scale) with straight alpha.

## Vegetation, sky and ambience (refinement pass)

- **Tree kinds:** live oak (wide, low crown), cedar elm (tall, open), Shumard red oak (oval crown
  with a few rust leaves), crape myrtle and redbud (multi-stem ornamentals with pink and magenta
  blossom) and yaupon holly (small, dark, red berries). Island shadows are sized to each crown.
- **Ground:** islands carry groundcover, small seasonal flowers and fallen leaves; a few leaves
  lie on the back sidewalk. Foreground grass and shrubs ripple in slow travelling gusts.
- **Sky:** the sky, sun and bloom are fixed to the camera. Clouds mix high wispy cirrus, large
  cumulus and small puffs, each drifting at its own slow speed with light parallax.
- **Pond:** duck wakes plus sun glints that twinkle on independent short cycles.
- **Reward copy:** tiers are curated in advance for each question, so the reward lines describe
  the tier and the drive and never claim what other players said. The title says so too.
