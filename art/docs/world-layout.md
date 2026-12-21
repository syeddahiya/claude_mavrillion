# 4, 7, 8. Parallax world, parking-lot progression and vehicle animation

![World overview (lot layer only)](../concept/world-overview.png)

## One finite world

- World width **3648 px**. The stall row runs from x = 384 to x = 3456: 96 stalls, 32 px each.
- The score route is linear: `x = 400 + score / 700 × 3040` (stall 1 centre to stall 96 centre),
  which is about **4.34 px per point**. A Common answer (10) moves about 43 px. A Mavrillion
  answer (100) moves about 434 px, over a screen width, so rare answers are visibly bigger.
- The camera follows the car with `camera.x = clamp(car.x − 0.35 × viewW, 0, worldW − viewW)`,
  using exponential smoothing (`1 − e^(−5·dt)`), and is never reset between rounds.
- The world **ends**: past the last stall the aisle becomes a landscaped island (grass, live oak,
  crape myrtle) with SEIR and the bridge framed behind it. Only the far haze strip repeats, and it
  is too distant to read as looping.

## Layers

| Layer | Parallax | Contents | Coordinates |
|---|---|---|---|
| sky | 0 | dithered sky tile (repeated), sun (screen-fixed, upper left) | screen |
| clouds | 0.05 + 3 px/s drift | 3 cloud sizes, wrapped in a band | layer |
| far | 0.15 | `far_campus` haze skyline (seamless 384 px) | layer |
| mid | 0.45 | garage → lab → brick hall → lab → bridge → SEIR | layer |
| treeline | 0.75 | oaks, elms, crape myrtles; none after world x ≈ 3150 to keep SEIR clear | layer |
| lot | 1.0 | sidewalk, curbs, asphalt, stall lines, wheel stops, parked cars, lamps, signs, pedestrians | **world** |
| player | 1.0 | player car + shadow | **world** |
| fore | 1.25 | sparse shrubs on the front grass, never over the aisle | layer |

On screen, `screenX = layerX − camera.x × parallax`. Mid-ground landmarks are positioned by
*when* they should be centred: `layerX = viewW/2 + (carX − 0.35·viewW) × parallax − spriteW/2`.
For example, SEIR is centred when the car is at world x 3470.

Road markings, stall rectangles and parked cars all live on the **lot** layer in the same world
coordinates, so they can never drift apart.

## Progression zones (by score, so they line up with the 0–700 scoring model)

| Zone | Score range | World x | Target occupancy | Achieved (seed 49) | Feel |
|---|---|---|---|---|---|
| Entrance | before 0 | 0–384 | n/a | n/a | "LOT 49" monument sign, student parking + P signs, garage behind |
| Crowded | 0–175 | 400–1160 | 100% minus guaranteed gaps | 17/24 (71%) | packed rows |
| Middle | 175–385 | 1160–2072 | 75% | 16/29 (55%) | gaps opening |
| Rare | 385–560 | 2072–2832 | 35% | 9/23 (39%) | visibly emptier, denser trees |
| Exceptional | 560–665 | 2832–3288 | 20% | 1/15 (7%) | open shaded spaces |
| Final | 665–700 | 3288–3440 | 0% | 0/5 | front row facing SEIR across the bridge |

Occupancy is **seeded and committed as data** (`art/data/lot49.layout.json`). It is identical for
every player of a challenge and never randomised per run. Four accessible stalls (two at the
entrance, two mid-lot) are marked with hatching and signs. They are **never assigned to the
player** and carry no reward.

**Guarantee:** within each zone no more than N unavailable stalls appear in a row (crowded and
middle 3, rare 2, exceptional 1, final 0). The generator then checks every integer score 0–700
and fails the build if any score has no free standard stall. Result for the committed layout: the
chosen stall is at most **119 px (about 27 points)** from the exact score position, and always at
or ahead of the car.

## Data format (`lot49.layout.json`)

```jsonc
{
  "version": 1,
  "world":  { "virtualHeight": 180, "tile": 16, "width": 3648,
              "y": { "sidewalkTop": 96, "stallTop": 108, "stallBottom": 140,
                     "laneWheelY": 165, "parkedCarBottom": 137, ... },
              "stall": { "firstX": 384, "width": 32, "depth": 32, "count": 96 },
              "route": { "startX": 400, "endX": 3440, "maxScore": 700 },
              "camera": { "leadFraction": 0.35 }, "spawnX": 120 },
  "layers": [{ "id": "mid", "parallax": 0.45 }, ...],
  "zones":  [{ "id": "crowded", "scoreFrom": 0, "scoreTo": 175, "startX": 400, "endX": 1160, ... }],
  "stalls": [{ "id": "L49-004", "index": 3, "x": 480, "y": 108, "w": 32, "h": 32, "cx": 496,
               "orientation": "nose-north", "kind": "standard",   // or "accessible"
               "zone": "crowded", "occupied": false,
               "car": null }],                                     // or { "model": "suv", "paint": "teal" }
  "scenery":[{ "layer": "mid", "sprite": "seir", "x": 1567, "y": 11 }, ...],
  "validation": { "maxDistancePx": 118.6, "maxDistancePoints": 27.3 }
}
```

Stall ids are stable (`L49-001` … `L49-096`) so a later daily challenge could vary occupancy per
day while keeping the geometry.

## Recommended stall selection (reference: `art/preview/parking.mjs`)

1. `target = routeX(finalScore)`.
2. Candidates are stalls where `!occupied && kind === "standard"`.
3. Prefer stalls at or ahead of the car (`cx ≥ target − 8`) so the car never reverses.
4. The nearest `cx` wins. On a tie, take the one further along.
5. Fallback if nothing qualifies ahead: the nearest candidate in either direction. This can't
   happen with the committed layout, because the last stall is always free.

The gameplay milestone owns the production version. This file documents the expected behaviour and
can be ported to TypeScript with a Vitest test that runs scores 0–700.

## 8. Vehicle animation (small sprite budget)

| State | Frames | How |
|---|---|---|
| Idle | `player_side_0` | Optional 1 px engine bob every ~0.5 s (recommended; not in the preview; off with reduced motion) |
| Accelerate | `player_side_0..3` | A 1 px lift for 80 ms on pull-away, and the wheel cycle starts slowly |
| Drive | `player_side_0..3` (anim `player_drive`) | Wheel frame = `floor(distanceTravelled / 3.5) mod 4`, tied to distance rather than time, so wheels never slide |
| Brake | `player_side_brake` | Brake lights in the last 20% of each drive tween, with a 1 px settle at the stop |
| Turn into stall | `player_turn_brake` | Stop about 16 px before the stall centre, then move up and right through the 45° frame (0.5 s, ease-out) |
| Park | `player_rear_brake` | Glide straight up into the stall (0.7 s, ease-out) to `y = 137`, the same baseline as parked cars |
| Parked | `player_rear` | Brake lights off after 0.35 s |

Easing is ease-in-out cubic for drives, with duration `0.55 s + distance/230 px` (max 2.8 s), so
Mavrillion answers both travel further and look faster. Everything is driven by
`ticker.deltaMS` (clamped to 100 ms), so the result is independent of frame rate.

**No overlap:** the widest car sprite is 26 px in a 32 px stall, leaving at least 3 px of
clearance per side. The player's rear sprite (23 px) is centred on the stall `cx`, and the
generator fails if the stall width is ever below widest car + 4. During the turn the player is in
the aisle, in front of the row (larger y), so drawing it on top is the correct depth. In the final
state it occupies only its own stall. The preview checks 0, 340 and 700-point runs and confirms
each ends with `car.x === stall.cx`, `y === 137`, and a free standard stall.
