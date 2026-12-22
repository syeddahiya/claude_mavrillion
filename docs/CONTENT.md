# Question files and publishing

One JSON file per day in `content/days/`, named by its Arlington date (`2027-01-04.json`).
**These files hold every answer. Do not commit one while the repository is public.**
`content/example/` shows the format, using the already public development questions as drafts.

Each file is `{ "questions": [ ...seven... ] }`, and each question has:

| Field | Meaning |
|---|---|
| `id` | lowercase-with-hyphens; keep it when you reuse or recalibrate a question |
| `category` | Campus buildings, Geography, History, Academics, Student life or Parking |
| `prompt` | what the player reads |
| `source` | where you verified the answers |
| `approvedOn` | the date you reviewed it, or `null` for a draft |
| `answers` | at least 5, each with `id`, `label`, `tier`, `aliases`; at least one `mavrillion` |

```
npm run content:check                    # check content/days (no database needed)
npm run content:publish                  # write approved days to DATABASE_URL
npm run content:check -- content/example # either command takes another folder
```

Publishing rules:

- Nothing is written unless every file passes the check.
- A day is published only when all seven questions are approved.
- A future day can be changed by publishing again. A changed question is stored as a new version.
- A day that has started (Arlington date) never changes, and past dates cannot be added.
- Points are saved at publication, so later tuning does not alter published days until you republish a future one.
- Deleting a file does not unpublish its day.

# Development challenge content

The sample questions below are in `content/example/`. `npm run db:demo` publishes them to a
development database; do not run it against the launch database.

**Rarity tiers are provisional.** They are judgment calls from the author, not measured player
data, and must be calibrated before publication (spec section 3). Answer lists are not exhaustive.

| # | Question | Evidence |
|---|----------|----------|
| 1 | Campus buildings | Verified against the [UT Arlington Wikipedia article](https://en.wikipedia.org/wiki/University_of_Texas_at_Arlington) building list (reachable via web fetch; not an official UTA page). |
| 2 | Streets on or beside campus | Street names taken from the [UTA parking lot addresses page](https://www.uta.edu/campus-ops/pats/parking/parking-lot-addresses) (official; page notes it is not a complete list). |
| 3 | Former names | Names and years from the Wikipedia article above. Carlisle Military School alias is unchecked. |
| 4 | Colleges and schools | Wikipedia article above; confirm against uta.edu before launch. |
| 5 | Varsity sports | [Wikipedia UT Arlington Mavericks](https://en.wikipedia.org/wiki/UT_Arlington_Mavericks) list; the official catalog fetch did not return the list. |
| 6 | Housing | **needs-check.** Names come from the parking page's resident lots and the Wikipedia building list only. |
| 7 | Parking lots and garages | Lot numbers and garage names from the official parking page. Lot 49 is at 1101 S. Cooper St. |

Every question has at least one Mavrillion-tier answer so a perfect run is exactly 700; several
questions have more than one, since no answer is a handpicked jackpot.
