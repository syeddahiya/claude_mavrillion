# Architecture

```
Browser                                   Server (Next.js route handlers, stateless)
-------                                   ------------------------------------------
<Game> reducer (lib/game/machine.ts)      /api/run/start   new run + round 0
  INTRO > STARTING_ROUND > QUESTION_ACTIVE /api/run/next    next round (starts its clock)
  > VALIDATING_ANSWER > ANSWER_REVEAL      /api/run/answer  judge answer (retries allowed)
  > VEHICLE_MOVEMENT > (loop) | FINAL_PARKING > RESULTS
                                           /api/run/finish  skip / timeout (0 pts)
<PixiScene> mounted once, outside         /api/run/results answer banks, only after round 7
conditionals; SceneController API
```

## Key decisions

- **Score authority.** The server returns the cumulative score with every round end; the
  reducer copies it and the scene only receives it (`driveToScore`). Neither React nor Pixi computes scores.
  The tier/points table lives once in `lib/game/config.ts`, imported by client and server.
- **Stateless signed run token** (`lib/game/run.ts`): `{runId, round index, active round start, results}`
  signed with HMAC-SHA256. Each response returns the next token; a token between rounds cannot
  be answered, so a round cannot award points or advance twice from the same new state. Replay
  limitation documented in README.
- **Timer.** The server sets `deadlineAt = roundStart + 25 s` when the round is served. The client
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
- **World.** `lib/scene/world.ts` is pure: finite route (700 pts = world x 2800), slots with
  position/size/orientation/occupancy, deterministic hash occupancy (crowded start, open end, every
  6th slot always free, last slots always free). Final slot = nearest free slot at or ahead of the
  earned x; fallback = synthetic free overflow bay. The car (36 px) is centred in a 44 px stall.
- **Content stays server-side.** `data/challenge.ts` is `server-only`; the production bundle was
  grep-checked for answer text. Pre-completion responses never contain answers.

## Matching pipeline (`lib/game/normalize.ts`)

trim/lowercase/strip punctuation and diacritics/drop leading article > canonical + aliases >
bounded fuzzy (none under 5 chars, 1 edit to 8, else 2; same first letter and identical digits
required) > ambiguous or unmatched results are rejected. Network failures are separate from "incorrect".
