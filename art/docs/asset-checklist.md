# 5–6. Asset checklist

Status: **✓ proof-of-style** means it exists in this pack (procedural, original, final-quality
*candidate*, not reviewed by a professional artist). **○ needed** means it is still to be made.
Anchors are normalised (`0.5,1` = bottom-centre). Full per-file data is in
`art/assets/manifest.json`, and every sprite is in the atlas `art/assets/atlas/lot49.json`.

## Vehicles

| File(s) | Size | Anchor | Frames | Usage | Status |
|---|---|---|---|---|---|
| `vehicles/player_side_{0..3}.png` | 56x22 | 0.5,1 | 4 (wheel cycle) | Player driving right; anim `player_drive` | ✓ |
| `vehicles/player_side_brake.png` | 56x22 | 0.5,1 | 1 | Braking / stopped | ✓ |
| `vehicles/player_turn{,_brake}.png` | 58x28 | 0.5,1 | 2 | 45° turn into stall | ✓ |
| `vehicles/player_rear{,_brake}.png` | 23x18 | 0.5,1 | 2 | Parked nose-in / settling | ✓ |
| `vehicles/car_shadow_{side,rear}.png` | 54x5, 26x4 | 0.5,0.5 | 1 | Ground shadows (35% alpha) | ✓ |
| `vehicles/wheel_{0..3}.png` | 9x9 | 0.5,0.5 | 4 | Optional separate wheels | ✓ |
| `vehicles/parked/car_rear_{sedan,hatch,suv,pickup,van}_{red,blue,silver,white,black,green,yellow,teal}.png` | 23–26 x 17–24 | 0.5,1 | 40 sprites | Parked cars (5 models × 8 paints; never orange) | ✓ |
| Player reverse / 135° frame | ~58x28 | 0.5,1 | 1 | Only if a stall behind the car must ever be used | ○ optional |
| Player headlight / dust puff on pull-away | ~8x6 | — | 3 | Polish | ○ needed |

## Architecture and backgrounds

| File | Size | Anchor | Layer | Status |
|---|---|---|---|---|
| `buildings/seir.png` | 208x86 | 0.5,1 | mid 0.45 | ✓ SEIR-inspired: limestone block, curtainwall, tall-column portico, four-level Great Hall |
| `buildings/bridge.png` | 200x40 | 0.5,1 | mid | ✓ interpretive Mitchell Street bridge (verify against photos) |
| `buildings/brick_hall.png` | 148x66 | 0.5,1 | mid | ✓ generic brick academic hall |
| `buildings/garage.png` | 164x62 | 0.5,1 | mid | ✓ parking garage with stair tower |
| `buildings/lab_block.png` | 120x58 | 0.5,1 | mid | ✓ glass/concrete lab with orange fins |
| `buildings/far_campus.png` | 384x46 | 0,0 | far 0.15 | ✓ seamless haze skyline |
| Additional recognisable landmark(s) near Lot 49 | ~160x80 | 0.5,1 | mid | ○ needed after photo reference |
| Mid-ground variants (2–3) to reduce repetition of `lab_block` | ~120x60 | 0.5,1 | mid | ○ needed |

## Vegetation, props and signage

| File | Size | Anchor | Status |
|---|---|---|---|
| `vegetation/tree_live_oak.png` | 72x50 | 0.5,1 | ✓ |
| `vegetation/tree_elm.png` | 44x60 | 0.5,1 | ✓ |
| `vegetation/tree_crape.png` | 30x34 | 0.5,1 | ✓ (pink blooms) |
| `vegetation/shrub.png` | 24x12 | 0.5,1 | ✓ |
| `props/lamp_post.png` | 16x60 | 0.44,1 | ✓ LED head + orange banner |
| `props/sign_lot49.png` | 60x38 | 0.5,1 | ✓ entrance monument |
| `props/sign_p.png`, `sign_student.png`, `sign_accessible.png` | 14x32, 33x36, 14x32 | 0.5,1 | ✓ |
| `props/wheel_stop.png` | 22x4 | 0.5,1 | ✓ |
| `props/trash_can.png` | 8x12 | 0.5,1 | ✓ |
| `props/student_{0..3}_{0,1}.png` | 9x18 | 0.5,1 | ✓ 4 pedestrians × 2-frame walk |
| Tree variants (2 more per species, flipped or reseeded) | — | 0.5,1 | ○ needed (regenerate with new seeds) |
| Bike rack, bench, emergency call box, pay station | ~16x16 | 0.5,1 | ○ nice to have |
| Final-spot celebration sparkle / confetti | 8x8 | 0.5,0.5 | ○ needed |

## Sky and ground tiles

| File | Size | Status |
|---|---|---|
| `sky/sky_gradient.png` | 16x100, tiles horizontally | ✓ Bayer-dithered bands |
| `sky/sun.png` | 28x28 | ✓ |
| `sky/cloud_{l,m,s}.png` | 64x20, 44x15, 28x10 | ✓ |
| `tiles/asphalt_{0,1,2}.png` | 16x16 | ✓ plain, crack, oil stain |
| `tiles/stall_line.png` | 16x16 | ✓ worn 2 px line on the left edge |
| `tiles/aisle_arrow.png` | 32x16 | ✓ |
| `tiles/access_hatch.png` | 16x16 | ✓ |
| `tiles/sidewalk.png`, `grass.png` | 16x8 | ✓ |
| `tiles/curb_back.png`, `curb_front.png` | 16x4 | ✓ |
| Grass-to-asphalt edge tile, crosswalk tile | 16x16 | ○ needed |

## UI

| File | Size | Notes | Status |
|---|---|---|---|
| `ui/ui_title.png` | 126x22 | Title at 2x or 3x | ✓ |
| `ui/ui_panel_9s.png` | 24x24 | 9-slice, 8 px borders (in atlas `borders`) | ✓ |
| `ui/ui_button_9s.png` | 24x16 | 9-slice, 6 px borders | ✓ |
| `ui/ui_badge_{common,familiar,uncommon,rare,exceptional,mavrillion}.png` | 55x11 | Rarity badges | ✓ |
| `ui/ui_icon_{sound,mute,music,help}.png` | 11x11 | Icons | ✓ |
| Favicon / social share image | 32x32, 1200x630 | ○ needed |
| Timer bar segments | — | CSS recommended | ○ (CSS) |

## Audio

All ○ needed. See the audio plan in `style-guide.md`.

**Totals:** 108 sprites and tiles, a 1024x256 atlas (~20 KB PNG), and 552 KB of loose PNGs
including duplicates for review.
