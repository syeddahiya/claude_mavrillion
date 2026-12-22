# Mavrillion (Milestone 3B: cinematic presentation, Stages A and B)

Daily UTA campus rarity-trivia game. Independent student project; not an official UTA service.
Spec: `Mavrillion_Specification_v1.0.md` (project files). Architecture: `docs/ARCHITECTURE.md`.
Content sources and provisional-rarity notice: `docs/CONTENT.md`.
Milestone 3B: art direction `docs/3B-ART-DIRECTION.md`, geography `docs/3B-GEOGRAPHY.md`,
asset licences `docs/ASSETS.md`, evidence and limitations `docs/3B-EVIDENCE.md`.

One public page. A PixiJS parking-lot scene is mounted once; every state (intro, question,
reveal, results) is a React overlay on top of it. Seven questions, 25 s each, server-validated
answers, rarity scoring to a maximum of 700, a car that drives by score and parks in a free slot.

## Run and test locally

```
npm install
npm run dev            # http://localhost:3000
npm test               # Vitest (unit + engine tests)
npm run typecheck
npm run build          # production build
# Browser smoke test (plays all 7 rounds at desktop and mobile sizes, ~70 s, uses real 25 s timeout once):
ROUND_SECRET=any-long-string PORT=3100 npm start &     # after npm run build
node scripts/smoke.mjs http://localhost:3100            # needs Playwright's Chromium
# Presentation evidence (screenshots, sync, 10 vs 100, performance) needs a dev-tools build:
NEXT_PUBLIC_MAV_DEV_TOOLS=1 npm run build && ROUND_SECRET=any-long-string npm start -- -p 3100 &
node scripts/evidence.mjs && python3 scripts/contrast.py docs/evidence/3b-evidence.json
```

Development preview: open `/?dev` in `npm run dev` (or a dev-tools build) for buttons that
drive +10 / +70 / +100 points, park, and show live FPS. It never calls the game API.
`?quality=low` selects the low-performance rendering path.

Production requires `ROUND_SECRET` (long random string) to sign run tokens; dev uses a fixed fallback.

**Answer banks are developer-only.** Players see their own answers and points after round 7,
never the full list of accepted answers. To see the banks, set `MAV_DEV_KEY` (16+ characters)
on the server and open the page once with `?devkey=<the same key>`; the key is stored in that
browser and stripped from the address bar. With `MAV_DEV_KEY` unset, nobody can see them.
`?devkey=` with an empty value removes the stored key. Note: this only hides answers in the
game. The answer data itself lives in `data/challenge.ts`, so anyone who can read this
repository can still see them.
There is no ESLint config in this repo yet, so there is no lint script.

## Database (step 1 of the backend)

Tables are in `db/migrations/`; question files and publishing are described in `docs/CONTENT.md`.
The game itself does not use the database yet. Needs Node 22.18 or newer.

```
cp .env.example .env.local   # then set DATABASE_URL (Supabase transaction pooler string)
npm run db:migrate           # create or update the tables
TEST_DATABASE_URL=postgres://... npm test   # also runs the database tests (skipped otherwise)
```

The database tests create a temporary database and drop it, so point them at a local Postgres.

## Known limitations

- **Stateless server, replayable tokens.** Run state lives in an HMAC-signed token. Nothing is
  stored, so a client can replay an earlier token (e.g. re-answer a round within its original
  25 s window, or re-open a finished run's results). Deadlines bound each replay window; there is
  no persistent anti-replay, no cross-instance rate limiting and no one-run-per-day enforcement.
  Those belong to the backend milestone.
- **Clock starts on the server response**, so network latency to the player is lost time (typically
  tens of ms). The countdown corrects for half the round-trip.
- Rarity tiers are provisional judgment calls (see `docs/CONTENT.md`); Q6 (housing) is unverified.
- Timeout path covered by the smoke test on desktop only (25 s real wait). Presentation limitations: `docs/3B-EVIDENCE.md`.
- Ambiguous fuzzy matches are rejected with a "be more specific" message, not confirmed with the player.
- No percentile, streaks, stats or daily scheduling (out of scope).
