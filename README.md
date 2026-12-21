# Mavrillion (Milestone 2: seven-round core gameplay)

Daily UTA campus rarity-trivia game. Independent student project; not an official UTA service.
Spec: `Mavrillion_Specification_v1.0.md` (project files). Architecture: `docs/ARCHITECTURE.md`.
Content sources and provisional-rarity notice: `docs/CONTENT.md`.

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
```

Production requires `ROUND_SECRET` (long random string) to sign run tokens; dev uses a fixed fallback.
There is no ESLint config in this repo yet, so there is no lint script.

## Known limitations

- **Stateless server, replayable tokens.** Run state lives in an HMAC-signed token. Nothing is
  stored, so a client can replay an earlier token (e.g. re-answer a round within its original
  25 s window, or re-open a finished run's results). Deadlines bound each replay window; there is
  no persistent anti-replay, no cross-instance rate limiting and no one-run-per-day enforcement.
  Those belong to the backend milestone.
- **Clock starts on the server response**, so network latency to the player is lost time (typically
  tens of ms). The countdown corrects for half the round-trip.
- Rarity tiers are provisional judgment calls (see `docs/CONTENT.md`); Q6 (housing) is unverified.
- Placeholder art only. Timeout path covered by the smoke test on desktop only (25 s real wait).
- Ambiguous fuzzy matches are rejected with a "be more specific" message, not confirmed with the player.
- No percentile, streaks, stats, audio or daily scheduling (out of scope for this milestone).
