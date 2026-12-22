# Architecture

```
Browser                                   Server (Next.js route handlers) + Postgres
-------                                   ------------------------------------------
<Game> reducer (lib/game/machine.ts)      /api/today       where this browser stands
                                          /api/run/start   start or resume today's run
  INTRO > STARTING_ROUND > QUESTION_ACTIVE /api/run/next    next round (starts its clock)
  > VALIDATING_ANSWER > ANSWER_REVEAL      /api/run/answer  judge answer (retries allowed)
  > VEHICLE_MOVEMENT > (loop) | FINAL_PARKING > RESULTS
                                           /api/run/finish  skip / timeout (0 pts)
<PixiScene> mounted once, outside         /api/run/results breakdown after round 7; answer
                                           banks only with the developer key
conditionals; SceneController API
```

## Key decisions

- **Score authority.** The server returns the cumulative score with every round end; the
  reducer copies it and the scene only receives it (`driveToScore`). Neither React nor Pixi computes scores.
  The tier/points table lives once in `lib/game/config.ts`, imported by client and server.
- **Server-held runs** (`lib/game/run.ts`): the client sends a run id and round number, never a
  score or time. A request about a round that already ended returns the recorded result, so
  retries are safe and a double submit cannot score twice.
- **Resume.** `/api/today` reports the run without starting a clock. A round that expired while
  the player was away is recorded as a timeout. A run belongs to the day it started on.
- **Timer.** The server sets `deadlineAt = roundStart + 25 s` when the round is opened. The client
  clock (`lib/client/deadline.ts`) estimates server time from `serverNow` plus the monotonic
  `performance.now()`, so hidden tabs, throttled timers and slow frames cannot add time.
  Boundary: an answer received at or before `deadlineAt + 1.5 s` (latency grace) is judged;
  later ones expire. A client `timeout` is accepted from 400 ms before the deadline (skew only).
  The server clock is injectable (`Ctx.now`) for tests.
- **Stale callbacks.** Each async event carries the round `key`; the reducer ignores events whose key
  or phase no longer matches. Effects also use cancellation flags. A synchronous `inFlight` ref
  plus the VALIDATING state prevent duplicate submissions.
- **Pixi lifecycle.** `createScene(host, signal)` destroys itself if aborted during `await app.init`
  (React Strict Mode), the ticker callback is removed on destroy, and frame time is clamped to 100 ms.
- **World.** `lib/scene/world.ts` is pure: 0–700 points map to 0–700 game metres, 35 world
  units per metre (route 24,500 units). Stalls are 105 units apart with position, width, kind
  (standard or island), occupancy and shade. Occupancy is a deterministic hash: crowded at the
  entrance, open near the end, every 7th stall always free, islands never occupied. Final stall =
  first free standard stall at or ahead of the earned x plus a minimum turn lead; fallback = a
  synthetic free overflow bay.
- **Answer banks are developer-only.** `/api/run/results` adds `accepted` lists only when the
  `x-mav-dev-key` header matches `MAV_DEV_KEY` (compared as SHA-256 digests in constant time;
  unset or short keys never match). Players get prompts and their own results only.
- **No answer banks for players, even after a run.** Results carry only the player's own
  answers, acceptance, points and tier; never the accepted lists, aliases or the rarity of
  unused answers (`tests/analytics.test.ts`, `scripts/smoke.mjs`). The developer view needs the
  key above; a fuller authenticated developer interface belongs to the backend milestone.
- **Anonymous answer analytics hook** (`lib/game/analytics.ts`). The answer route reports each
  judged answer (question id, round, normalized text, outcome, matched id) to a pluggable sink,
  with no token, run id, IP or user agent. The default sink keeps nothing; a database sink can be
  installed later to find frequent accepted and rejected answers. No public route reads it, and
  a failing sink cannot affect gameplay.
- **Content stays server-side.** Answers are read from the database by server code only. Pre-completion responses never contain answers.

## Database

Supabase Postgres, reached only from server code and scripts through the `postgres` package
(no ORM, no Supabase SDK). Every table has row level security with no policies, so Supabase's
public API exposes nothing. Schema changes are numbered SQL files.

A browser gets a random `mav_guest` cookie (HttpOnly) on its first run; only its hash is stored.
`guest_runs` is unique per browser and Arlington date. Every change to a run happens in a
transaction that locks its row.

## Matching pipeline (`lib/game/normalize.ts`)

trim/lowercase/strip punctuation and diacritics/drop leading article > canonical + aliases >
bounded fuzzy (none under 5 chars, 1 edit to 8, else 2; same first letter and identical digits
required) > ambiguous or unmatched results are rejected. Network failures are separate from "incorrect".

## Presentation layer (Milestone 3B)

```
components/Game.tsx  reducer + effects (timeline: reveal hold, drive, settle, auto-continue)
  ├─ overlays/  Title, Question, Reveal, Results, DevPreview (dev builds only)
  ├─ ui/        Hud, JourneyScale (DOM updated from scene.onTravel, not React state), AudioToggles
  └─ PixiScene  mounts lib/scene/scene.ts once
lib/scene/
  projection.ts  one projection: world band, units per metre, parallax factors, sun
  world.ts       pure stall model and score → distance mapping
  motion.ts      pure drive timing, easing, camera, parking manoeuvre (unit tested)
  scene.ts       SceneController: driveToScore, parkForScore, celebrate, shake, setMode, onTravel
  mascotRig.ts   horse rig and poses
  art/*          Canvas 2D painters baked into textures (no image files)
lib/audio/audio.ts  Web Audio manager: synthesized music, ambience, SFX, mute prefs
```

- **The presentation never computes scores.** The scene receives the server's cumulative
  score and turns it into distance; tiers only select feedback.
- **No answer time is spent on animation.** The server starts a round's clock when the round is
  served, and the client asks for the next round only after the reveal, drive and settle finish.
- **Frame-rate independent.** All motion uses the ticker's delta time (clamped to 100 ms) and
  exponential smoothing with `1 − e^(−k·dt)`.
- **Quality.** High quality (default) adds the pond displacement filter and more particles;
  `?quality=low` selects the fallback. There is no automatic switch yet. The `?dev` panel shows
  live FPS and p95 frame time for measuring on real devices.
- **Bake scale.** Textures are painted at a quantized resolution for the current screen and re-baked
  after a debounced resize.
