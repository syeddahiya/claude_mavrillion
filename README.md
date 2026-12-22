# Mavrillion

A daily UTA campus trivia game you play in the browser. You answer seven questions, and every
question has many right answers. **The less obvious your answer, the more points you get**, and
the more points you have, the farther your car gets through the parking lot and the better your
parking spot is at the end.

This is an independent student project. It is not an official UTA service.

**Where it stands:** an early build, aimed at launching on January 4, 2027. It is not online yet,
so you run it on your own computer. It needs a database for its daily questions and saved games
(a free Supabase project works), and for now has only sample questions.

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

You need about fifteen minutes and an internet connection. It works on Windows, macOS and Linux.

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

### 3. Create a database

1. Make a free account at [supabase.com](https://supabase.com) and create a project for
   development. Note the database password you choose.
2. In the project, click **Connect** and copy the **Transaction pooler** connection string.
3. In the project folder, copy the file `.env.example` to `.env.local`. Put the string after
   `DATABASE_URL=`, with your password in place of the placeholder.

`.env.local` holds a password. Never commit it or paste it anywhere else.

### 4. Install and start

```
npm install
npm run db:migrate
npm run db:demo
npm run dev
```

`npm install` downloads the libraries. `db:migrate` creates the tables and `db:demo` adds the
sample questions for today and the next six days. **Only run `db:demo` on a development database,
never the one for launch.** When `npm run dev` says it is ready, open **http://localhost:3000** in
your browser and press **Play**.

Leave the terminal open while you play. Press `Ctrl+C` in it to stop the game. Next time, you only
need `npm run dev`, plus `npm run db:demo` once the sample days have run out.

You get one game per day in each browser. To play again, use the **Replay** button on the results
screen (shown in development only).

No spoilers: the sample answers are in `content/example/`, so don't open that folder before
you play.

### If something goes wrong

| Problem | Fix |
|---|---|
| `npm` is "not recognized" or "command not found" | Install Node.js (step 1), then open a new terminal. |
| PowerShell says running scripts is disabled | Use **Command Prompt** instead of PowerShell. |
| "There is no challenge today" | Run `npm run db:demo` again. |
| "Could not reach the server" | Check `DATABASE_URL` in `.env.local`, and that your Supabase project is not paused. |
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

Run `npm run build`, then `npm start`. Both use `DATABASE_URL` from `.env.local`.

### Developer views

- `http://localhost:3000/?dev` (with `npm run dev`) adds buttons that drive and park the car, and
  shows the frame rate.
- Players only see their own answers after round 7, not the full list of accepted answers. To see
  the lists, add `MAV_DEV_KEY=` followed by at least 16 characters to `.env.local`, restart the
  server, and open the game once with `?devkey=` followed by the same key. Open it with an empty
  `?devkey=` to remove it. This hides answers in the game only; anyone with the code can read them.

### Browser tests

`scripts/smoke.mjs` plays a full game at desktop and phone sizes. It uses Playwright, which is not
installed by default. It needs a database with a sample day for today (`npm run db:demo`):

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

### Database and questions

Tables are in `db/migrations/`. `npm run content:check` checks question files and needs no
database; `npm run content:publish` writes approved days to `DATABASE_URL`. See
[Question files and publishing](docs/CONTENT.md).

`npm test` skips the database and game engine tests unless `TEST_DATABASE_URL` points to a local
Postgres. The tests create temporary databases and drop them.

### More documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Question files and publishing](docs/CONTENT.md)
- [Art direction](docs/3B-ART-DIRECTION.md) and [campus geography](docs/3B-GEOGRAPHY.md)
- [Asset sources and licences](docs/ASSETS.md)
- [Test evidence and presentation limitations](docs/3B-EVIDENCE.md)

## Known limitations

- One game per browser per day is best effort: clearing cookies or using another device gives a
  new one. There is no request rate limit yet, and guesses are capped at 30 per round.
- The timer starts when the server opens the question, so a slow connection costs a little time.
- The sample questions and rarity tiers are provisional, and the housing question is unverified.
  The answer lists are not complete.
- An answer that could match two different accepted answers is rejected with a "be more specific"
  message.
- No streaks, stats or percentile yet.

## Licence

No licence has been chosen yet, so all rights are reserved. You are welcome to try the game; ask
the owner before reusing the code or art.
