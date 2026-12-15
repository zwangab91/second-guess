# Launch drafts: Second Guess

Status: **drafts only, nothing posted.** Every post below needs the owner's OK before it goes out
(company rule: anything public waits for Zitao). Written 15 Dec 2026.

## Before any post goes out

1. **Turn the counts on first.** A launch without them teaches nothing. Set `ANALYTICS` in
   `build.py` (`abacus:second-guess` needs no account; a GoatCounter code needs a free account),
   run `python3 build.py`, commit, push, trigger a Render deploy. Check the live page source shows
   `SG_ANALYTICS`. See "Measuring demand" in README.md.
2. Post on a weekday morning US time. One channel per day, so each channel's spike is readable in
   the per-day counts (`node tools/counts.mjs`).
3. Read the per-channel result 7 days later: new players that day, share of them back on day 1
   and day 7. The bar from PORTFOLIO: D7 under 10% after two launch cycles parks the bet.
4. Do not mention the Season Pass in launch posts. It is a preview with no checkout; the
   `pass/open` count is the price-interest signal, so let people find it on their own.

Never post answers to the day's puzzle in a launch post; the reveal is the game. No claims
about players ("most people guess…", player counts) until the counts back them up.

---

The playlist question used as the hook is No. 15 (15 Dec). If the posts go out on another day,
keep the hook (it is a good one) but don't promise where its answer is: past puzzles beyond
yesterday's sit behind the Season Pass preview.

## 1. Show HN

**Title** (80 chars max):

> Show HN: Second Guess – a daily probability puzzle where you can buy evidence

**URL:** https://second-guess.onrender.com

**First comment** (post right after submitting):

> Hi HN. Second Guess is a daily puzzle about chance. Each day has one everyday question, like
> "a 10-song playlist has 3 songs by the same artist; what's the chance two of them play back to
> back on shuffle?"
>
> You make a first guess on a slider. Then you can buy evidence: simulated runs of the story,
> shown as marbles dropping into two jars. Evidence costs points (1 point per 10 runs), so you
> are trading certainty for score. Then you lock a second guess, and the game runs the story
> 10,000 times and shows the exact answer.
>
> What I wanted to get at is calibration rather than knowing the formula. My hunch is that most
> first guesses on the playlist question come in low, and the interesting moment is deciding
> whether 30 runs of evidence is enough to move you.
>
> Some details people here may care about:
> - Every puzzle's exact answer is checked three ways: the game's formula, an independent exact
>   calculation (fractions, DP, inclusion-exclusion), and 400,000 simulated runs. The test is in
>   the repo.
> - One self-contained HTML file, no account, no backend. Your streak lives in localStorage.
> - Past the hand-written puzzles, the daily falls back to seeded generators, so it never runs out.
> - Source: https://github.com/zwangab91/second-guess
>
> I'd love to hear where the scoring feels unfair, and which questions felt too easy or too
> textbook.

Notes: answer every comment in the first two hours (needs the owner, or an approved reply
policy). Expect "this is just Bayes" comments on the positive-test puzzle; agree and point at the
evidence mechanic as the point.

---

## 2. Reddit (r/WebGames first; r/puzzles only if its current rules allow self-made games)

Check each subreddit's rules on the day: self-promotion limits change, and r/puzzles has
historically been about puzzles themselves, not games; r/WebGames is built around browser games.
Post from an account with some history, and say plainly that you made it.

**Title:**

> I made a daily odds puzzle: guess the chance, buy evidence if you're unsure, then guess again

**Body:**

> One question a day about chance, for example: *"Flip a fair coin 100 times. What's the chance
> of a streak of 6 or more identical results somewhere in there?"*
>
> You guess on a slider, then you can pay points to watch the story play out a few dozen times
> (marbles falling into two jars) before you lock a second guess. Then it runs 10,000 times and
> you see the exact answer and why.
>
> Free, no sign-up, works on a phone: https://second-guess.onrender.com
>
> I made it, and I'm trying to find out if it's fun enough to come back to tomorrow. Honest
> feedback on the scoring welcome.

**If someone asks for the answer:** don't give it in the thread; reply that the reveal shows it
and explains the trick, and the archive keeps yesterday's puzzle open.

---

## 3. X thread

> **1/** I made a daily puzzle about chance.
>
> Today's kind of question: a 10-song playlist has 3 songs by the same artist. Hit shuffle.
> What's the chance two of them play back to back?
>
> Guess before you scroll. 🧵

> **2/** Got a number? Good.
>
> In Second Guess you lock that first guess, then you can *buy evidence*: watch the shuffle run
> a few dozen times as marbles drop into two jars. Each 10 runs costs you a point.

> **3/** Then you lock a second guess, and the game runs it 10,000 times.
>
> You score for both guesses, minus what you spent on evidence. So the real game is: how much
> evidence is enough to change your mind?

> **4/** One question a day. No account, works on your phone, about 2 minutes.
>
> https://second-guess.onrender.com 🎲

Attach to 1/: a 9:16 screen recording from the reel maker (`?maker` on the site) of a past
puzzle, not today's. Do not put the answer in the thread.

---

## What each post is testing

| Channel | Question it answers | Read it from |
| --- | --- | --- |
| Show HN | Do technical, numerate people play past the first round and come back? | `visit-new` that day, `play-daily`, D1, D7 |
| r/WebGames | Does a casual browser-game crowd get it without explanation? | `start-daily` / `visit-new` (did they even try) |
| X | Does the share text travel? | `share` per `play-daily` |
