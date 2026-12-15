# Second Guess — working notes for Claude Code

Read `HANDOFF.md` first for what exists, what was checked and what comes next.
`README.md` has the file map and how a puzzle is defined.

## Commands

```
npm install                       # fonts for the offline preview and the link-preview card
python3 build.py                  # site/index.html (website), dist/second-guess.html (Claude artifact), dist/preview.html
node tests/check_engine.js        # every puzzle: formula vs independent exact value vs simulation
node tests/drive.js               # plays the game in headless Chromium (PAGE=../site/index.html to test the website build)
node tests/playtest.js            # score spread and ratings for four simulated player types
node tests/analytics.js           # demand counts: off by default, right events when on
npm test                          # everything CI runs
node tools/make_og.js             # regenerates site/og.png
node tools/counts.mjs             # reads the abacus demand counts (when ANALYTICS=abacus:...)
```

## Rules that must keep holding

- `site/` is committed and is what Render serves at https://second-guess.onrender.com (static site `second-guess`). Rebuild it (`python3 build.py`) in the same commit as any change under `src/`.
- The repo is public and Render has no GitHub app on it, so a push does not deploy by itself: trigger a deploy on Render after pushing.
- A new or changed daily needs its exact value in `tests/exact.py` and a passing `check_engine.js`. Never ship a puzzle whose simulator and exact answer have not been checked against each other.
- `BANK` order is the calendar (No. 1 = 1 Dec 2026). Do not reorder or remove published dailies; append.
- Stats (streak, rating, averages) are derived from `save.days`, never stored. Keep it that way so saves can be merged.
- Evidence is committed to the save before it animates, so a reload cannot re-roll it.
- The page must work with no network beyond fonts, no account, and blocked storage.
- No payments, tracking or third-party scripts without the owner's say-so. Anonymous demand counts (`ANALYTICS = 'abacus:second-guess'` in `build.py`) are on with the owner's OK of 15 Dec 2026; adding any other tracker or third-party script still needs the owner's say-so.

## Working agreements

- Keep Claude credited on commits (author, or a `Co-Authored-By: Claude …` trailer), so it shows as a contributor.
- Run `npm test` (or at least `check_engine.js` and `drive.js`) before pushing. CI runs the same on every PR.
- The owner judges by outcome: ship the change, then report what was done and what was checked.
