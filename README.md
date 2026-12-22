# Mavrillion

A daily UTA campus trivia game you play in the browser. You answer seven questions, and every
question has many right answers. **The less obvious your answer, the more points you get**, and
the more points you have, the farther your car gets through the parking lot and the better your
parking spot is at the end.

This is an independent student project. It is not an official UTA service.

**Where it stands:** an early build, aimed at launching on January 4, 2027. It is not online yet,
so you run it on your own computer. It plays one fixed set of sample questions, saves nothing,
and needs no account and no database.

## How to play

- Each game is 7 rounds, with 25 seconds per question.
- Type an answer and press Enter. Small typos are usually forgiven.
- If an answer is not accepted, you can try again until the timer runs out. You can also skip.
- Each accepted answer has a rarity tier:

  | Tier | Points |
  |---|---|
  | Common | 10 |
  | Familiar | 25 |
  | Uncommon | 45 |
  | Rare | 70 |
  | Exceptional | 90 |
  | Mavrillion | 100 |

- A perfect game is 700 points. The tiers are the author's own estimates for now, not data about
  what real players answer.

## Run it on your computer

You need about five minutes and an internet connection. It works on Windows, macOS and Linux.

### 1. Install Node.js

Download the current **LTS** version from [nodejs.org](https://nodejs.org) and run the installer.
You need version 22.18 or newer.

Then open a terminal (**PowerShell** on Windows, **Terminal** on macOS) and check it:

```
node -v
npm -v
```

Both should print a version number. If you get "not found", close the terminal and open a new one.

### 2. Get the code

With [Git](https://git-scm.com/downloads):

```
git clone https://github.com/syeddahiya/claude_mavrillion.git
cd claude_mavrillion
```

Without Git: on the GitHub page, click **Code**, then **Download ZIP**. Unzip it, and in your
terminal go into the unzipped folder with `cd` (for example `cd Downloads/claude_mavrillion-main`).
You are in the right folder if it has a file called `package.json`.

### 3. Install and start

```
npm install
npm run dev
```

`npm install` downloads the libraries and only needs to run once. When `npm run dev` says it is
ready, open **http://localhost:3000** in your browser and press **Play**.

Leave the terminal open while you play. Press `Ctrl+C` in it to stop the game. Next time, you only
need `npm run dev`.

No spoilers: the answers are in the code (`data/challenge.ts`), so don't open that file before
you play.

### If something goes wrong

| Problem | Fix |
|---|---|
| `npm` is "not recognized" or "command not found" | Install Node.js (step 1), then open a new terminal. |
| PowerShell says running scripts is disabled | Use **Command Prompt** instead of PowerShell. |
| `ENOENT ... package.json` | You are in the wrong folder. `cd` into the folder that has `package.json`. |
| Errors about an unsupported Node version | Check `node -v` and install a newer version. |
| Port 3000 is in use | The terminal prints another address, such as `http://localhost:3001`. Open that one. |
| The game is slow or choppy | Add `?quality=low` to the address: `http://localhost:3000/?quality=low` |
| No sound | Click anywhere on the page first (browsers block sound until you do), and check the sound buttons in the game. |

## For developers

Built with Next.js, React, TypeScript, PixiJS and Tailwind CSS. There is one page: the animated
parking lot stays on screen the whole time, and the questions and results appear on top of it.
Answers are checked and scored on the server. The art is drawn by code and the sound is
synthesized in the browser.

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Unit and engine tests |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build |
| `npm start` | Serves the production build (see below) |

There is no linter set up yet.

### Production build

`npm start` needs a secret for signing game sessions. Create a file called `.env.local` in the
project folder containing one line, with your own long random text:

```
ROUND_SECRET=replace-this-with-a-long-random-string
```

Then run `npm run build` and `npm start`. Never commit `.env.local`.

### Developer views

- `http://localhost:3000/?dev` (with `npm run dev`) adds buttons that drive and park the car, and
  shows the frame rate.
- Players only see their own answers after round 7, not the full list of accepted answers. To see
  the lists, add `MAV_DEV_KEY=` followed by at least 16 characters to `.env.local`, restart the
  server, and open the game once with `?devkey=` followed by the same key. Open it with an empty
  `?devkey=` to remove it. This hides answers in the game only; anyone with the code can read them.

### Browser tests

`scripts/smoke.mjs` plays a full game at desktop and phone sizes. It uses Playwright, which is not
installed by default. With a production build and `ROUND_SECRET` set up as above:

```
npm install --no-save playwright
npx playwright install chromium
npm run build
npm start -- -p 3100
```

Then, in a second terminal in the same folder:

```
node scripts/smoke.mjs http://localhost:3100
```

### Database (not used by the game yet)

The first backend step is in place: the database tables (`db/migrations/`) and tools for writing
and publishing daily question files. **You do not need any of this to play.** To work on it, copy
`.env.example` to `.env.local`, set `DATABASE_URL` to a Postgres connection string (the project
uses Supabase), and run `npm run db:migrate`. `npm run content:check` checks question files and
needs no database. To include the database tests in `npm test`, set `TEST_DATABASE_URL` to a
local Postgres; they create a temporary database and drop it.

### More documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Question files and publishing](docs/CONTENT.md)
- [Art direction](docs/3B-ART-DIRECTION.md) and [campus geography](docs/3B-GEOGRAPHY.md)
- [Asset sources and licences](docs/ASSETS.md)
- [Test evidence and presentation limitations](docs/3B-EVIDENCE.md)

## Known limitations

- Nothing is stored on the server, so someone could replay an earlier request to redo a round
  inside its 25 seconds. There is no one-game-per-day limit yet.
- The timer starts when the server sends the question, so a slow connection costs a little time.
- The sample questions and rarity tiers are provisional, and the housing question is unverified.
  The answer lists are not complete.
- An answer that could match two different accepted answers is rejected with a "be more specific"
  message.
- No streaks, stats or daily schedule yet.

## Licence

No licence has been chosen yet, so all rights are reserved. You are welcome to try the game; ask
the owner before reusing the code or art.
