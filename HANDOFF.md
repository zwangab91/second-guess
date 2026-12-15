# Hand-off: Second Guess

Written 11 Dec 2026 at the end of the first build session.

Second Guess is a daily odds puzzle. One everyday question a day asks for the chance of something.
The player makes a first guess, can buy simulated runs of the story as evidence, locks a second
guess, then watches the story run 10,000 times. Whether people come back daily is untested.

## What exists

- 63 hand-written dailies (No. 1 = 1 Dec 2026) and 10 drill generators for unlimited practice.
- The round: first guess → optional evidence (1 point per 10 runs) → second guess → 10,000-run reveal.
- Streak, rating, per-idea stats, archive, share text, light and dark themes, sound (off by default).
- A Season Pass sheet with a preview switch. No payments.
- A reel maker (`?maker` on the website, always shown inside Claude): plays a puzzle hands-free in
  9:16 for screen recording a daily short.
- Two builds from one source: a website (`site/`) and a Claude artifact (`dist/`).

## What was checked

- All 63 dailies agree three ways: the game's formula, an independent exact calculation
  (`tests/exact.py`), and 400,000 simulated runs. 700 generated drills agree with their simulations.
- A headless browser played a daily, three drills and an archive puzzle, in both themes, on both builds.
- Not checked: real devices, real players, the artifact's optional cloud backup button.

## Update, 15 Dec 2026

- Demand counts are built and tested but **off**: set `ANALYTICS` in `build.py` (README,
  "Measuring demand"). `abacus:second-guess` works with no account; GoatCounter needs a free one.
  Waiting on the owner's OK to turn it on (repo rule: no tracking without the owner's say-so).
- CI runs every test on pushes and pull requests, and checks `site/` matches a fresh build.
- Launch post drafts (Show HN, Reddit, X) are in `docs/drafts/launch.md`. Not posted.

## Next, in order

1. **Get real players and measure return visits.** Day-1 and day-7 return rates come before
   anything else. The counter is ready; turn it on, then post the launch drafts one channel a day.
2. **A small backend** for the crowd's guesses ("closer than 71% of players") and for accounts and
   cross-device saves. The save shape `{days, arch, drills}` is ready to post as-is.
3. **The daily short.** The reel maker already renders question → countdown → reveal → answer.
   Automate capture and posting.
4. **Payments**, once there is retention worth charging for.
5. **Classroom mode**: projector view, class codes.

## Open questions for the owner

- The name is a working title; no trademark or domain check has been done.
- The pass price and what sits behind it are proposals.

The owner keeps the business notes (goal, evidence, numbers) outside this repository.
