# Second Guess

Play it: https://second-guess.onrender.com

A daily odds puzzle. One everyday question a day asks for the chance of something. The player makes a
first guess on a slider, can buy simulated runs of the story as evidence (marbles dropping into two
jars), locks a second guess, then watches the story run 10,000 times.

Working title. Built 11 Dec 2026 as a single self-contained web page.

## Run it

```
npm install                      # fonts for the offline preview and the link-preview card
python3 build.py                 # site/index.html (the website), dist/second-guess.html (Claude artifact), dist/preview.html
node tests/check_engine.js       # every puzzle: exact formula vs independent exact value vs 400,000 simulated runs
node tests/drive.js              # plays a daily, three drills and an archive puzzle in headless Chromium
node tests/playtest.js           # four simulated player types across every daily: score spread and ratings
node tests/analytics.js          # demand counts: off by default, the right events when on
npm test                         # what CI runs (engine, both builds in Chromium, analytics); needs npx playwright install chromium
```

CI (`.github/workflows/ci.yml`) runs on every push to `main` and every pull request: it rebuilds
`site/` and fails if the committed copy differs, then runs `npm test`.

`site/index.html` is a complete page: open it from disk or serve the `site/` folder from any static
host (`render.yaml` describes the Render setup). `dist/second-guess.html` is the same game without
`<html>/<head>/<body>`, the form the Claude artifact host expects. `HANDOFF.md` has what exists,
what was checked and what comes next.

## Where things are

| File | What it holds |
| --- | --- |
| `src/engine.js` | No DOM. Seeded RNG, exact-probability helpers, the 63 curated dailies (`BANK`), the 10 drill generators (`GEN`), calendar (`dayNumber`, `dailyPuzzle`), scoring (`scoreRound`, `verdict`), rating, stats derived from results (`deriveStats`), save merging, share text. Loads in Node for tests. |
| `src/ui.js` | The page controller: save/load, the marble machine (`Machine`, canvas), the convergence chart (`drawChart`), the round flow (`startRound` → `lockGuess` → `buyEvidence` → `renderDone`), the four tabs, the Season Pass sheet, the reel maker, optional cloud backup. |
| `src/head.html` | Title, fonts, and all CSS. Design tokens are the `:root` block at the top; dark theme redefines the same tokens. |
| `src/body.html` | Markup. One `#round` ticket is moved between the Today, Practice and Archive slots. |
| `tests/exact.py` | Independent exact answers (fractions, DP, inclusion-exclusion) → `tests/exact.json`. |
| `tools/counts.mjs` | Reads the abacus demand counts and prints new players, returns, D1 and D7 per day. |
| `docs/drafts/launch.md` | Launch post drafts (Show HN, Reddit, X). Not posted; need the owner's OK. |

## How a puzzle is defined

```js
{ id, c: 'clash', lvl: 3, name: 'Neighbors in the deck',
  q: 'Shuffle a standard 52-card deck. What is the chance that …?',
  yes: 'Matching neighbors', no: 'No match',      // jar labels
  x: 95.45,                                        // exact chance, percent
  sim(R, o) { … return true/false; },              // plays the story once; may set o.note
  why: '…' }                                       // shown after the reveal
```

Adding a daily: append to `BANK` (order is the calendar: No. 1 is 1 Dec 2026), add its exact value
to `tests/exact.py`, run `check_engine.js`. Past the end of `BANK` the daily is drawn from the drill
generators, seeded by day number, so the calendar never runs out.

## Measuring demand

Counts are **on** since 15 Dec 2026 (`ANALYTICS = 'abacus:second-guess'` in `build.py`, owner's OK).
Read them with `node tools/counts.mjs`. Set the switch to `''`, rebuild and deploy to turn them off.
It takes one of:

| Value | Where counts go | Needs |
| --- | --- | --- |
| `abacus:second-guess` | public counters at abacus.jasoncameron.dev, one per event per puzzle day; read them with `node tools/counts.mjs` | nothing (no account). Counters are public: anyone could read or bump them |
| `secondguess` | GoatCounter site `secondguess.goatcounter.com` (dashboard) | a free GoatCounter account with that code |
| `https://host/count` | a self-hosted, GoatCounter-compatible server | the server |

What is sent: an event name and nothing else. No cookies, no ids, no guesses or scores. Only the
website build gets a counter (never the Claude artifact); abacus counts only from the live host;
players who send Do Not Track or Global Privacy Control are never counted.

Events (`src/ui.js`, `track`): `visit/new`, `visit/return` (once per device per local day),
`cohort/d1`, `cohort/d7`, `cohort/d30` (the device first opened the game 1, 7 or 30 days ago),
`streak/played-yesterday`, `start/daily|drill|archive` (first guess locked), `play/daily|drill|archive`
(round finished), `share`, `pass/open`, `pass/preview-on`.

Day-1 return rate for players first seen on day X = `cohort/d1` on day X+1 ÷ `visit/new` on day X
(`tools/counts.mjs` prints it per day). The first-seen day is the only new thing kept in the save
(`first`, plus `seen`, the last day a visit was counted).

## Rules that are easy to break

- **Score** = first guess (up to 30) + second guess (up to 70) − evidence (1 point per 10 runs, 200 runs max).
  Accuracy is 100 within 1 point of the truth, then −4 per point.
- **Evidence is committed before it animates** (`buyEvidence`), so a reload cannot re-roll it.
- **Stats are derived, never stored.** Streak, rating and averages are recomputed from `save.days`
  (`deriveStats`), which is what makes merging two devices' saves safe (`mergeSaves`).
- Only today's puzzle, played today, moves streak and rating. Archive and drills do not.
- The daily flips at the player's local midnight.

## Not built yet

- A backend. Needed for: the crowd's guess distribution ("closer than 71% of players"), leaderboards,
  accounts outside Claude. The save format (`{days, arch, drills}`) is ready to post as-is.
- Payments. The Season Pass sheet is a design with a preview switch (`save.member`); $6/month or
  $48/year is a proposal to test. Free side: today's puzzle, yesterday's, 3 drills a day.
- Classroom mode (projector view, class codes) and a two-player duel.
- The reel maker (You tab; add `?maker` to the website address) plays a puzzle hands-free in 9:16 for screen recording; it does not export video.
