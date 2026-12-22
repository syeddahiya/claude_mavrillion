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

Needs Node 22.18 or newer and a Postgres database (Supabase, or a local one).

```
npm install
cp .env.example .env.local   # then set DATABASE_URL (Supabase transaction pooler string)
npm run db:migrate           # create or update the tables
npm run db:demo              # DEVELOPMENT DATABASE ONLY: sample questions for today and 6 more days
npm run dev                  # http://localhost:3000
```

```
npm test                     # unit tests; database tests are skipped without TEST_DATABASE_URL
TEST_DATABASE_URL=postgres://postgres@localhost:5432/postgres npm test   # everything
npm run typecheck
npm run build
# Browser smoke test (desktop and mobile, includes refresh/resume and one real 25 s timeout):
PORT=3100 npm start &                           # after build, with a demo day in the database
node scripts/smoke.mjs http://localhost:3100    # needs Playwright's Chromium
# Presentation evidence (screenshots, sync, performance) needs a dev-tools build:
NEXT_PUBLIC_MAV_DEV_TOOLS=1 npm run build && npm start -- -p 3100 &
node scripts/evidence.mjs && python3 scripts/contrast.py docs/evidence/3b-evidence.json
```

Point `TEST_DATABASE_URL` at a local Postgres: the tests create temporary databases and drop them.
Question files and publishing are described in `docs/CONTENT.md`.

Development preview: open `/?dev` in `npm run dev` (or a dev-tools build) for buttons that
drive +10 / +70 / +100 points, park, and show live FPS. It never calls the game API.
`?quality=low` selects the low-performance rendering path.

**Answer banks are developer-only.** Players see their own answers and points after round 7,
never the full list of accepted answers. To see the banks, set `MAV_DEV_KEY` (16+ characters)
on the server and open the page once with `?devkey=<the same key>`; the key is stored in that
browser and stripped from the address bar. With `MAV_DEV_KEY` unset, nobody can see them.
`?devkey=` with an empty value removes the stored key. Note: this only hides answers in the
game. The sample questions are in `content/example/`, so anyone who can read this repository
can see those. Real question files must not be committed while the repository is public.
There is no ESLint config in this repo yet, so there is no lint script.

## Known limitations

- **One run per browser per day is best effort.** Clearing cookies or using another device gives
  a new run. There is no request rate limit yet (set up at deployment); guesses are capped at 30
  per round.
- **Clock starts on the server response**, so network latency to the player is lost time (typically
  tens of ms). The countdown corrects for half the round-trip.
- Rarity tiers are provisional judgment calls (see `docs/CONTENT.md`); Q6 (housing) is unverified.
- Timeout path covered by the smoke test on desktop only (25 s real wait). Presentation limitations: `docs/3B-EVIDENCE.md`.
- Ambiguous fuzzy matches are rejected with a "be more specific" message, not confirmed with the player.
- No percentile, streaks or stats yet (backend step 3).
