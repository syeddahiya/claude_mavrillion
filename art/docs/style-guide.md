# 2–4, 9, 10. Visual style guide

![Mid-run composition](../concept/composition-midrun@4x.png)

## Mood

Clear Texas daylight on a campus parking lot. The sky is saturated blue and the sun sits upper
left. Greens vary, limestone is warm, glass is cool and reflective, and orange and blue appear as
small accents. Detail comes from material texture (stone coursing, brick bond, curtainwall
mullions, asphalt specks) rather than noise. There are no smooth gradients. Every transition is a
banded or Bayer-dithered step.

## Scale policy

| Decision | Value | Why |
|---|---|---|
| Virtual scene height | **180 px** | Matches the existing renderer's `VIRTUAL_H`. 180 divides 720/1080/1440 exactly, so 16:9 screens get clean integer scales (4x, 6x, 8x) |
| Visible width | Variable, at least 240 px | A 320x180 view on 16:9, wider on ultrawide, narrower on phones |
| Pixel scaling | **Integer only**: `scale = floor(min(deviceH/180, deviceW/240))` in device pixels | Keeps pixels square and crisp. Leftover space is filled with sky above and grass below, never by stretching |
| Tile grid | **16 px**; half tiles (8 px, 4 px) for sidewalk, grass and curb strips | Standard 16-bit grid; a stall is exactly 2x2 tiles |
| World unit | ~12 virtual px per metre | Car 4.6 m = 56 px long, 1.8 m = 23 px wide; stall 2.7 m = 32 px |
| Sampling | Nearest-neighbour everywhere; positions rounded to whole virtual pixels | No blur, no shimmering |
| Rotation | Never rotate pixel sprites at runtime | Turning uses drawn frames (side → 45° → rear) |

## Palette: "Lot 49 Daylight"

![Palette](../concept/palette@4x.png)

The master palette has 87 named colours in `art/data/palette.json`, plus
`lot49-daylight.gpl` for Aseprite or GIMP. Ramps are short (3 to 6 steps) so each sprite uses 6 to
12 colours. Main ramps:

| Ramp | Colours | Use |
|---|---|---|
| Sky | `sky0–4`, `haze0–2`, `cloud0–2`, `sun0–2` | Sky bands, atmospheric distance, clouds |
| Foliage | `leaf0–5`, `bloom0–2`, `bark0–2`, `grass0–2` | Trees, shrubs, crape myrtle blooms |
| Limestone | `stone0–3` | SEIR base and block, sign base, trim |
| Glass and aluminum | `glass0–4`, `alu0–2` | Curtainwalls, car windows, posts |
| Brick, concrete, asphalt | `brick0–2`, `conc0–3`, `asph0–3`, `paint`, `paintY` | Buildings, curbs, lot surface, markings |
| Campus accents | `blue0–2`, `orange0–2` | Lamp banners, signage, title, UI. **Orange is reserved for the player car among vehicles** |
| Car paints | red, green, yellow, teal, black, white, silver (+ blue) | Parked cars |
| Line | `outline #1b1d2a`, `ink #2c3247` | Sprite outlines (near-black, never pure black) |

## Lighting rules

- One light: the sun, upper left. Highlights go on top and left edges. Shade and cast shadows fall
  down and right.
- Shadows are `outline` at about 35% alpha, drawn as flat ellipses or 1 px bands under objects.
- Sprites get a 1 px `outline` silhouette. Foliage uses a dark-green outline instead. Mid-ground
  buildings use the softer `ink`.
- Atmospheric depth: the far skyline uses only haze colours, mid-ground buildings use full colour
  with `ink` outlines, and the lot uses full contrast.

## 3. Perspective recommendation

| Option | Horizontal journey | Readable buildings | Car sprites | Parking animation | Verdict |
|---|---|---|---|---|---|
| Straight side-on | Excellent | Excellent (facades) | Easy, 1 view | Weak: stalls can't be seen, so parking reads as "stop" | Too flat for the finale |
| **Elevated side-on / three-quarter orthographic (oblique)** | Excellent | Excellent | 3 views (side, 45°, rear) | Strong: nose-in stalls are visible and the car turns into one | **Recommended** |
| Top-down with visible facades | Fair | Poor (roofs dominate) | Needs 8 directions | Strong | Fights the horizontal parallax and hides SEIR |

**Rules for the chosen oblique view:**

- The x axis is true horizontal. Depth (toward the buildings) is drawn straight up the screen and
  heavily compressed. Building facades face the camera head-on.
- Stall lines are therefore vertical on screen and stall rows are horizontal bands.
- Parked cars are nose-in, so we see their **rear** plus a 2 to 3 px sliver of roof.
- The moving player car is in the aisle, seen from the **side** with a 1 to 2 px roof sliver.
- Turning uses one **45°** frame derived from the same footprint: the 56 px side foreshortens to
  about 40 px and the 23 px rear to about 16 px.
- There is no vanishing point anywhere. Nothing may be drawn in one- or two-point perspective.

## 4. Concept composition

The screenshots in `art/concept/` are rendered by the standalone preview from the real assets and
layout data:

- `composition-midrun@4x.png`: mid-run, car driving through the middle zone
- `composition-final@4x.png`: perfect run parked in the final row, with SEIR across the bridge
- `parking-turn-frame.png` and `parking-final-state.png`: the turn frame and the final parked state
- `preview-mobile-portrait.png`: iPhone-sized portrait viewport
- `world-overview.png`: the whole lot layer at 1x with zones and score ticks
- `contact-sheet@2x.png`: every sprite

Vertical composition (virtual px, top to bottom):

```
  0 ─ sky (dithered bands), sun fixed upper-left, drifting clouds
 ~50 ─ far campus skyline (haze)               parallax 0.15
 ~97 ─ mid landmarks: garage, lab, hall, bridge, SEIR     0.45
 ~98 ─ treeline: oaks, elms, crape myrtles      0.75
  96 ─ back sidewalk (lamps, signs, pedestrians) 1.0
 104 ─ curb
 108 ─ stall row (32 px; parked cars bottom at 137)       1.0
 140 ─ drive aisle (player tyres at 165)        1.0
 172 ─ front curb, grass, sparse foreground shrubs        1.25
 180 ─ (taller screens: more grass below, more sky above)
```

## 9. UI art direction

Goal: compact retro "dashboard sticker" panels over a scene that stays visible. These are not big
white cards.

| Element | Direction |
|---|---|
| Title | `ui_title.png` (MAVRILLION in our bitmap font, orange ramp, navy drop shadow). Show it at 2x or 3x on the intro overlay only |
| Panels | `ui_panel_9s.png`: translucent navy (about 90%), 2 px cream border, 1 px near-black outline, orange corner studs. Use CSS `border-image` with 8 px slices and `image-rendering: pixelated` |
| Question panel | One compact panel: round dots, the prompt (two lines max on mobile), then input + submit. On mobile it docks to the bottom over the grass band; on desktop it floats bottom-centre, max width about 560 px. At least 40% of the scene must stay visible |
| Typography | Headings and labels: [Pixelify Sans](https://fontsource.org/fonts/pixelify-sans/about) (SIL Open Font License; verify the license file when installing). Load it with `next/font` so it is self-hosted with no runtime request. The question text and input use a highly legible system sans at 16 px or more (16 px also prevents iOS zoom on focus). The timer and score use tabular digits |
| Input | Cream field, 2 px navy border, 3 px pale-yellow focus ring. Native HTML `<input>` (never drawn in canvas) |
| Timer | A 6 px segmented bar under the prompt. It is cream while time remains, turns orange under 10 s, and red-pulses under 5 s. Pulses are disabled with reduced motion. The numeric seconds sit beside it |
| Rarity feedback | Badges `ui_badge_*.png`: Common grey, Familiar green, Uncommon blue, Rare plum, Exceptional gold, Mavrillion orange with sparkles. The reveal is a stepped pop (1 → 1.25 → 1 in 3 discrete frames, never smooth scaling) plus the canonical answer and `+points` |
| Score | Small pill top-right, e.g. `245 / 700`, with the same tabular digits |
| Sound and help | `ui_icon_sound/mute/music/help.png` in 32 px or larger hit targets with `aria-label`s. Separate music and effects toggles |
| Results | Same panel style, scrollable list of seven rows (badge + answer + points), the parked car still visible above it |
| Buttons | `ui_button_9s.png` style: orange fill, darker 4 px bottom edge that compresses on press |

Originality: the parking-lot journey, palette, bitmap font, badges and panels are our own. Nothing
was traced or copied from Krillion or any other game's interface or assets.

## 10. Audio direction (plan only; implementation waits for the integration milestone)

| Cue | Direction |
|---|---|
| Music loop | Bright, relaxed retro campus daytime loop, 90–105 BPM, square/triangle leads plus soft noise percussion, 60–90 s seamless loop, low in the mix |
| Game start | Short rising 3-note arpeggio + engine start |
| Accepted answer | Two-note "ding" whose pitch rises with tier (6 tiers = 6 pitches) |
| Incorrect | Soft low "bonk" with no harsh buzzer, since players retry |
| Rare reveal (Rare and above) | Sparkle arpeggio layered on the accept sound; Mavrillion tier gets a short fanfare |
| Acceleration | Engine loop whose pitch follows car speed (one sample, playback-rate modulation) |
| Parking | Brake squeak + tyre roll + handbrake click |
| Final results | 2–3 s jingle |

- **Sourcing:** compose originals (for example in a chiptune tracker) and generate effects with a
  procedural sfx tool, or license packs whose terms allow web-game use. Record the author, tool
  and license per file in `art/assets/audio/LICENSES.md`. Never use music ripped from games.
- **Browser autoplay:** create or resume the `AudioContext` only inside the first user gesture
  (the Start button). Default music to off or low until the player opts in. Keep separate
  persisted music and effects toggles, and use `prefers-reduced-motion` only for visuals, not as
  a mute.
- **Budget:** about 10 short OGG/MP3 effects (under 30 KB each) plus one music loop (under 1 MB),
  loaded after first paint.
