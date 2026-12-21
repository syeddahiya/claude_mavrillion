# Mavrillion (vertical slice)

Daily UTA campus rarity-trivia game. Independent student project; not an official UTA service.
Spec: `Mavrillion_Specification_v1.0.md` (project files).

This slice has one sample question: 25s timer, text input, accepted-answer matching with aliases,
rarity scoring, and an automatically driving car in a persistent PixiJS parking-lot scene.

## Run

```
npm install
npm run dev        # http://localhost:3000
npm test           # Vitest
npm run typecheck
```

In production set `ROUND_SECRET` (any long random string) to sign round tokens. In dev a fixed
fallback is used.

## Structure

- `components/PixiScene.tsx`: mounts the Pixi scene once; never inside conditional UI.
- `components/Game.tsx`: state machine (`intro → question → reveal → done`) and overlays.
- `lib/scene/`: placeholder original pixel art drawn in code, parallax layers, car and parking.
- `lib/game/`: normalization/fuzzy matching, tier scoring, signed round tokens, submission logic.
- `app/api/start`, `app/api/answer`: server-side deadline and scoring. The accepted-answer list
  lives in `data/sampleQuestion.ts` (`server-only`) and is never sent to the client.

## Known slice limitations

Tiers and sample answers are placeholders. No database, sessions, one-run-per-day, rate limits,
audio, stats or share. A signed token can be replayed within its window (no server state yet).
Ambiguous fuzzy matches are rejected rather than confirmed with the player.
