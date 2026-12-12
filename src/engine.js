/* Second Guess — game engine (no DOM). Loaded in the page and in Node tests. */
(function (root) {
'use strict';

/* ------------------------------------------------------------------ RNG */
function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  function u() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const R = {
    u,
    int: (n) => Math.floor(u() * n),
    flip: (p) => u() < p,
    die: () => 1 + Math.floor(u() * 6),
    exp: (mean) => -mean * Math.log(1 - u()),
    perm(n) {
      const p = new Array(n);
      for (let i = 0; i < n; i++) p[i] = i;
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(u() * (i + 1));
        const t = p[i]; p[i] = p[j]; p[j] = t;
      }
      return p;
    },
    /* k distinct integers from 0..n-1, in random order */
    sample(k, n) {
      const out = [];
      while (out.length < k) {
        const v = Math.floor(u() * n);
        if (out.indexOf(v) < 0) out.push(v);
      }
      return out;
    },
    pick: (arr) => arr[Math.floor(u() * arr.length)],
  };
  return R;
}
function hash32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return h >>> 0;
}

/* ----------------------------------------------------------- exact math */
function comb(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
  return r;
}
function binomPmf(n, k, p) { return comb(n, k) * Math.pow(p, k) * Math.pow(1 - p, n - k); }
function binomGE(n, k, p) { let s = 0; for (let j = Math.max(0, k); j <= n; j++) s += binomPmf(n, j, p); return s; }
function noClash(n, d) { let r = 1; for (let i = 0; i < n; i++) r *= (d - i) / d; return Math.max(0, r); }
function hyperNone(N, K, n) { /* P(no marked item among n drawn from N with K marked) */
  let r = 1; for (let i = 0; i < n; i++) r *= (N - K - i) / (N - i); return Math.max(0, r);
}
function runAtLeast(n, k, p) { /* P(run of >= k successes within n trials) */
  let st = new Array(k).fill(0); st[0] = 1; let done = 0; const q = 1 - p;
  for (let t = 0; t < n; t++) {
    const nx = new Array(k).fill(0);
    for (let r = 0; r < k; r++) {
      const pr = st[r]; if (!pr) continue;
      nx[0] += pr * q;
      if (r + 1 === k) done += pr * p; else nx[r + 1] += pr * p;
    }
    st = nx;
  }
  return done;
}
function runEither(n, k) { /* P(run of >= k identical outcomes within n fair flips) */
  let st = new Array(k).fill(0); st[1] = 1; let done = 0;
  for (let t = 0; t < n - 1; t++) {
    const nx = new Array(k).fill(0);
    for (let r = 1; r < k; r++) {
      const pr = st[r]; if (!pr) continue;
      nx[1] += pr / 2;
      if (r + 1 === k) done += pr / 2; else nx[r + 1] += pr / 2;
    }
    st = nx;
  }
  return done;
}
function ruin(a, b, p) { /* P(reach b before 0 from a), win prob p per unit step */
  if (Math.abs(p - 0.5) < 1e-12) return a / b;
  const r = (1 - p) / p;
  return (1 - Math.pow(r, a)) / (1 - Math.pow(r, b));
}
function tennisGame(p) {
  const q = 1 - p, deuce = p * p / (1 - 2 * p * q);
  return Math.pow(p, 4) * (1 + 4 * q + 10 * q * q) + 20 * Math.pow(p, 3) * Math.pow(q, 3) * deuce;
}
function seriesWin(games, p) { /* best-of-`games` */
  const need = (games + 1) / 2; let s = 0;
  for (let k = 0; k < need; k++) s += comb(need - 1 + k, k) * Math.pow(p, need) * Math.pow(1 - p, k);
  return s;
}
function couponDone(m, n) { let s = 0; for (let k = 0; k <= m; k++) s += (k % 2 ? -1 : 1) * comb(m, k) * Math.pow((m - k) / m, n); return s; }
function secretary(n, r) { let s = 0; for (let j = r + 1; j <= n; j++) s += (1 / n) * (r / (j - 1)); return s; }
function fixedPointSome(n) { let s = 0, f = 1; for (let k = 0; k <= n; k++) { if (k) f *= k; s += (k % 2 ? -1 : 1) / f; } return 1 - s; }
function harmonicTail(a, b) { let s = 0; for (let j = a; j <= b; j++) s += 1 / j; return s; }
/* Penney's game: P(pattern B appears before pattern A), strings of H/T, via Conway leading numbers */
function conway(x, y) { let v = 0; const n = x.length; for (let i = 0; i < n; i++) { if (x.slice(i) === y.slice(0, n - i)) v += Math.pow(2, n - i - 1); } return v; }
function penneyB(a, b) { const oa = conway(a, a) - conway(a, b), ob = conway(b, b) - conway(b, a); return oa / (oa + ob); }
function betFractionLoss(n, p, f) { /* P(end below start) betting fraction f at even money */
  let s = 0;
  for (let k = 0; k <= n; k++) {
    const logw = k * Math.log(1 + f) + (n - k) * Math.log(1 - f);
    if (logw < -1e-12) s += binomPmf(n, k, p);
  }
  return s;
}

/* -------------------------------------------------------------- wording */
const RANK_PL = ['aces', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s', '10s', 'jacks', 'queens', 'kings'];
const pct = (x, d) => (x * 100).toFixed(d == null ? 1 : d) + '%';
const num = (x) => x.toLocaleString('en-US');
function countFlips(R, n, p) { let c = 0; for (let i = 0; i < n; i++) if (R.u() < p) c++; return c; }
function anyClash(R, n, d) { const seen = new Uint8Array(d); for (let i = 0; i < n; i++) { const v = R.int(d); if (seen[v]) return true; seen[v] = 1; } return false; }
function headsRun(R, n, k, p) { let run = 0; for (let i = 0; i < n; i++) { if (R.u() < p) { if (++run >= k) return true; } else run = 0; } return false; }
function eitherRun(R, n, k) { let run = 0, last = -1; for (let i = 0; i < n; i++) { const f = R.u() < 0.5 ? 1 : 0; if (f === last) run++; else { run = 1; last = f; } if (run >= k) return true; } return false; }

/* ------------------------------------------------------------- concepts */
const CONCEPTS = [
  { key: 'once', name: 'At least once', primer: 'The chance something happens at least once is 1 minus the chance it never happens. Multiply the misses together, then subtract.' },
  { key: 'clash', name: 'Coincidences', primer: 'Matches are about pairs, and pairs pile up fast. Work out the chance that everything is different, then flip it.' },
  { key: 'draw', name: 'Cards and raffles', primer: 'Every card or ticket you draw changes what is left. Multiply the shrinking fractions, or count the hands.' },
  { key: 'streak', name: 'Streaks', primer: 'Random sequences are streakier than they look. A long run has many places to start.' },
  { key: 'edge', name: 'Averages and swings', primer: 'Find the average, then ask how far results swing around it. Small edges grow with repetition, and exact ties are rare.' },
  { key: 'flip', name: 'Base rates', primer: 'When evidence arrives, start from how common the thing was to begin with. Count everyone who would show the same evidence.' },
  { key: 'wait', name: 'Waiting and collecting', primer: 'Waits are lopsided: usually short, sometimes very long. The last item of a set costs the most.' },
  { key: 'walk', name: 'Bankrolls and random walks', primer: 'Something that moves one step at a time wanders further than you expect, and an unfair step compounds.' },
  { key: 'geo', name: 'Shapes and space', primer: 'Turn random points into a picture. The chance is the share of the picture where the thing happens.' },
  { key: 'trick', name: 'Hidden shortcuts', primer: 'Some puzzles hide a shortcut: a symmetry, a loop, a stopping rule. Look for what really decides the outcome.' },
];
const CONCEPT = {}; CONCEPTS.forEach((c) => { CONCEPT[c.key] = c; });

/* --------------------------------------------------- curated daily bank */
/* x = exact chance in percent. sim(R, o) runs the story once and returns true if the event happened;
   when o is passed it may set o.note to a one-line account of that run. */
const BANK = [
  { id: 'one-six', c: 'once', lvl: 1, name: 'One six in four rolls',
    q: 'Roll one die four times. What is the chance you see at least one six?',
    yes: 'A six', no: 'No six', x: (1 - Math.pow(5 / 6, 4)) * 100,
    sim(R, o) { const r = [R.die(), R.die(), R.die(), R.die()]; if (o) o.note = 'Rolled ' + r.join(' '); return r.indexOf(6) >= 0; },
    why: 'One roll misses the six 5 times in 6. Four misses in a row: (5/6)⁴ ≈ 48.2%. So at least one six shows up 51.8% of the time. Gamblers in the 1600s made steady money offering even odds on this bet.' },

  { id: 'short-straw', c: 'trick', lvl: 1, name: 'The last straw',
    q: 'You and four friends draw straws, one after another. One of the five straws is short. You draw last. What is the chance you end up with the short straw?',
    yes: 'Short straw', no: 'Long straw', x: 20,
    sim(R, o) { const order = R.perm(5); const who = order.indexOf(0); if (o) o.note = 'Short straw went to draw ' + (who + 1); return who === 4; },
    why: 'It feels as if going last should matter. It does not. The short straw is equally likely to come out on any of the five draws, so yours is short 1 time in 5. First, third or last, the chance is the same.' },

  { id: 'class-birthday', c: 'clash', lvl: 2, name: 'Thirty birthdays',
    q: 'A class has 30 students. What is the chance at least two of them share a birthday? (Ignore leap years.)',
    yes: 'Shared birthday', no: 'All different', x: (1 - noClash(30, 365)) * 100,
    sim(R, o) { const seen = new Uint8Array(365); for (let i = 0; i < 30; i++) { const d = R.int(365); if (seen[d]) { if (o) o.note = 'Student ' + (i + 1) + ' matches someone on day ' + (d + 1); return true; } seen[d] = 1; } if (o) o.note = '30 different days'; return false; },
    why: 'Count pairs, not people. Thirty students make 435 different pairs, and each pair matches 1 time in 365. With that many chances a match is the likely outcome: 70.6%.' },

  { id: 'flood-zone', c: 'once', lvl: 1, name: 'The 100-year flood',
    q: 'A house sits in a "100-year flood" zone: a 1% chance of flooding in any given year. What is the chance it floods at least once during a 30-year mortgage?',
    yes: 'Flooded', no: 'Stayed dry', x: (1 - Math.pow(0.99, 30)) * 100,
    sim(R, o) { for (let y = 1; y <= 30; y++) if (R.u() < 0.01) { if (o) o.note = 'Flood in year ' + y; return true; } if (o) o.note = '30 dry years'; return false; },
    why: '"100-year flood" means a 1% chance every year, not one flood per century. Thirty dry years in a row: 0.99³⁰ ≈ 74%. So the house floods at least once 26% of the time, about 1 mortgage in 4.' },

  { id: 'medical-test', c: 'flip', lvl: 3, name: 'The positive test',
    q: 'A disease affects 1 person in 100. The test catches 95% of real cases and wrongly flags 5% of healthy people. You test positive. What is the chance you actually have the disease?',
    yes: 'Really sick', no: 'False alarm', x: (0.01 * 0.95) / (0.01 * 0.95 + 0.99 * 0.05) * 100,
    sim(R, o) { for (;;) { const sick = R.u() < 0.01; const pos = sick ? R.u() < 0.95 : R.u() < 0.05; if (pos) { if (o) o.note = sick ? 'A positive test, and really sick' : 'A positive test on a healthy person'; return sick; } } },
    why: 'Picture 10,000 people. 100 are sick, and 95 of them test positive. 9,900 are healthy, and 5% of them, 495 people, test positive too. You are one of 590 positives, and only 95 of those are sick: 16.1%. Each run here picks one random person who tested positive.' },

  { id: 'best-of-seven', c: 'edge', lvl: 2, name: 'Best of seven',
    q: 'Your team beats its rival in 60% of single games. What is the chance your team wins a best-of-seven series?',
    yes: 'Won the series', no: 'Lost the series', x: seriesWin(7, 0.6) * 100,
    sim(R, o) { let a = 0, b = 0; while (a < 4 && b < 4) { if (R.u() < 0.6) a++; else b++; } if (o) o.note = 'Series ended ' + a + '–' + b; return a === 4; },
    why: 'A 60% edge per game grows over a series, because one lucky game rarely decides it. The stronger team wins 71% of the time. That still leaves the weaker team taking 29% of series, which is why playoff upsets are so common.' },

  { id: 'pin-repeat', c: 'clash', lvl: 2, name: 'The repeating PIN',
    q: 'A bank assigns you a random 4-digit PIN. What is the chance it has at least one repeated digit (like 4741 or 0220)?',
    yes: 'Repeats a digit', no: 'Four different', x: (1 - noClash(4, 10)) * 100,
    sim(R, o) { const d = [R.int(10), R.int(10), R.int(10), R.int(10)]; if (o) o.note = 'PIN ' + d.join(''); return new Set(d).size < 4; },
    why: 'For all four digits to differ: 10/10 × 9/10 × 8/10 × 7/10 = 50.4%. So just under half of all PINs repeat a digit. Four picks from ten options collide far more often than "4 out of 10" suggests.' },

  { id: 'sleepwalker', c: 'walk', lvl: 2, name: 'The sleepwalker',
    q: 'A sleepwalker takes 10 steps along a hallway. Each step goes left or right, decided by a coin flip. What is the chance she ends exactly where she started?',
    yes: 'Back at the start', no: 'Somewhere else', x: comb(10, 5) / 1024 * 100,
    sim(R, o) { let pos = 0; for (let i = 0; i < 10; i++) pos += R.u() < 0.5 ? 1 : -1; if (o) o.note = pos === 0 ? 'Ended at the start' : 'Ended ' + Math.abs(pos) + ' steps ' + (pos > 0 ? 'right' : 'left'); return pos === 0; },
    why: 'She ends where she began only if exactly 5 of the 10 steps go left. That covers 252 of the 1,024 equally likely paths: 24.6%. The most likely single outcome is still unlikely.' },

  { id: 'secret-santa', c: 'clash', lvl: 3, name: 'Secret Santa',
    q: 'Ten coworkers put their names in a hat and each draws one for Secret Santa. What is the chance at least one person draws their own name?',
    yes: 'Someone drew themselves', no: 'Clean draw', x: fixedPointSome(10) * 100,
    sim(R, o) { const p = R.perm(10); let c = 0; for (let i = 0; i < 10; i++) if (p[i] === i) c++; if (o) o.note = c ? c + (c === 1 ? ' person' : ' people') + ' drew their own name' : 'Nobody drew their own name'; return c > 0; },
    why: 'Each person draws their own name 1 time in 10, and there are 10 people, so on average exactly one person does. "One on average" leaves room for none: that happens 36.8% of the time, almost regardless of group size. Someone draws themselves 63.2% of the time.' },

  { id: 'bet-half', c: 'walk', lvl: 3, name: 'Betting half',
    q: 'You have a coin that lands your way 60% of the time. Each flip, you bet half of whatever money you have, at even odds. After 20 flips, what is the chance you have less money than you started with?',
    yes: 'Lost money', no: 'Came out ahead', x: betFractionLoss(20, 0.6, 0.5) * 100,
    sim(R, o) { let m = 1, w = 0; for (let i = 0; i < 20; i++) { if (R.u() < 0.6) { m *= 1.5; w++; } else m *= 0.5; } if (o) o.note = w + ' wins of 20: $100 became $' + (m * 100 < 10 ? (m * 100).toFixed(2) : num(Math.round(m * 100))); return m < 1; },
    why: 'A win multiplies your money by 1.5 and a loss by 0.5. One of each leaves you with 75% of what you had, so you need at least 13 wins out of 20 to come out ahead. Even with a 60% coin that happens less than half the time. A great bet, sized too big, loses money.' },

  { id: 'deck-neighbors', c: 'clash', lvl: 3, name: 'Neighbors in the deck',
    q: 'Shuffle a standard 52-card deck. What is the chance that somewhere in it, two cards of the same rank sit right next to each other (two kings, two 7s, and so on)?',
    yes: 'Matching neighbors', no: 'No match', x: 95.45237176689056,
    sim(R, o) { const d = R.perm(52); for (let i = 0; i < 51; i++) { if (d[i] % 13 === d[i + 1] % 13) { if (o) o.note = 'Two ' + RANK_PL[d[i] % 13] + ' at cards ' + (i + 1) + ' and ' + (i + 2); return true; } } if (o) o.note = 'No neighbors match'; return false; },
    why: 'A deck has 51 pairs of neighboring cards. Each pair matches in rank 3 times in 51, so a shuffle holds about 3 matching pairs on average. Getting none is like missing a 1-in-17 shot 51 times running: about 4.5%. Deal out any shuffled deck and you will almost always find one.' },

  { id: 'last-seat', c: 'trick', lvl: 4, name: 'The last seat',
    q: '100 passengers board a full 100-seat plane one by one. The first has lost her boarding pass and sits in a random seat. Everyone after takes their own seat if it is free, and otherwise a random free seat. What is the chance the last passenger gets their own seat?',
    yes: 'Own seat', no: 'Wrong seat', x: 50,
    sim(R, o) { const n = 100, taken = new Uint8Array(n); taken[R.int(n)] = 1; let bumped = 0;
      for (let i = 1; i < n - 1; i++) { if (!taken[i]) { taken[i] = 1; continue; } bumped++; let k = R.int(n - i); for (let s = 0; s < n; s++) { if (!taken[s]) { if (k === 0) { taken[s] = 1; break; } k--; } } }
      const ok = !taken[n - 1]; if (o) o.note = bumped + ' passengers found their seat taken along the way'; return ok; },
    why: 'Only two seats ever matter: the first passenger\'s own seat and the last passenger\'s. The moment anyone picks one of those two at random, the question is settled, and they are always equally likely to be picked. Everything in between is noise.' },

  { id: 'loot-box', c: 'once', lvl: 1, name: 'A hundred loot boxes',
    q: 'A game drops a legendary item from 1% of loot boxes. You open 100 boxes. What is the chance you get at least one legendary?',
    yes: 'Got a legendary', no: 'Nothing', x: (1 - Math.pow(0.99, 100)) * 100,
    sim(R, o) { for (let b = 1; b <= 100; b++) if (R.u() < 0.01) { if (o) o.note = 'First legendary in box ' + b; return true; } if (o) o.note = '100 boxes, no legendary'; return false; },
    why: 'Each box is a dud 99% of the time. A hundred duds in a row: 0.99¹⁰⁰ ≈ 36.6%. So more than a third of players open all 100 boxes and get nothing. A 1-in-100 chance tried 100 times is far from a sure thing.' },

  { id: 'your-birthday', c: 'once', lvl: 2, name: 'Your birthday twin',
    q: 'You are at a party with 50 other guests. What is the chance at least one of them shares your birthday?',
    yes: 'Found a twin', no: 'No twin', x: (1 - Math.pow(364 / 365, 50)) * 100,
    sim(R, o) { const mine = R.int(365); let c = 0; for (let i = 0; i < 50; i++) if (R.int(365) === mine) c++; if (o) o.note = c ? c + ' guest' + (c > 1 ? 's share' : ' shares') + ' your birthday' : 'Nobody shares your birthday'; return c > 0; },
    why: 'This is not the famous birthday puzzle. That one asks whether any two people match. Here everyone has to match you, which gives only 50 chances at 1 in 365. The chance none of them hits is (364/365)⁵⁰ ≈ 87.2%.' },

  { id: 'shuffle-play', c: 'draw', lvl: 2, name: 'Shuffle is not broken',
    q: 'A 10-song playlist has 3 songs by the same artist. You hit shuffle. What is the chance at least two of those three songs play back to back?',
    yes: 'Back to back', no: 'Spread out', x: (1 - comb(8, 3) / comb(10, 3)) * 100,
    sim(R, o) { const p = R.perm(10); let hit = false; for (let i = 0; i < 9; i++) if (p[i] < 3 && p[i + 1] < 3) hit = true; if (o) { const pos = []; p.forEach((s, i) => { if (s < 3) pos.push(i + 1); }); o.note = 'The three songs played at spots ' + pos.join(', '); } return hit; },
    why: 'The three songs stay apart only if their positions have gaps between them: 56 of the 120 possible sets of positions, or 46.7%. More often than not a true shuffle plays two of them back to back. That is why shuffle feels rigged, and why some music apps make it deliberately less random.' },

  { id: 'cab-witness', c: 'flip', lvl: 3, name: 'The blue cab',
    q: 'A cab is involved in a hit-and-run at night. 85% of the city\'s cabs are green and 15% are blue. A witness says the cab was blue, and tests show this witness names the right color 80% of the time. What is the chance the cab really was blue?',
    yes: 'Really blue', no: 'Actually green', x: (0.15 * 0.8) / (0.15 * 0.8 + 0.85 * 0.2) * 100,
    sim(R, o) { for (;;) { const blue = R.u() < 0.15; const saysBlue = blue ? R.u() < 0.8 : R.u() < 0.2; if (saysBlue) { if (o) o.note = blue ? 'Witness said blue, cab was blue' : 'Witness said blue, cab was green'; return blue; } } },
    why: 'Take 100 cabs: 15 blue, 85 green. The witness would call 12 of the blue cabs blue, and would also call 17 of the green cabs blue. Of those 29 "blue" reports, only 12 are right: 41.4%. Even a good witness loses to a lopsided starting point.' },

  { id: 'long-streak', c: 'streak', lvl: 3, name: 'A streak of six',
    q: 'Flip a fair coin 100 times. What is the chance of at least one streak of 6 or more identical results in a row (all heads or all tails)?',
    yes: 'Streak of 6+', no: 'No long streak', x: runEither(100, 6) * 100,
    sim(R, o) { let run = 0, last = -1, best = 0; for (let i = 0; i < 100; i++) { const f = R.u() < 0.5 ? 1 : 0; if (f === last) run++; else { run = 1; last = f; } if (run > best) best = run; } if (o) o.note = 'Longest streak: ' + best; return best >= 6; },
    why: 'A run of six looks rigged, but 100 flips offer 95 places for one to start. At least one shows up 80.7% of the time. When people invent "random" coin flips they almost never write a run this long, which is how fakes get caught.' },

  { id: 'cereal-toys', c: 'wait', lvl: 3, name: 'Six toys, twelve boxes',
    q: 'A cereal brand hides one of 6 different toys in each box, all equally likely. You buy 12 boxes. What is the chance you complete the set?',
    yes: 'Full set', no: 'Missing some', x: couponDone(6, 12) * 100,
    sim(R, o) { let m = 0; for (let i = 0; i < 12; i++) m |= 1 << R.int(6); let c = 0; for (let b = 0; b < 6; b++) if (m >> b & 1) c++; if (o) o.note = 'Collected ' + c + ' of 6 toys'; return m === 63; },
    why: 'The first few toys come quickly. The last one is the problem: once you own five, each box has only a 1-in-6 chance of being the one you need. A full set takes 14.7 boxes on average, so 12 boxes gets you there less than half the time: 43.8%.' },

  { id: 'hundred-boxes', c: 'trick', lvl: 4, name: 'A hundred boxes',
    q: '100 prisoners, numbered 1 to 100. A room has 100 numbered boxes, each hiding one prisoner\'s number at random. Each prisoner may open 50 boxes. All 100 must find their own number or everyone loses. Their plan: open the box with your own number, then the box whose number you find inside, and so on. What is the chance they all succeed?',
    yes: 'All found', no: 'Someone failed', x: (1 - harmonicTail(51, 100)) * 100,
    sim(R, o) { const p = R.perm(100), seen = new Uint8Array(100); let best = 0; for (let i = 0; i < 100; i++) { if (seen[i]) continue; let len = 0, j = i; while (!seen[j]) { seen[j] = 1; j = p[j]; len++; } if (len > best) best = len; } if (o) o.note = 'Longest loop of boxes: ' + best; return best <= 50; },
    why: 'Following the numbers traces a loop, and each prisoner starts on the loop that contains their own number. Everyone succeeds if no loop is longer than 50 boxes. A random arrangement has such a long loop 68.8% of the time, so the plan works 31.2% of the time. Opening boxes at random would work about once in 10³⁰ tries.' },

  { id: 'three-judges', c: 'edge', lvl: 1, name: 'Three judges',
    q: 'Three judges each reach the correct verdict 70% of the time, independently. The majority decides. What is the chance the panel gets it right?',
    yes: 'Right verdict', no: 'Wrong verdict', x: (Math.pow(0.7, 3) + 3 * 0.49 * 0.3) * 100,
    sim(R, o) { const c = countFlips(R, 3, 0.7); if (o) o.note = c + ' of 3 judges were right'; return c >= 2; },
    why: 'The panel is right when all three judges are (34.3%) or when exactly two are (44.1%). Together that is 78.4%, better than any single judge at 70%. Independent opinions cover for each other\'s mistakes.' },

  { id: 'double-or-bust', c: 'walk', lvl: 3, name: 'Double or bust',
    q: 'You have $10 and bet $1 at a time on a game you win 45% of the time. You keep going until you reach $20 or go broke. What is the chance you double your money?',
    yes: 'Reached $20', no: 'Went broke', x: ruin(10, 20, 0.45) * 100,
    sim(R, o) { let m = 10, n = 0; while (m > 0 && m < 20) { m += R.u() < 0.45 ? 1 : -1; n++; } if (o) o.note = (m === 20 ? 'Doubled up' : 'Broke') + ' after ' + n + ' bets'; return m === 20; },
    why: 'At 45% the game leans only slightly against you. But doubling $10 in $1 steps takes a long time, and the small disadvantage grinds on every step. You make it just 11.9% of the time. One single $10 bet would have given you 45%.' },

  { id: 'elevator', c: 'clash', lvl: 2, name: 'Five strangers, ten floors',
    q: 'Five strangers step into an elevator on the ground floor of a building with 10 floors above. Each is headed to a random floor. What is the chance all five get off on different floors?',
    yes: 'All different', no: 'Shared a floor', x: noClash(5, 10) * 100,
    sim(R, o) { const f = []; for (let i = 0; i < 5; i++) f.push(1 + R.int(10)); if (o) o.note = 'Floors ' + f.join(', '); return new Set(f).size === 5; },
    why: 'The second rider must avoid one floor, the third two, and so on: 9/10 × 8/10 × 7/10 × 6/10 ≈ 30.2%. Seven times in ten, at least two of the five get off together.' },

  { id: 'pattern-race', c: 'trick', lvl: 4, name: 'The pattern race',
    q: 'We flip a coin until one of two patterns turns up. Yours is Heads-Heads-Tails. Mine is Tails-Heads-Heads. What is the chance mine shows up first?',
    yes: 'T-H-H first', no: 'H-H-T first', x: penneyB('HHT', 'THH') * 100,
    sim(R, o) { let s = ''; for (;;) { s += R.u() < 0.5 ? 'H' : 'T'; const t = s.slice(-3); if (t === 'HHT' || t === 'THH') { if (o) o.note = (s.length > 12 ? '…' + s.slice(-12) : s); return t === 'THH'; } } },
    why: 'Heads-Heads-Tails can only finish after two heads in a row. Unless the game opens with two heads, a tail has to come before that pair, and that tail plus the two heads spells Tails-Heads-Heads first. You win only when the first two flips are both heads: 1 time in 4.' },

  { id: 'fifty-fifty', c: 'edge', lvl: 2, name: 'Exactly fifty heads',
    q: 'Flip a fair coin 100 times. What is the chance of getting exactly 50 heads?',
    yes: 'Exactly 50', no: 'Some other count', x: comb(100, 50) / Math.pow(2, 100) * 100,
    sim(R, o) { const c = countFlips(R, 100, 0.5); if (o) o.note = c + ' heads'; return c === 50; },
    why: 'Fifty is the single most likely count. But it competes with 49, 51, 48, 52 and many other counts that are nearly as likely. Exactly 50 comes up only 8% of the time. Expect "about half", almost never "exactly half".' },

  { id: 'cafe-meet', c: 'geo', lvl: 3, name: 'Fifteen minutes at the café',
    q: 'Two friends each arrive at a café at a random moment between noon and 1 pm. Each waits 15 minutes, then leaves. What is the chance they meet?',
    yes: 'They met', no: 'Missed each other', x: (1 - 0.75 * 0.75) * 100,
    sim(R, o) { const a = R.u() * 60, b = R.u() * 60; const t = (m) => '12:' + String(Math.floor(m)).padStart(2, '0'); if (o) o.note = 'Arrived ' + t(a) + ' and ' + t(b); return Math.abs(a - b) < 15; },
    why: 'They miss when their arrival times differ by more than 15 minutes. Draw every pair of arrival times as a point in a square: the "miss" region is two corner triangles that together make a square three-quarters as wide. That is 9/16 of the area, so they meet 7/16 of the time: 43.75%.' },

  { id: 'double-six', c: 'once', lvl: 2, name: 'The Chevalier\'s bet',
    q: 'Roll a pair of dice 24 times. What is the chance of at least one double six?',
    yes: 'Double six', no: 'No double six', x: (1 - Math.pow(35 / 36, 24)) * 100,
    sim(R, o) { for (let i = 1; i <= 24; i++) if (R.die() === 6 && R.die() === 6) { if (o) o.note = 'Double six on roll ' + i; return true; } if (o) o.note = '24 rolls, no double six'; return false; },
    why: 'It feels like the one-six-in-four-rolls bet: 24 tries at a 1-in-36 shot. But (35/36)²⁴ ≈ 50.9%, so double six appears only 49.1% of the time. The gap puzzled the gambler Chevalier de Méré, who took it to Pascal in 1654. The letters that followed founded probability theory.' },

  { id: 'two-kids', c: 'flip', lvl: 3, name: 'At least one girl',
    q: 'A family has two children. You learn that at least one of them is a girl. What is the chance both are girls?',
    yes: 'Two girls', no: 'One of each', x: 100 / 3,
    sim(R, o) { for (;;) { const a = R.u() < 0.5, b = R.u() < 0.5; if (a || b) { if (o) o.note = 'Older: ' + (a ? 'girl' : 'boy') + ', younger: ' + (b ? 'girl' : 'boy'); return a && b; } } },
    why: 'Two children come in four equally likely orders: girl-girl, girl-boy, boy-girl, boy-boy. "At least one girl" rules out only boy-boy. Of the three orders left, one is girl-girl: 1 in 3. Each run here picks a random two-child family with at least one girl.' },

  { id: 'tennis-game', c: 'edge', lvl: 3, name: 'The 55% player',
    q: 'You win 55% of the points against your tennis rival. A game goes to the first player with 4 points and a 2-point lead. What is the chance you win a game?',
    yes: 'Won the game', no: 'Lost the game', x: tennisGame(0.55) * 100,
    sim(R, o) { let a = 0, b = 0; while (!((a >= 4 || b >= 4) && Math.abs(a - b) >= 2)) { if (R.u() < 0.55) a++; else b++; } if (o) o.note = 'Points ' + a + '–' + b; return a > b; },
    why: 'Winning 55% of points looks like a thin edge. A game needs four points and a two-point lead, so the edge gets many chances to show. It becomes a 62.3% chance per game, and by the same logic a far bigger edge per set and per match.' },

  { id: 'typos', c: 'once', lvl: 2, name: 'The clean page',
    q: 'A 300-page book contains 300 typos, scattered at random. You open it to a random page. What is the chance that page has no typos?',
    yes: 'Clean page', no: 'Has a typo', x: Math.pow(299 / 300, 300) * 100,
    sim(R, o) { let c = 0; for (let i = 0; i < 300; i++) if (R.int(300) === 0) c++; if (o) o.note = c + ' typo' + (c === 1 ? '' : 's') + ' on your page'; return c === 0; },
    why: 'Each typo lands on your page 1 time in 300, and there are 300 of them, so a page holds one typo on average. But typos fall independently: (299/300)³⁰⁰ ≈ 36.7% of pages get none, while others get two or three.' },

  { id: 'sock-drawer', c: 'draw', lvl: 2, name: 'Socks in the dark',
    q: 'A drawer holds 5 different pairs of socks, all loose. You grab 4 socks in the dark. What is the chance you are holding at least one matching pair?',
    yes: 'Matching pair', no: 'Four odd socks', x: (1 - comb(5, 4) * 16 / comb(10, 4)) * 100,
    sim(R, o) { const s = R.sample(4, 10).map((v) => v >> 1); const ok = new Set(s).size < 4; if (o) o.note = ok ? 'Found a pair' : 'Four socks, four colors'; return ok; },
    why: 'For no pair, the four socks must come from four different pairs: choose the pairs (5 ways) and one sock from each (16 ways). That is 80 of 210 possible grabs, or 38.1%. You get a matching pair 61.9% of the time.' },

  { id: 'four-doors', c: 'flip', lvl: 3, name: 'Monty\'s fourth door',
    q: 'A game show has 4 doors: one car, three goats. You pick a door. The host, who knows where the car is, opens one of the other doors to show a goat. You then switch to one of the two remaining closed doors, chosen at random. What is the chance you win the car?',
    yes: 'Car', no: 'Goat', x: 37.5,
    sim(R, o) { const car = R.int(4), pick = R.int(4); const goats = [0, 1, 2, 3].filter((d) => d !== pick && d !== car); const opened = R.pick(goats); const rest = [0, 1, 2, 3].filter((d) => d !== pick && d !== opened); const sw = R.pick(rest); if (o) o.note = pick === car ? 'First pick was the car' : 'First pick was a goat'; return sw === car; },
    why: 'Your first pick is right 1 time in 4. The other 3 times, the car is behind one of the two doors the host left closed, and you choose between them blindly: 3/4 × 1/2 = 37.5%. Sticking wins 25%, so switching still helps, only less than in the famous three-door game.' },

  { id: 'hundred-bets', c: 'edge', lvl: 2, name: 'A hundred small bets',
    q: 'A bet wins 55% of the time and pays even money. You make 100 separate $1 bets. What is the chance you finish ahead?',
    yes: 'Finished ahead', no: 'Level or behind', x: binomGE(100, 51, 0.55) * 100,
    sim(R, o) { const w = countFlips(R, 100, 0.55); const net = 2 * w - 100; if (o) o.note = w + ' wins: ' + (net >= 0 ? '+' : '−') + '$' + Math.abs(net); return w > 50; },
    why: 'You expect 55 wins, and the typical swing around that is about 5. To finish level or behind you would need 50 wins or fewer, a full swing below average. That happens 18.3% of the time, so you finish ahead 81.7% of the time.' },

  { id: 'spaghetti', c: 'geo', lvl: 3, name: 'The broken noodle',
    q: 'Snap a dry spaghetti noodle at two random points along its length. What is the chance the three pieces can form a triangle?',
    yes: 'Triangle', no: 'No triangle', x: 25,
    sim(R, o) { const u = R.u(), v = R.u(), a = Math.min(u, v), b = Math.max(u, v); const p = [a, b - a, 1 - b]; if (o) o.note = 'Pieces: ' + p.map((x) => Math.round(x * 100) + '%').join(', '); return Math.max(p[0], p[1], p[2]) < 0.5; },
    why: 'Three pieces make a triangle only if none is longer than the other two put together, which means no piece longer than half the noodle. Each of the three pieces is the too-long one a quarter of the time, and two pieces cannot both be too long. That leaves 1 − 3/4 = 25%.' },

  { id: 'early-ace', c: 'draw', lvl: 2, name: 'The first ace',
    q: 'Deal cards face up from a shuffled deck, one at a time. What is the chance an ace turns up within the first 10 cards?',
    yes: 'Ace in first 10', no: 'No ace yet', x: (1 - hyperNone(52, 4, 10)) * 100,
    sim(R, o) { const d = R.perm(52); let first = 0; for (let i = 0; i < 52; i++) if (d[i] % 13 === 0) { first = i + 1; break; } if (o) o.note = 'First ace was card ' + first; return first <= 10; },
    why: 'Flip the question: what is the chance the first ten cards hold no ace? All four aces must sit among the other 42 positions, which happens 41.3% of the time. So an ace appears in the first ten cards 58.7% of the time. On average the first ace is card 10.6.' },

  { id: 'doubling-up', c: 'walk', lvl: 3, name: 'Doubling up',
    q: 'A fair coin, even-money bets. Your system: bet $1. After a loss, double the bet. After a win you are up $1, so go back to $1. You stop when you have won $20, or when you lose six in a row (a $63 wipeout). What is the chance you walk away with the $20?',
    yes: 'Won $20', no: 'Wiped out', x: Math.pow(63 / 64, 20) * 100,
    sim(R, o) { for (let c = 0; c < 20; c++) { let lost = 0; while (lost < 6 && R.u() >= 0.5) lost++; if (lost === 6) { if (o) o.note = 'Six losses in a row after winning $' + c; return false; } } if (o) o.note = 'Twenty $1 wins, no wipeout'; return true; },
    why: 'Each round wins $1 unless you lose six flips in a row, which happens 1 time in 64. Banking $20 means surviving 20 rounds: (63/64)²⁰ ≈ 73%. The other 27% of the time you lose $63, less whatever you had won. Average it out and the system makes exactly nothing.' },

  { id: 'weekday', c: 'clash', lvl: 1, name: 'Born on a Tuesday',
    q: 'Six coworkers compare birthdays. What is the chance at least two of them were born on the same day of the week?',
    yes: 'Shared weekday', no: 'All different', x: (1 - noClash(6, 7)) * 100,
    sim(R, o) { const ok = anyClash(R, 6, 7); if (o) o.note = ok ? 'Two share a weekday' : 'Six different weekdays'; return ok; },
    why: 'Six people, seven weekdays. All six different: 6/7 × 5/7 × 4/7 × 3/7 × 2/7 ≈ 4.3%. A shared weekday is close to certain: 95.7%.' },

  { id: 'bus-wait', c: 'wait', lvl: 4, name: 'Waiting for the bus',
    q: 'Buses on your route come every 10 minutes on average, but at completely random times, with no schedule. You walk up to the stop at a random moment. What is the chance you wait more than 10 minutes?',
    yes: 'Waited 10+ min', no: 'Under 10 min', x: Math.exp(-1) * 100,
    sim(R, o) { const T = R.u() * 100; let t = 0; for (;;) { t += R.exp(10); if (t > T) { const w = t - T; if (o) o.note = 'Waited ' + w.toFixed(1) + ' minutes'; return w > 10; } } },
    why: 'If buses came exactly every 10 minutes you would never wait more than 10. Random arrivals bunch up and leave long gaps, and you are more likely to turn up during a long gap because long gaps fill more of the day. Your wait tops 10 minutes 36.8% of the time, and your average wait is the full 10 minutes, not 5.' },

  { id: 'five-cards-pair', c: 'draw', lvl: 2, name: 'Any pair',
    q: 'You are dealt 5 cards from a shuffled deck. What is the chance at least two of them have the same rank?',
    yes: 'Pair or better', no: 'Five different ranks', x: (1 - comb(13, 5) * 1024 / comb(52, 5)) * 100,
    sim(R, o) { const r = R.sample(5, 52).map((c) => c % 13); const ok = new Set(r).size < 5; if (o) o.note = ok ? 'Matched ranks' : 'Five different ranks'; return ok; },
    why: 'For five cards to all differ in rank, each new card must dodge the ranks already out: 48/51 × 44/50 × 40/49 × 36/48 ≈ 50.7%. A hand holds at least a pair 49.3% of the time, very nearly a coin flip.' },

  { id: 'game-seven', c: 'edge', lvl: 2, name: 'Game seven',
    q: 'Two evenly matched teams play a best-of-seven series. What is the chance it goes all the way to a seventh game?',
    yes: 'Went to game 7', no: 'Ended early', x: comb(6, 3) / 64 * 100,
    sim(R, o) { let a = 0, b = 0; while (a < 4 && b < 4) { if (R.u() < 0.5) a++; else b++; } if (o) o.note = 'Series ended 4–' + Math.min(a, b); return a + b === 7; },
    why: 'A series reaches game 7 only if the first six games split 3–3. For even teams that is 20 of the 64 equally likely ways six games can go: 31.25%.' },

  { id: 'rocket', c: 'once', lvl: 1, name: 'Twenty parts',
    q: 'A rocket has 20 critical parts. Each works 99% of the time, independently, and all 20 must work. What is the chance of a clean launch?',
    yes: 'Clean launch', no: 'A part failed', x: Math.pow(0.99, 20) * 100,
    sim(R, o) { let bad = 0; for (let i = 0; i < 20; i++) if (R.u() >= 0.99) bad++; if (o) o.note = bad ? bad + ' part' + (bad > 1 ? 's' : '') + ' failed' : 'All 20 parts worked'; return bad === 0; },
    why: 'Each part works 99% of the time, but all twenty must work at once: 0.99²⁰ ≈ 81.8%. Nearly one launch in five has a critical failure. Reliability multiplies, so a complex system needs parts far better than the system has to be.' },

  { id: 'ten-dates', c: 'trick', lvl: 4, name: 'Ten first dates',
    q: 'You will meet 10 potential partners in random order, and you cannot go back to one you passed on. Your rule: pass on the first 3 no matter what, then commit to the first person better than all before. What is the chance you end up with the very best of the 10?',
    yes: 'Got the best', no: 'Settled for less', x: secretary(10, 3) * 100,
    sim(R, o) { const v = R.perm(10); const bench = Math.max(v[0], v[1], v[2]); let chosen = v[9]; for (let i = 3; i < 10; i++) if (v[i] > bench) { chosen = v[i]; break; } if (o) o.note = 'Ended up with number ' + (10 - chosen) + ' of 10'; return chosen === 9; },
    why: 'You fail if the best match is among the first three (30%), or if someone good but not best comes along before the best one does. Working through the cases gives 39.9%, close to the most any strategy can manage. The famous rule: let the first 37% go by, then take the next one who beats them all.' },

  { id: 'four-kids', c: 'edge', lvl: 2, name: 'Two and two',
    q: 'A family has 4 children. What is the chance of exactly 2 boys and 2 girls?',
    yes: 'Two and two', no: 'Lopsided', x: 37.5,
    sim(R, o) { const g = countFlips(R, 4, 0.5); if (o) o.note = g + ' girl' + (g === 1 ? '' : 's') + ', ' + (4 - g) + ' boy' + (g === 3 ? '' : 's'); return g === 2; },
    why: 'Four children come in 16 equally likely boy-girl orders. Six of them are two-and-two: 37.5%. A 3–1 split in either direction covers eight orders, so a lopsided family is more likely than a balanced one.' },

  { id: 'overbooked', c: 'edge', lvl: 3, name: 'The overbooked flight',
    q: 'An airline sells 105 tickets for a flight with 100 seats. Each ticket holder shows up 95% of the time, independently. What is the chance more people show up than there are seats?',
    yes: 'Too many showed', no: 'Everyone fits', x: binomGE(105, 101, 0.95) * 100,
    sim(R, o) { const c = countFlips(R, 105, 0.95); if (o) o.note = c + ' passengers showed up'; return c > 100; },
    why: 'On average 99.75 of the 105 ticket holders show up, just under the 100 seats. The count typically swings by about 2 either way, so going over is common: 39.2%. The airline is betting on an average and paying out on the swings.' },

  { id: 'carnival-dice', c: 'once', lvl: 1, name: 'The carnival booth',
    q: 'A carnival game: you bet on the number 6. Three dice are rolled, and you win if at least one shows your number. What is the chance you win?',
    yes: 'Your number', no: 'Missed', x: (1 - Math.pow(5 / 6, 3)) * 100,
    sim(R, o) { const r = [R.die(), R.die(), R.die()]; if (o) o.note = 'Rolled ' + r.join(' '); return r.indexOf(6) >= 0; },
    why: 'Three dice, three chances at 1 in 6. That sounds like a coin flip, and it is not: (5/6)³ ≈ 57.9% of rolls miss your number completely. You win 42.1% of the time. This is the old carnival game Chuck-a-luck, and the booth always came out ahead.' },

  { id: 'circle-center', c: 'geo', lvl: 4, name: 'Three points on a circle',
    q: 'Pick three random points on a circle and join them into a triangle. What is the chance the triangle contains the center of the circle?',
    yes: 'Center inside', no: 'Center outside', x: 25,
    sim(R, o) { const a = [R.u(), R.u(), R.u()].sort((x, y) => x - y); const g = Math.max(a[1] - a[0], a[2] - a[1], 1 - a[2] + a[0]); if (o) o.note = 'Biggest empty arc: ' + Math.round(g * 360) + '°'; return g < 0.5; },
    why: 'The triangle misses the center exactly when all three points fit inside one half of the circle. That happens 3 times in 4. So the center lands inside the triangle only 25% of the time.' },

  { id: 'zodiac', c: 'clash', lvl: 2, name: 'Five star signs',
    q: 'Five people sit down to dinner. What is the chance at least two of them share a zodiac sign? (Treat the 12 signs as equally likely.)',
    yes: 'Shared sign', no: 'All different', x: (1 - noClash(5, 12)) * 100,
    sim(R, o) { const ok = anyClash(R, 5, 12); if (o) o.note = ok ? 'Two share a sign' : 'Five different signs'; return ok; },
    why: 'All five signs different: 11/12 × 10/12 × 9/12 × 8/12 ≈ 38.2%. So at a table of five, two people share a sign 61.8% of the time. With only 12 options, collisions arrive early.' },

  { id: 'four-heads', c: 'streak', lvl: 3, name: 'Four heads in a row',
    q: 'Flip a fair coin 20 times. What is the chance of at least one run of 4 or more heads in a row?',
    yes: 'Run of 4+ heads', no: 'No such run', x: runAtLeast(20, 4, 0.5) * 100,
    sim(R, o) { let run = 0, best = 0; for (let i = 0; i < 20; i++) { if (R.u() < 0.5) { run++; if (run > best) best = run; } else run = 0; } if (o) o.note = 'Longest run of heads: ' + best; return best >= 4; },
    why: 'Twenty flips hold 17 places where a run of four could start, and the runs overlap in messy ways, so intuition has little to hold on to. The exact count gives 47.8%. Streaks like this are normal in random data, which is why they prove so little.' },

  { id: 'raffle', c: 'draw', lvl: 2, name: 'Ten tickets',
    q: 'A raffle sells 100 tickets and draws 3 different winners. You hold 10 tickets. What is the chance you win at least one prize?',
    yes: 'Won a prize', no: 'Won nothing', x: (1 - hyperNone(100, 10, 3)) * 100,
    sim(R, o) { const w = R.sample(3, 100).filter((t) => t < 10).length; if (o) o.note = w ? 'You won ' + w + ' prize' + (w > 1 ? 's' : '') : 'No winning ticket'; return w > 0; },
    why: 'The chance all three winners come from the other 90 tickets: 90/100 × 89/99 × 88/98 ≈ 72.7%. So your ten tickets win something 27.3% of the time. That is a little under 30%, because the draws where you win two or three prizes still only count once.' },

  { id: 'same-flips', c: 'wait', lvl: 3, name: 'Same number of flips',
    q: 'You and a friend each flip your own coin until it lands heads. What is the chance you both need exactly the same number of flips?',
    yes: 'Same count', no: 'Different', x: 100 / 3,
    sim(R, o) { let a = 1, b = 1; while (R.u() >= 0.5) a++; while (R.u() >= 0.5) b++; if (o) o.note = 'You needed ' + a + ', your friend ' + b; return a === b; },
    why: 'Look at the first flip. A quarter of the time you both get heads and finish together. Half the time only one of you does, and your counts have split. The remaining quarter you both get tails and start over as if nothing happened. So "together" versus "split" is settled at 1 to 2: one third.' },

  { id: 'guess-the-quiz', c: 'edge', lvl: 2, name: 'Guessing the quiz',
    q: 'A true/false quiz has 10 questions, and you need 7 right to pass. You guess every answer. What is the chance you pass?',
    yes: 'Passed', no: 'Failed', x: binomGE(10, 7, 0.5) * 100,
    sim(R, o) { const c = countFlips(R, 10, 0.5); if (o) o.note = c + ' of 10 right'; return c >= 7; },
    why: 'You need 7, 8, 9 or 10 right from ten coin-flip answers. Those cover 176 of the 1,024 possible answer sheets: 17.2%. About one pure guesser in six passes, which says something about ten-question quizzes.' },

  { id: 'needle', c: 'geo', lvl: 4, name: 'Buffon\'s needle',
    q: 'A floor is ruled with parallel lines, spaced exactly one needle-length apart. You drop a needle at random. What is the chance it lands crossing a line?',
    yes: 'Crosses a line', no: 'Lands between', x: 200 / Math.PI,
    sim(R, o) { const d = R.u() * 0.5, th = R.u() * Math.PI / 2; const hit = d <= 0.5 * Math.sin(th); if (o) o.note = 'Needle angle ' + Math.round(th * 180 / Math.PI) + '° to the lines'; return hit; },
    why: 'The answer is 2/π ≈ 63.7%. Whether the needle crosses depends on its angle and on how far its middle sits from the nearest line, and averaging over all angles brings π into it. Drop enough needles and you can estimate π from the crossing rate.' },

  { id: 'four-aces', c: 'draw', lvl: 3, name: 'Aces on one side',
    q: 'Shuffle a deck and cut it into two halves of exactly 26 cards. What is the chance all four aces are in the same half?',
    yes: 'Same half', no: 'Split up', x: 2 * comb(26, 4) / comb(52, 4) * 100,
    sim(R, o) { const pos = R.sample(4, 52); const top = pos.filter((p) => p < 26).length; if (o) o.note = 'Aces split ' + top + '–' + (4 - top); return top === 0 || top === 4; },
    why: 'Follow the aces one at a time. Wherever the first lands, the second joins its half with chance 25/51, the third 24/50 and the fourth 23/49. Multiply them: 11%.' },

  { id: 'lotto-one', c: 'draw', lvl: 2, name: 'Matching one number',
    q: 'A lottery draws 6 numbers from 1 to 49. You pick 6 numbers. What is the chance you match at least one of the numbers drawn?',
    yes: 'Matched 1+', no: 'Matched none', x: (1 - hyperNone(49, 6, 6)) * 100,
    sim(R, o) { const m = R.sample(6, 49).filter((n) => n < 6).length; if (o) o.note = 'Matched ' + m + ' number' + (m === 1 ? '' : 's'); return m > 0; },
    why: 'Missing all six means every drawn number comes from the 43 you did not pick: about 43.6%. So you match at least one number 56.4% of the time, which is why lottery tickets so often feel close.' },

  { id: 'ten-free-throws', c: 'once', lvl: 1, name: 'Ten in a row',
    q: 'A basketball player makes 80% of her free throws. She takes 10. What is the chance she makes all 10?',
    yes: 'Perfect 10', no: 'Missed some', x: Math.pow(0.8, 10) * 100,
    sim(R, o) { const c = countFlips(R, 10, 0.8); if (o) o.note = 'Made ' + c + ' of 10'; return c === 10; },
    why: '0.8 multiplied by itself ten times is about 0.107. An 80% shooter goes 10 for 10 only about one time in nine. Being good on each try does not make a perfect run likely.' },

  { id: 'four-dice', c: 'clash', lvl: 1, name: 'Four different dice',
    q: 'Roll 4 dice. What is the chance all four show different numbers?',
    yes: 'All different', no: 'A repeat', x: noClash(4, 6) * 100,
    sim(R, o) { const r = [R.die(), R.die(), R.die(), R.die()]; if (o) o.note = 'Rolled ' + r.join(' '); return new Set(r).size === 4; },
    why: '6/6 × 5/6 × 4/6 × 3/6 ≈ 27.8%. Nearly three rolls in four show a repeated number. Four dice make six different pairs, and each pair matches 1 time in 6.' },

  { id: 'flush-draw', c: 'draw', lvl: 2, name: 'The flush draw',
    q: 'In poker you hold four hearts with two cards still to come. Of the 47 cards you have not seen, 9 are hearts. What is the chance at least one of the next two cards is a heart?',
    yes: 'Made the flush', no: 'Missed', x: (1 - hyperNone(47, 9, 2)) * 100,
    sim(R, o) { const h = R.sample(2, 47).filter((c) => c < 9).length; if (o) o.note = h ? 'Caught ' + h + ' heart' + (h > 1 ? 's' : '') : 'No heart'; return h > 0; },
    why: 'The chance both cards miss: 38/47 × 37/46 ≈ 65%. So you complete the flush 35% of the time, roughly one time in three. Poker players know this number by heart.' },

  { id: 'rainy-week', c: 'edge', lvl: 2, name: 'A week of 30% days',
    q: 'The forecast gives a 30% chance of rain on each day of your 7-day trip, independently. What is the chance of 3 or more rainy days?',
    yes: '3+ rainy days', no: '2 or fewer', x: binomGE(7, 3, 0.3) * 100,
    sim(R, o) { const c = countFlips(R, 7, 0.3); if (o) o.note = c + ' rainy day' + (c === 1 ? '' : 's'); return c >= 3; },
    why: 'You expect about 2 rainy days (7 × 0.3 = 2.1). Three or more is one step above average and happens 35.3% of the time. A fully dry week is rarer than you would hope: 8.2%.' },

  { id: 'top-and-bottom', c: 'draw', lvl: 1, name: 'Top and bottom',
    q: 'Shuffle a deck. What is the chance the top card and the bottom card are the same suit?',
    yes: 'Same suit', no: 'Different suits', x: 12 / 51 * 100,
    sim(R, o) { const s = R.sample(2, 52); const ok = Math.floor(s[0] / 13) === Math.floor(s[1] / 13); if (o) o.note = ok ? 'Same suit' : 'Different suits'; return ok; },
    why: 'Whatever the top card is, 12 of the other 51 cards share its suit. The bottom card matches 12/51 of the time: 23.5%, a shade under 25% because the top card used up one of its own suit. Sometimes the obvious answer is nearly right.' },

  { id: 'blackjack', c: 'draw', lvl: 2, name: 'A natural',
    q: 'You are dealt 2 cards from a fresh 52-card deck. What is the chance of a blackjack: an ace together with a 10, jack, queen or king?',
    yes: 'Blackjack', no: 'Something else', x: 2 * 4 * 16 / (52 * 51) * 100,
    sim(R, o) { const s = R.sample(2, 52).map((c) => c % 13); const ok = (s[0] === 0 && s[1] >= 9) || (s[1] === 0 && s[0] >= 9); if (o) o.note = ok ? 'Ace and a ten-card' : 'No blackjack'; return ok; },
    why: 'You need one of 4 aces and one of 16 ten-value cards, in either order: 2 × 4/52 × 16/51 ≈ 4.8%. About one hand in 21, fittingly.' },

  { id: 'four-at-bats', c: 'once', lvl: 1, name: 'Four at-bats',
    q: 'A baseball player gets a hit in 30% of his at-bats. He comes up 4 times in a game. What is the chance he gets at least one hit?',
    yes: 'Got a hit', no: 'Hitless', x: (1 - Math.pow(0.7, 4)) * 100,
    sim(R, o) { const c = countFlips(R, 4, 0.3); if (o) o.note = c + ' hit' + (c === 1 ? '' : 's') + ' in 4 at-bats'; return c > 0; },
    why: 'A hitless game needs four outs in a row: 0.7⁴ ≈ 24%. So a .300 hitter gets at least one hit in 76% of four-at-bat games. "Fails 70% of the time" and "gets a hit most games" are both true.' },

  { id: 'all-one-color', c: 'draw', lvl: 2, name: 'All red or all black',
    q: 'You are dealt 5 cards from a shuffled deck. What is the chance all five are the same color (all red or all black)?',
    yes: 'One color', no: 'Mixed', x: 2 * comb(26, 5) / comb(52, 5) * 100,
    sim(R, o) { const r = R.sample(5, 52).filter((c) => c < 26).length; if (o) o.note = r + ' red, ' + (5 - r) + ' black'; return r === 0 || r === 5; },
    why: 'The first card sets the color. Each card after it must match: 25/51 × 24/50 × 23/49 × 22/48 ≈ 5.1%. About one hand in twenty.' },

  { id: 'birth-month', c: 'clash', lvl: 2, name: 'Four friends, twelve months',
    q: 'Four friends compare birthdays. What is the chance at least two of them were born in the same month? (Treat the 12 months as equally likely.)',
    yes: 'Shared month', no: 'All different', x: (1 - noClash(4, 12)) * 100,
    sim(R, o) { const ok = anyClash(R, 4, 12); if (o) o.note = ok ? 'Two share a month' : 'Four different months'; return ok; },
    why: 'All four months different: 11/12 × 10/12 × 9/12 ≈ 57.3%. So two of the four share a birth month 42.7% of the time.' },

  { id: 'three-dice-match', c: 'clash', lvl: 1, name: 'Three dice, any match',
    q: 'Roll 3 dice. What is the chance at least two of them show the same number?',
    yes: 'A match', no: 'All different', x: (1 - noClash(3, 6)) * 100,
    sim(R, o) { const r = [R.die(), R.die(), R.die()]; if (o) o.note = 'Rolled ' + r.join(' '); return new Set(r).size < 3; },
    why: 'All three different: 5/6 × 4/6 ≈ 55.6%. So at least two dice match 44.4% of the time. Three dice make three pairs, and each pair matches 1 time in 6.' },
];
const BANK_BY_ID = {}; BANK.forEach((p) => { BANK_BY_ID[p.id] = p; });

/* ------------------------------------------------------ drill generators */
/* Each generator takes a parameter RNG and returns {q, yes, no, x (percent), sim, why}. */
const GEN = {
  once(P) {
    const t = P.int(6);
    if (t === 0) { const N = P.pick([20, 50, 100, 200]); const n = Math.round(N * P.pick([0.5, 1, 1.5, 2])); const p = 1 / N;
      return { q: 'A game drops a rare skin from 1 in ' + N + ' loot boxes. You open ' + n + '. What is the chance you get at least one?', yes: 'Got one', no: 'Nothing', x: (1 - Math.pow(1 - p, n)) * 100,
        sim: (R) => { for (let i = 0; i < n; i++) if (R.u() < p) return true; return false; },
        why: 'Each box misses ' + (N - 1) + ' times in ' + N + '. Missing ' + n + ' times in a row: (' + (N - 1) + '/' + N + ')^' + n + ' ≈ ' + pct(Math.pow(1 - p, n)) + '. Subtract from 100%.' }; }
    if (t === 1) { const n = 2 + P.int(9);
      return { q: 'Roll a die ' + n + ' times. What is the chance of at least one six?', yes: 'A six', no: 'No six', x: (1 - Math.pow(5 / 6, n)) * 100,
        sim: (R) => { for (let i = 0; i < n; i++) if (R.int(6) === 5) return true; return false; },
        why: 'No six in ' + n + ' rolls: (5/6)^' + n + ' ≈ ' + pct(Math.pow(5 / 6, n)) + '. At least one six is the rest.' }; }
    if (t === 2) { const N = P.pick([50, 100, 200]); const Y = P.pick([10, 20, 30, 50]); const p = 1 / N;
      return { q: 'A region has a 1-in-' + N + ' chance of a major earthquake in any given year. What is the chance of at least one in the next ' + Y + ' years?', yes: 'Earthquake', no: 'Quiet', x: (1 - Math.pow(1 - p, Y)) * 100,
        sim: (R) => { for (let i = 0; i < Y; i++) if (R.u() < p) return true; return false; },
        why: Y + ' quiet years in a row: (' + (N - 1) + '/' + N + ')^' + Y + ' ≈ ' + pct(Math.pow(1 - p, Y)) + '. Subtract from 100%.' }; }
    if (t === 3) { const n = P.pick([5, 8, 10, 15, 20, 30]); const r = P.pick([95, 98, 99]); const p = r / 100;
      return { q: 'A machine is a chain of ' + n + ' parts. Each part works ' + r + '% of the time, independently, and the machine needs all of them. What is the chance the machine works?', yes: 'Works', no: 'Breaks', x: Math.pow(p, n) * 100,
        sim: (R) => { for (let i = 0; i < n; i++) if (R.u() >= p) return false; return true; },
        why: 'All ' + n + ' parts must work at once: ' + p + '^' + n + ' ≈ ' + pct(Math.pow(p, n)) + '. Reliability multiplies.' }; }
    if (t === 4) { const n = 3 + P.int(6); const r = P.pick([70, 80, 90]); const p = r / 100;
      return { q: 'A ' + r + '% free-throw shooter takes ' + n + ' shots. What is the chance she makes every one?', yes: 'Perfect', no: 'Missed some', x: Math.pow(p, n) * 100,
        sim: (R) => { for (let i = 0; i < n; i++) if (R.u() >= p) return false; return true; },
        why: p + ' multiplied by itself ' + n + ' times is about ' + pct(Math.pow(p, n)) + '.' }; }
    const N = P.pick([10, 20, 25]); const n = P.pick([10, 20, 30, 40]); const p = 1 / N;
    return { q: 'Each cold call lands a meeting 1 time in ' + N + '. You make ' + n + ' calls. What is the chance you land at least one meeting?', yes: 'Got a meeting', no: 'No luck', x: (1 - Math.pow(1 - p, n)) * 100,
      sim: (R) => { for (let i = 0; i < n; i++) if (R.u() < p) return true; return false; },
      why: n + ' misses in a row: (' + (N - 1) + '/' + N + ')^' + n + ' ≈ ' + pct(Math.pow(1 - p, n)) + '. At least one meeting is the rest.' };
  },

  clash(P) {
    const t = P.int(5);
    let n, d, q, yes = 'A match', no = 'All different';
    if (t === 0) { n = P.pick([10, 12, 15, 18, 20, 23, 25, 28, 35, 40, 45, 50]); d = 365; q = n + ' people are in a room. What is the chance at least two share a birthday? (Ignore leap years.)'; }
    else if (t === 1) { n = 3 + P.int(6); d = P.pick([10, 20, 50, 100]); q = n + ' friends each secretly pick a whole number from 1 to ' + d + '. What is the chance at least two pick the same number?'; }
    else if (t === 2) { n = 2 + P.int(4); d = 6; q = 'Roll ' + n + ' dice. What is the chance at least two show the same number?'; }
    else if (t === 3) { n = P.pick([15, 20, 25, 30, 40, 50, 60]); d = 1000; q = 'A gym gives each of its ' + n + ' new members a random 3-digit locker code (000 to 999). What is the chance at least two get the same code?'; }
    else { n = 3 + P.int(4); d = 12; q = n + ' people compare birth months. What is the chance at least two share a month? (Treat months as equally likely.)'; }
    const none = noClash(n, d);
    return { q, yes, no, x: (1 - none) * 100, sim: (R) => anyClash(R, n, d),
      why: 'All ' + n + ' different: ' + d + '/' + d + ' × ' + (d - 1) + '/' + d + ' × … × ' + (d - n + 1) + '/' + d + ' ≈ ' + pct(none) + '. A match is the rest. ' + n + ' items make ' + (n * (n - 1) / 2) + ' pairs.' };
  },

  draw(P) {
    const t = P.int(4);
    if (t === 0) { const N = P.pick([50, 100, 200]); const K = P.pick([5, 10, 20]); const n = P.pick([2, 3, 5]); const none = hyperNone(N, K, n);
      return { q: 'A raffle sells ' + N + ' tickets and draws ' + n + ' different winners. You hold ' + K + ' tickets. What is the chance you win at least one prize?', yes: 'Won', no: 'Nothing', x: (1 - none) * 100,
        sim: (R) => R.sample(n, N).some((v) => v < K),
        why: 'All ' + n + ' winners come from the other ' + (N - K) + ' tickets with chance ' + pct(none) + ' (multiply ' + (N - K) + '/' + N + ', ' + (N - K - 1) + '/' + (N - 1) + ', and so on). You win something the rest of the time.' }; }
    if (t === 1) { const kind = P.pick([{ K: 4, w: 'an ace' }, { K: 13, w: 'a heart' }, { K: 12, w: 'a face card (jack, queen or king)' }]); const n = 2 + P.int(6); const none = hyperNone(52, kind.K, n);
      return { q: 'You are dealt ' + n + ' cards from a shuffled deck. What is the chance at least one is ' + kind.w + '?', yes: 'At least one', no: 'None', x: (1 - none) * 100,
        sim: (R) => R.sample(n, 52).some((v) => v < kind.K),
        why: 'No such card in ' + n + ' draws: ' + (52 - kind.K) + '/52 × ' + (51 - kind.K) + '/51 × … ≈ ' + pct(none) + '. Subtract from 100%.' }; }
    if (t === 2) { const N = P.pick([20, 50]); const K = P.pick([2, 3, 5]); const n = P.pick([3, 5, 10]); const none = hyperNone(N, K, n);
      return { q: 'A box of ' + N + ' phones contains ' + K + ' faulty ones. An inspector tests ' + n + ' phones picked at random. What is the chance she finds at least one faulty phone?', yes: 'Caught one', no: 'All passed', x: (1 - none) * 100,
        sim: (R) => R.sample(n, N).some((v) => v < K),
        why: 'All ' + n + ' tested phones are good with chance ' + pct(none) + ' (' + (N - K) + '/' + N + ' × ' + (N - K - 1) + '/' + (N - 1) + ' × …). She catches a fault the rest of the time.' }; }
    const a = 2 + P.int(7), b = 2 + P.int(7); const same = (comb(a, 2) + comb(b, 2)) / comb(a + b, 2);
    return { q: 'A bag holds ' + a + ' red marbles and ' + b + ' blue ones. You pull out two without looking. What is the chance they are the same color?', yes: 'Same color', no: 'One of each', x: same * 100,
      sim: (R) => { const s = R.sample(2, a + b); return (s[0] < a) === (s[1] < a); },
      why: 'Of the ' + comb(a + b, 2) + ' possible pairs, ' + comb(a, 2) + ' are two reds and ' + comb(b, 2) + ' are two blues: ' + pct(same) + '.' };
  },

  streak(P) {
    const t = P.int(4);
    if (t === 0) { const n = P.pick([10, 15, 20, 30, 50]); const k = P.pick([3, 4, 5]); const x = runAtLeast(n, k, 0.5);
      return { q: 'Flip a fair coin ' + n + ' times. What is the chance of at least one run of ' + k + ' or more heads in a row?', yes: 'Run of ' + k + '+', no: 'No run', x: x * 100,
        sim: (R) => headsRun(R, n, k, 0.5),
        why: 'A run of ' + k + ' heads has ' + (n - k + 1) + ' places to start in ' + n + ' flips. The exact count gives ' + pct(x) + '.' }; }
    if (t === 1) { const n = P.pick([10, 20, 30, 50]); const k = P.pick([4, 5, 6]); const x = runEither(n, k);
      return { q: 'Flip a fair coin ' + n + ' times. What is the chance of at least one streak of ' + k + ' or more identical results in a row (heads or tails)?', yes: 'Streak of ' + k + '+', no: 'No streak', x: x * 100,
        sim: (R) => eitherRun(R, n, k),
        why: 'Either side can streak, and a streak has ' + (n - k + 1) + ' places to start. The exact count gives ' + pct(x) + '.' }; }
    if (t === 2) { const r = P.pick([70, 80]); const n = P.pick([20, 30]); const k = P.pick([2, 3]); const x = runAtLeast(n, k, 1 - r / 100);
      return { q: 'A ' + r + '% free-throw shooter takes ' + n + ' shots. What is the chance she misses ' + k + ' or more in a row at some point?', yes: k + '+ misses in a row', no: 'Never', x: x * 100,
        sim: (R) => headsRun(R, n, k, 1 - r / 100),
        why: 'Each miss has a ' + (100 - r) + '% chance, and a run of ' + k + ' can start at ' + (n - k + 1) + ' different shots. The exact count gives ' + pct(x) + '.' }; }
    const n = P.pick([10, 16, 20]); const k = P.pick([3, 4]); const x = runAtLeast(n, k, 0.4);
    return { q: 'You win 60% of your games. Over a ' + n + '-game season, what is the chance you suffer a losing streak of ' + k + ' or more?', yes: 'Losing streak', no: 'No streak', x: x * 100,
      sim: (R) => headsRun(R, n, k, 0.4),
      why: 'Even a winning player loses 40% of games, and ' + n + ' games give a ' + k + '-game skid ' + (n - k + 1) + ' places to start. The exact count gives ' + pct(x) + '.' };
  },

  edge(P) {
    const t = P.int(6);
    if (t === 0) { const g = P.pick([3, 5, 7, 9]); const r = P.pick([55, 60, 65, 70]); const x = seriesWin(g, r / 100);
      return { q: 'Your team wins ' + r + '% of single games against its rival. What is the chance it wins a best-of-' + g + ' series?', yes: 'Won the series', no: 'Lost', x: x * 100,
        sim: (R) => { const need = (g + 1) / 2; let a = 0, b = 0; while (a < need && b < need) { if (R.u() < r / 100) a++; else b++; } return a === need; },
        why: 'A longer series gives the better team more chances to show its edge. First to ' + ((g + 1) / 2) + ' wins at ' + r + '% per game comes to ' + pct(x) + '.' }; }
    if (t === 1) { const r = P.pick([52, 55, 60]); const n = P.pick([10, 20, 50, 100]); const x = binomGE(n, n / 2 + 1, r / 100);
      return { q: 'A bet wins ' + r + '% of the time and pays even money. You make ' + n + ' separate $1 bets. What is the chance you finish ahead?', yes: 'Ahead', no: 'Level or behind', x: x * 100,
        sim: (R) => countFlips(R, n, r / 100) > n / 2,
        why: 'You expect ' + (n * r / 100).toFixed(1).replace('.0', '') + ' wins and need at least ' + (n / 2 + 1) + '. The typical swing is about ' + Math.sqrt(n * r / 100 * (1 - r / 100)).toFixed(1) + ' wins. Adding up the cases gives ' + pct(x) + '.' }; }
    if (t === 2) { const c = P.pick([2, 4]); const n = P.pick([10, 12, 20]); const m = c === 2 ? Math.round(n * P.pick([0.6, 0.7])) : Math.round(n * P.pick([0.3, 0.4, 0.5])); const x = binomGE(n, m, 1 / c);
      return { q: 'A quiz has ' + n + ' questions, each with ' + c + ' choices. You need ' + m + ' right to pass and you guess every answer. What is the chance you pass?', yes: 'Passed', no: 'Failed', x: x * 100,
        sim: (R) => countFlips(R, n, 1 / c) >= m,
        why: 'Guessing gets ' + (n / c).toFixed(1).replace('.0', '') + ' right on average. Reaching ' + m + ' or more happens ' + pct(x) + ' of the time.' }; }
    if (t === 3) { const n = P.pick([4, 6, 10, 20, 50]); const x = comb(n, n / 2) / Math.pow(2, n);
      return { q: 'Flip ' + n + ' fair coins. What is the chance of exactly ' + (n / 2) + ' heads?', yes: 'Exactly half', no: 'Uneven', x: x * 100,
        sim: (R) => countFlips(R, n, 0.5) === n / 2,
        why: 'Exactly half is the most likely single count, but it shares the odds with all its neighbors. It comes up ' + pct(x) + ' of the time, and the share shrinks as the number of coins grows.' }; }
    if (t === 4) { const n = P.pick([5, 7, 10]); const r = P.pick([20, 30, 40]); const k = P.pick([2, 3, 4]); const x = binomGE(n, k, r / 100);
      return { q: 'The forecast gives a ' + r + '% chance of rain on each of the next ' + n + ' days, independently. What is the chance of ' + k + ' or more rainy days?', yes: k + '+ rainy days', no: 'Fewer', x: x * 100,
        sim: (R) => countFlips(R, n, r / 100) >= k,
        why: 'You expect ' + (n * r / 100).toFixed(1) + ' rainy days. Adding up the chances of ' + k + ', ' + (k + 1) + ' and more gives ' + pct(x) + '.' }; }
    const n = P.pick([3, 5, 7]); const r = P.pick([60, 70, 80]); const x = binomGE(n, (n + 1) / 2, r / 100);
    return { q: 'A panel of ' + n + ' judges decides by majority. Each judge is right ' + r + '% of the time, independently. What is the chance the panel is right?', yes: 'Right', no: 'Wrong', x: x * 100,
      sim: (R) => countFlips(R, n, r / 100) >= (n + 1) / 2,
      why: 'The panel is right when at least ' + ((n + 1) / 2) + ' of ' + n + ' judges are. That adds up to ' + pct(x) + ', better than one judge at ' + r + '%.' };
  },

  flip(P) {
    const t = P.int(4);
    if (t === 0) { const prev = P.pick([0.5, 1, 2, 5, 10]); const sens = P.pick([80, 90, 95, 99]); const fp = P.pick([1, 2, 5, 10]);
      const a = prev / 100 * sens / 100, b = (1 - prev / 100) * fp / 100; const x = a / (a + b);
      return { q: 'A condition affects ' + prev + '% of people. A test catches ' + sens + '% of real cases and wrongly flags ' + fp + '% of healthy people. Someone tests positive. What is the chance they really have the condition?', yes: 'Really has it', no: 'False alarm', x: x * 100,
        sim: (R) => { for (;;) { const s = R.u() < prev / 100; if (s ? R.u() < sens / 100 : R.u() < fp / 100) return s; } },
        why: 'Out of 10,000 people, ' + num(Math.round(prev * 100)) + ' have it and about ' + num(Math.round(a * 10000)) + ' of them test positive. About ' + num(Math.round(b * 10000)) + ' healthy people test positive too. True positives are ' + num(Math.round(a * 10000)) + ' of ' + num(Math.round((a + b) * 10000)) + ': ' + pct(x) + '.' }; }
    if (t === 1) { const sp = P.pick([20, 40, 60]); const hit = P.pick([90, 95, 99]); const fp = P.pick([1, 2, 5]);
      const a = sp / 100 * hit / 100, b = (1 - sp / 100) * fp / 100; const x = b / (a + b);
      return { q: sp + '% of your incoming email is spam. Your filter flags ' + hit + '% of spam and wrongly flags ' + fp + '% of real mail. A message lands in the spam folder. What is the chance it is a real message?', yes: 'Real mail', no: 'Spam', x: x * 100,
        sim: (R) => { for (;;) { const s = R.u() < sp / 100; if (s ? R.u() < hit / 100 : R.u() < fp / 100) return !s; } },
        why: 'Of 10,000 emails, ' + num(Math.round(a * 10000)) + ' are spam that gets flagged and ' + num(Math.round(b * 10000)) + ' are real messages flagged by mistake. Real mail is ' + num(Math.round(b * 10000)) + ' of ' + num(Math.round((a + b) * 10000)) + ' flagged: ' + pct(x) + '.' }; }
    if (t === 2) { const base = P.pick([10, 15, 20, 30]); const rel = P.pick([70, 80, 90]);
      const a = base / 100 * rel / 100, b = (1 - base / 100) * (1 - rel / 100); const x = a / (a + b);
      return { q: base + '% of a city\'s taxis are blue and the rest are green. A witness to a night-time accident says the taxi was blue. This witness names the right color ' + rel + '% of the time. What is the chance the taxi really was blue?', yes: 'Really blue', no: 'Green', x: x * 100,
        sim: (R) => { for (;;) { const bl = R.u() < base / 100; if (bl ? R.u() < rel / 100 : R.u() >= rel / 100) return bl; } },
        why: 'Of 1,000 taxis, ' + (base * 10) + ' are blue and the witness would call ' + Math.round(a * 1000) + ' of them blue. The witness would also call ' + Math.round(b * 1000) + ' green taxis blue. Right "blue" reports: ' + Math.round(a * 1000) + ' of ' + Math.round((a + b) * 1000) + ', or ' + pct(x) + '.' }; }
    const n = P.pick([5, 10, 20, 50]); const k = 2 + P.int(4); const x = 1 / (1 + (n - 1) / Math.pow(2, k));
    return { q: 'A drawer holds ' + n + ' coins. One is double-headed and the rest are fair. You take one at random, flip it ' + k + ' times and get heads every time. What is the chance you are holding the double-headed coin?', yes: 'Double-headed', no: 'A fair coin', x: x * 100,
      sim: (R) => { for (;;) { const trick = R.int(n) === 0; let all = true; if (!trick) for (let i = 0; i < k; i++) if (R.u() < 0.5) { all = false; break; } if (all) return trick; } },
      why: 'The trick coin always shows ' + k + ' heads. Each of the ' + (n - 1) + ' fair coins does so 1 time in ' + Math.pow(2, k) + '. Weigh 1 against ' + (n - 1) + '/' + Math.pow(2, k) + ': the trick coin accounts for ' + pct(x) + ' of the all-heads runs.' };
  },

  wait(P) {
    const t = P.int(4);
    if (t === 0) { const m = 3 + P.int(4); const n = m + P.int(2 * m + 1); const x = couponDone(m, n); const full = (1 << m) - 1;
      return { q: 'Each cereal box hides one of ' + m + ' different toys, all equally likely. You buy ' + n + ' boxes. What is the chance you complete the set?', yes: 'Full set', no: 'Incomplete', x: x * 100,
        sim: (R) => { let mk = 0; for (let i = 0; i < n; i++) mk |= 1 << R.int(m); return mk === full; },
        why: 'The last toys are the slow ones: with one toy missing, each box helps only 1 time in ' + m + '. A full set takes ' + (m * harmonicTail(1, m)).toFixed(1) + ' boxes on average, and ' + n + ' boxes finish it ' + pct(x) + ' of the time.' }; }
    if (t === 1) { const n = P.pick([3, 4, 6, 10, 12]); const x = Math.pow(5 / 6, n);
      return { q: 'You roll a die until you get a six. What is the chance it takes more than ' + n + ' rolls?', yes: 'More than ' + n, no: n + ' or fewer', x: x * 100,
        sim: (R) => { for (let i = 0; i < n; i++) if (R.int(6) === 5) return false; return true; },
        why: 'Taking more than ' + n + ' rolls means the first ' + n + ' all miss: (5/6)^' + n + ' ≈ ' + pct(x) + '. The average wait is 6 rolls, but long waits are common.' }; }
    if (t === 2) { const m = P.pick([10, 15, 20]); const w = P.pick([5, 10, 15, 20, 30]); const x = Math.exp(-w / m);
      return { q: 'Buses arrive at random, every ' + m + ' minutes on average, with no schedule. You reach the stop at a random moment. What is the chance you wait more than ' + w + ' minutes?', yes: 'Over ' + w + ' min', no: 'Under', x: x * 100,
        sim: (R) => { const T = R.u() * m * 10; let s = 0; for (;;) { s += R.exp(m); if (s > T) return s - T > w; } },
        why: 'With random arrivals, how long you have already waited tells you nothing, and the chance of waiting past ' + w + ' minutes is e^(−' + w + '/' + m + ') ≈ ' + pct(x) + '. Your average wait is the full ' + m + ' minutes.' }; }
    const N = P.pick([4, 5, 10, 20]); const n = P.pick([N, 2 * N, 3 * N]); const x = Math.pow(1 - 1 / N, n);
    return { q: 'Each job application you send has a 1-in-' + N + ' chance of an interview. What is the chance you have still heard nothing after ' + n + ' applications?', yes: 'Nothing yet', no: 'An interview', x: x * 100,
      sim: (R) => { for (let i = 0; i < n; i++) if (R.u() < 1 / N) return false; return true; },
      why: n + ' misses in a row: (' + (N - 1) + '/' + N + ')^' + n + ' ≈ ' + pct(x) + '. After as many tries as the odds (' + N + '), about 37% of people are still waiting.' };
  },

  walk(P) {
    const t = P.int(3);
    if (t === 0) { const a = P.pick([5, 10, 20]); const b = a * 2; const r = P.pick([45, 48, 49, 50, 52]); const x = ruin(a, b, r / 100);
      return { q: 'You have $' + a + ' and bet $1 at a time on a game you win ' + r + '% of the time. You stop at $' + b + ' or when you are broke. What is the chance you reach $' + b + '?', yes: 'Reached $' + b, no: 'Broke', x: x * 100,
        sim: (R) => { let m = a; while (m > 0 && m < b) m += R.u() < r / 100 ? 1 : -1; return m === b; },
        why: r === 50 ? 'A fair game is a pure random walk: starting halfway, you reach either end half the time.' : 'Each step tilts ' + (r > 50 ? 'for' : 'against') + ' you only slightly, but reaching $' + b + ' takes many steps and the tilt compounds: ' + pct(x) + '.' }; }
    if (t === 1) { const n = P.pick([4, 6, 8, 12, 20]); const x = comb(n, n / 2) / Math.pow(2, n);
      return { q: 'A token moves one square left or right on each of ' + n + ' coin flips. What is the chance it ends on the square where it started?', yes: 'Back at start', no: 'Elsewhere', x: x * 100,
        sim: (R) => { let p = 0; for (let i = 0; i < n; i++) p += R.u() < 0.5 ? 1 : -1; return p === 0; },
        why: 'It returns only if exactly ' + (n / 2) + ' of the ' + n + ' moves go left: ' + num(comb(n, n / 2)) + ' of ' + num(Math.pow(2, n)) + ' paths, or ' + pct(x) + '.' }; }
    const r = P.pick([55, 60]); const fr = P.pick([{ f: 0.25, w: 'a quarter' }, { f: 0.5, w: 'half' }, { f: 0.75, w: 'three quarters' }]); const n = P.pick([10, 20, 30]); const x = betFractionLoss(n, r / 100, fr.f);
    return { q: 'A coin lands your way ' + r + '% of the time. On each flip you bet ' + fr.w + ' of your current money at even odds. After ' + n + ' flips, what is the chance you have less than you started with?', yes: 'Lost money', no: 'Ahead', x: x * 100,
      sim: (R) => { let lw = 0; for (let i = 0; i < n; i++) lw += Math.log(R.u() < r / 100 ? 1 + fr.f : 1 - fr.f); return lw < -1e-12; },
      why: 'A win multiplies your money by ' + (1 + fr.f) + ' and a loss by ' + (1 - fr.f) + '. One of each leaves you with ' + pct((1 + fr.f) * (1 - fr.f), 0) + ' of what you had, so the size of the bet decides how many wins you need. Here you end up behind ' + pct(x) + ' of the time.' };
  },

  geo(P) {
    const t = P.int(5);
    if (t === 0) { const w = P.pick([5, 10, 12, 15, 20, 25, 30, 40]); const x = 1 - Math.pow(1 - w / 60, 2);
      return { q: 'Two friends each arrive at a café at a random moment between noon and 1 pm. Each waits ' + w + ' minutes, then leaves. What is the chance they meet?', yes: 'Met', no: 'Missed', x: x * 100,
        sim: (R) => Math.abs(R.u() - R.u()) * 60 < w,
        why: 'Plot the two arrival times as a point in a square. They miss in two corner triangles that together form a square ' + (60 - w) + '/60 as wide: ' + pct(Math.pow(1 - w / 60, 2)) + ' of the area. They meet the rest of the time.' }; }
    if (t === 1) { const xx = P.pick([0.55, 0.6, 0.65, 0.7, 0.75, 0.8]); const x = 3 * Math.pow(1 - xx, 2);
      return { q: 'Break a stick at two random points. What is the chance the longest of the three pieces is more than ' + (xx * 100) + '% of the stick?', yes: 'One long piece', no: 'No', x: x * 100,
        sim: (R) => { const u = R.u(), v = R.u(), a = Math.min(u, v), b = Math.max(u, v); return Math.max(a, b - a, 1 - b) > xx; },
        why: 'Any one piece is longer than ' + (xx * 100) + '% of the stick with chance (1 − ' + xx + ')² = ' + pct(Math.pow(1 - xx, 2)) + '. Three pieces, and no two can be that long at once: 3 × ' + pct(Math.pow(1 - xx, 2)) + ' = ' + pct(x) + '.' }; }
    if (t === 2) { const d = P.pick([5, 10, 15, 20, 25, 30, 40, 50]); const x = 1 - Math.pow(1 - d / 100, 2);
      return { q: 'Two friends each pick a random spot along a 100-meter beach. What is the chance they end up within ' + d + ' meters of each other?', yes: 'Within ' + d + ' m', no: 'Further apart', x: x * 100,
        sim: (R) => Math.abs(R.u() - R.u()) * 100 < d,
        why: 'Plot both spots as a point in a square. They are further apart than ' + d + ' m in two corner triangles covering ' + pct(Math.pow(1 - d / 100, 2)) + ' of the square. The rest is ' + pct(x) + '.' }; }
    if (t === 3) { const inner = P.int(2) === 0;
      if (inner) return { q: 'A dart lands at a random spot on a square board. What is the chance it lands inside the largest circle that fits on the board?', yes: 'In the circle', no: 'In a corner', x: Math.PI / 4 * 100,
        sim: (R) => { const a = R.u() - 0.5, b = R.u() - 0.5; return a * a + b * b < 0.25; },
        why: 'The circle covers π/4 of the square: about 78.5%. The four corners take the rest.' };
      const x = (4 * Math.SQRT2 - 5) / 3;
      return { q: 'A dart lands at a random spot on a square board. What is the chance it is closer to the center of the board than to the nearest edge?', yes: 'Closer to center', no: 'Closer to an edge', x: x * 100,
        sim: (R) => { const a = R.u() - 0.5, b = R.u() - 0.5; return Math.sqrt(a * a + b * b) < 0.5 - Math.max(Math.abs(a), Math.abs(b)); },
        why: 'The region closer to the center than to any edge is a small curved-sided shape around the middle, bounded by four parabolas. Its area works out to (4√2 − 5)/3 ≈ 21.9% of the board.' }; }
    const n = 3 + P.int(4); const x = n / Math.pow(2, n - 1);
    return { q: 'Pick ' + n + ' random points on a circle. What is the chance all of them fit inside some half of the circle?', yes: 'Fit in a half', no: 'Spread out', x: x * 100,
      sim: (R) => { const a = []; for (let i = 0; i < n; i++) a.push(R.u()); a.sort((p, q) => p - q); let g = 1 - a[n - 1] + a[0]; for (let i = 1; i < n; i++) g = Math.max(g, a[i] - a[i - 1]); return g >= 0.5; },
      why: 'Each point has a 1-in-' + Math.pow(2, n - 1) + ' chance of being the one that leads a half-circle containing all the others, and only one point can lead. ' + n + ' × 1/' + Math.pow(2, n - 1) + ' = ' + pct(x) + '.' };
  },

  trick(P) {
    const t = P.int(6);
    if (t === 0) { const n = P.pick([10, 50, 200]); const j = 1 + P.int(3); const who = ['last', 'second-to-last', 'third-to-last'][j - 1]; const x = j / (j + 1);
      return { q: n + ' passengers board a full ' + n + '-seat plane in order. The first sits in a random seat. Each later passenger takes their own seat if free, otherwise a random free seat. What is the chance the ' + who + ' passenger gets their own seat?', yes: 'Own seat', no: 'Wrong seat', x: x * 100,
        sim: (R) => { const taken = new Uint8Array(n); taken[R.int(n)] = 1; const target = n - j; for (let i = 1; i < target; i++) { if (!taken[i]) { taken[i] = 1; continue; } let k = R.int(n - i); for (let s = 0; s < n; s++) if (!taken[s]) { if (k === 0) { taken[s] = 1; break; } k--; } } return !taken[target]; },
        why: 'Only ' + (j + 1) + ' seats matter: the first passenger\'s own seat and the seats of the last ' + j + ' to board. The first of them to be taken at random settles it, each is equally likely, and the ' + who + ' passenger loses out in only one case: ' + j + '/' + (j + 1) + '.' }; }
    if (t === 1) { const n = 4 + P.int(7); const k = 1 + P.int(Math.min(3, n - 2)); const pos = 1 + P.int(n); const x = k / n; const ord = (v) => v + (v % 10 === 1 && v !== 11 ? 'st' : v % 10 === 2 && v !== 12 ? 'nd' : v % 10 === 3 && v !== 13 ? 'rd' : 'th');
      return { q: n + ' people draw straws one after another. ' + (k === 1 ? 'One straw is' : k + ' straws are') + ' short. You draw ' + ord(pos) + '. What is the chance you get a short straw?', yes: 'Short', no: 'Long', x: x * 100,
        sim: (R) => R.perm(n)[pos - 1] < k,
        why: 'Your place in line makes no difference. Each draw is equally likely to turn up any straw, so your chance is ' + k + ' in ' + n + ': ' + pct(x) + '.' }; }
    if (t === 2) { const n = P.pick([5, 8, 10, 12, 20]); const r = 1 + P.int(Math.floor(n / 2)); const x = secretary(n, r);
      return { q: 'You will see ' + n + ' apartments in random order and must accept or reject each on the spot. Your rule: reject the first ' + r + ', then take the first one better than all you have seen. What is the chance you get the very best apartment?', yes: 'The best', no: 'Not the best', x: x * 100,
        sim: (R) => { const v = R.perm(n); let bench = -1; for (let i = 0; i < r; i++) bench = Math.max(bench, v[i]); let ch = v[n - 1]; for (let i = r; i < n; i++) if (v[i] > bench) { ch = v[i]; break; } return ch === n - 1; },
        why: 'You win when the best apartment comes after the first ' + r + ' and nothing before it tempts you early. Adding the cases gives ' + pct(x) + '. Skipping about 37% of the options (here ' + Math.max(1, Math.round(n / Math.E)) + ') is the best you can do.' }; }
    if (t === 3) { const pats = ['HHH', 'HHT', 'HTH', 'HTT', 'THH', 'THT', 'TTH', 'TTT']; const a = P.pick(pats); let b = P.pick(pats); while (b === a) b = P.pick(pats); const x = penneyB(a, b); const sp = (s) => s.split('').map((c) => (c === 'H' ? 'Heads' : 'Tails')).join('-');
      return { q: 'We flip a coin until one of two patterns turns up. Yours is ' + sp(a) + '. Mine is ' + sp(b) + '. What is the chance mine shows up first?', yes: 'Mine first', no: 'Yours first', x: x * 100,
        sim: (R) => { let s = ''; for (;;) { s += R.u() < 0.5 ? 'H' : 'T'; const e = s.slice(-3); if (e === a) return false; if (e === b) return true; } },
        why: 'Every three-flip pattern is equally likely on any given three flips, but patterns can set each other up. Check how the end of one pattern overlaps the start of the other. Here mine comes first ' + pct(x) + ' of the time.' }; }
    if (t === 4) { const n = P.pick([10, 20, 50]); const x = 1 - harmonicTail(n / 2 + 1, n);
      return { q: n + ' prisoners, ' + n + ' boxes, each box hiding one prisoner\'s number at random. Each prisoner may open ' + (n / 2) + ' boxes, and all must find their own number. They each start at the box with their own number and follow the number inside to the next box. What is the chance they all succeed?', yes: 'All found', no: 'Someone failed', x: x * 100,
        sim: (R) => { const p = R.perm(n), seen = new Uint8Array(n); for (let i = 0; i < n; i++) { if (seen[i]) continue; let len = 0, j = i; while (!seen[j]) { seen[j] = 1; j = p[j]; len++; } if (len > n / 2) return false; } return true; },
        why: 'Everyone succeeds if the boxes contain no loop longer than ' + (n / 2) + '. A loop of length L appears with chance 1/L, so the plan fails with chance 1/' + (n / 2 + 1) + ' + … + 1/' + n + ' ≈ ' + pct(1 - x) + '.' }; }
    const d = P.pick([3, 4, 5, 10]); const h = d === 3 ? 1 : 1 + P.int(d - 2); const x = ((d - 1) / d) / (d - 1 - h);
    return { q: 'A game show has ' + d + ' doors hiding one car and ' + (d - 1) + ' goats. You pick a door. The host, who knows where the car is, opens ' + (h === 1 ? 'one other door' : h + ' other doors') + ' to show ' + (h === 1 ? 'a goat' : 'goats') + '. You switch to ' + (d - 1 - h === 1 ? 'the remaining closed door' : 'one of the remaining closed doors at random') + '. What is the chance you win the car?', yes: 'Car', no: 'Goat', x: x * 100,
      sim: (R) => { const car = R.int(d), pick = R.int(d); const closed = []; for (let i = 0; i < d; i++) if (i !== pick) closed.push(i); const goats = closed.filter((v) => v !== car); for (let i = 0; i < h; i++) { const g = goats.splice(R.int(goats.length), 1)[0]; closed.splice(closed.indexOf(g), 1); } return R.pick(closed) === car; },
      why: 'Your first pick is wrong ' + (d - 1) + ' times in ' + d + '. When it is, the car sits behind one of the ' + (d - 1 - h) + ' other door' + (d - 1 - h === 1 ? '' : 's') + ' still closed: ' + (d - 1) + '/' + d + ' × 1/' + (d - 1 - h) + ' = ' + pct(x) + '. Sticking wins only 1 in ' + d + '.' };
  },
};

function makeDrill(concept, seed) {
  /* answers too close to 0 or 100 make dull drills; re-roll deterministically */
  for (let k = 0; k < 40; k++) {
    const P = makeRng(hash32(concept + ':' + seed + ':' + k));
    const g = GEN[concept](P);
    if (g.x >= 3 && g.x <= 97) {
      return Object.assign({ id: 'gen:' + concept + ':' + seed, c: concept, lvl: 2, name: CONCEPT[concept].name, drill: true }, g);
    }
  }
  const P = makeRng(hash32(concept + ':' + seed));
  return Object.assign({ id: 'gen:' + concept + ':' + seed, c: concept, lvl: 2, name: CONCEPT[concept].name, drill: true }, GEN[concept](P));
}
function puzzleById(id) {
  if (BANK_BY_ID[id]) return BANK_BY_ID[id];
  const m = /^gen:([a-z]+):(.+)$/.exec(id || '');
  if (m && GEN[m[1]]) return makeDrill(m[1], m[2]);
  return null;
}

/* --------------------------------------------------------------- calendar */
const EPOCH = Date.UTC(2026, 11, 1); /* No. 1 = 1 Dec 2026, local calendar date */
function dayNumber(date) {
  const d = date || new Date();
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 86400000) + 1;
}
function dateOfDay(n) { const t = new Date(EPOCH + (n - 1) * 86400000); return new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()); }
function dailyPuzzle(n) {
  if (n >= 1 && n <= BANK.length) return BANK[n - 1];
  const keys = CONCEPTS.map((c) => c.key);
  const idx = ((n % keys.length) + keys.length) % keys.length;
  return makeDrill(keys[idx], 'day' + n);
}

/* ---------------------------------------------------------------- scoring */
const W_FIRST = 30, W_SECOND = 70, MAX_EVIDENCE = 200, EVIDENCE_PER_POINT = 10;
function accuracy(guess, truth) { const e = Math.abs(guess - truth); return e <= 1 ? 100 : Math.max(0, 100 - 4 * (e - 1)); }
function evidenceCost(n) { return Math.ceil(n / EVIDENCE_PER_POINT); }
function scoreRound(g1, g2, n, truth) {
  const a1 = accuracy(g1, truth), a2 = accuracy(g2, truth);
  const p1 = Math.round(a1 * W_FIRST / 100), p2 = Math.round(a2 * W_SECOND / 100), cost = evidenceCost(n);
  return { a1, a2, p1, p2, cost, n, total: Math.max(0, p1 + p2 - cost), e1: Math.abs(g1 - truth), e2: Math.abs(g2 - truth) };
}
/* The stamp tells the story of the round, not just the total. s is a scoreRound() result. */
function verdict(s) {
  if (s.n === 0 && s.total >= 88) return 'Called it cold';
  if (s.total >= 97) return 'Dead center';
  if (s.e2 > s.e1 + 3 && s.e2 > 5) return 'Talked out of it';
  if (s.e1 > 15 && s.e2 <= 5) return 'Fooled, then fixed';
  if (s.total >= 88) return 'Sharp';
  if (s.total >= 72) return 'Solid';
  if (s.total >= 50) return 'Shaky';
  if (s.total >= 25) return 'Fooled';
  return 'Way off';
}
function blocks(err) { const n = err <= 2 ? 5 : err <= 5 ? 4 : err <= 10 ? 3 : err <= 15 ? 2 : err <= 25 ? 1 : 0; return '🟩'.repeat(n) + '⬜'.repeat(5 - n); }
function wilson(h, n, z) {
  if (!n) return [0, 100];
  z = z || 1.645; const p = h / n, z2 = z * z, den = 1 + z2 / n;
  const mid = (p + z2 / (2 * n)) / den, half = z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / den;
  return [Math.max(0, (mid - half) * 100), Math.min(100, (mid + half) * 100)];
}
const LEVEL_RATING = { 1: 900, 2: 1100, 3: 1300, 4: 1500 };
function ratingAfter(rating, games, lvl, total) {
  const rp = LEVEL_RATING[lvl] || 1100, exp = 1 / (1 + Math.pow(10, (rp - rating) / 400));
  const k = games < 10 ? 48 : 32;
  return Math.round(rating + k * (total / 100 - exp));
}
function rankName(r) { return r >= 1550 ? 'Oracle' : r >= 1450 ? 'Card counter' : r >= 1300 ? 'Sharp' : r >= 1100 ? 'Regular' : 'Rookie'; }

/* Stats are always derived from the list of daily results, so merging two saves is safe. */
function deriveStats(days, today) {
  const nums = Object.keys(days).map(Number).filter((n) => days[n] && typeof days[n].sc === 'number').sort((a, b) => a - b);
  let rating = 1000, games = 0, best = 0, run = 0, prev = null, sum = 0, sumE1 = 0, sumE2 = 0, bias = 0, ev = 0;
  const hist = [];
  nums.forEach((n) => {
    const r = days[n], pz = dailyPuzzle(n);
    rating = ratingAfter(rating, games, pz.lvl, r.sc); games++;
    run = prev !== null && n === prev + 1 ? run + 1 : 1; if (run > best) best = run; prev = n;
    sum += r.sc; sumE1 += Math.abs(r.g1 - pz.x); sumE2 += Math.abs(r.g2 - pz.x); bias += r.g1 - pz.x; ev += r.n || 0;
    hist.push({ n, sc: r.sc, rating });
  });
  const streak = prev !== null && (prev === today || prev === today - 1) ? run : 0;
  return { rating, games, streak, best, avg: games ? sum / games : 0, e1: games ? sumE1 / games : 0, e2: games ? sumE2 / games : 0, bias: games ? bias / games : 0, evidence: games ? ev / games : 0, hist };
}
function mergeSaves(a, b) {
  const out = { v: 1, days: {}, arch: {}, drills: {}, member: !!((a && a.member) || (b && b.member)), sound: !!((a && a.sound) || (b && b.sound)) };
  [a, b].forEach((s) => {
    if (!s) return;
    ['days', 'arch'].forEach((k) => { Object.keys(s[k] || {}).forEach((n) => { const cur = out[k][n], nw = s[k][n]; if (!cur || (nw && (nw.t || 0) < (cur.t || 0))) out[k][n] = nw; }); });
    Object.keys(s.drills || {}).forEach((c) => { const cur = out.drills[c], nw = s.drills[c]; if (!cur || (nw.n || 0) > (cur.n || 0)) out.drills[c] = nw; });
  });
  return out;
}

function shareText(n, s, streak, site) {
  const res = { sc: s.total, e1: s.e1, e2: s.e2, n: s.n };
  const lines = ['Second Guess No. ' + n + ' · ' + res.sc + '/100 · ' + verdict(s),
    'First guess   ' + blocks(res.e1),
    'Second guess  ' + blocks(res.e2),
    res.n ? 'Bought ' + res.n + ' runs of evidence' : 'No evidence bought'];
  if (streak > 1) lines.push(streak + '-day streak');
  if (site) lines.push(site);
  return lines.join('\n');
}

const API = { makeRng, hash32, comb, binomGE, noClash, hyperNone, runAtLeast, runEither, ruin, tennisGame, seriesWin, couponDone, secretary, penneyB, betFractionLoss,
  CONCEPTS, CONCEPT, BANK, GEN, makeDrill, puzzleById, dayNumber, dateOfDay, dailyPuzzle, EPOCH,
  W_FIRST, W_SECOND, MAX_EVIDENCE, EVIDENCE_PER_POINT, accuracy, evidenceCost, scoreRound, verdict, blocks, wilson, ratingAfter, rankName, deriveStats, mergeSaves, shareText };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SG = API;
})(typeof window !== 'undefined' ? window : globalThis);
