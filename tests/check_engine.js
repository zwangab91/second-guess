/* Cross-checks every puzzle three ways: the game's exact formula, an independent exact
   computation (tests/exact.py -> exact.json), and a Monte Carlo run of the game's own simulator. */
const SG = require('../src/engine.js');
const fs = require('fs');
const exact = JSON.parse(fs.readFileSync(__dirname + '/exact.json', 'utf8'));

let fail = 0, checked = 0;
const bad = (m) => { fail++; console.log('FAIL  ' + m); };

function mc(pz, trials, seed) {
  const R = SG.makeRng(seed);
  let h = 0;
  for (let i = 0; i < trials; i++) if (pz.sim(R)) h++;
  return h / trials * 100;
}
function se(x, trials) { const p = x / 100; return Math.sqrt(Math.max(p * (1 - p), 1e-6) / trials) * 100; }

// ---- 1. curated bank
const N1 = 400000;
const ids = new Set();
SG.BANK.forEach((pz, i) => {
  checked++;
  if (ids.has(pz.id)) bad('duplicate id ' + pz.id); ids.add(pz.id);
  if (!(pz.id in exact)) { bad(pz.id + ': no independent exact value'); return; }
  if (Math.abs(pz.x - exact[pz.id]) > 1e-6) bad(pz.id + ': formula ' + pz.x + ' vs independent ' + exact[pz.id]);
  const est = mc(pz, N1, 1000 + i), s = se(pz.x, N1), z = (est - pz.x) / s;
  if (Math.abs(z) > 4.2) bad(pz.id + ': simulator ' + est.toFixed(3) + ' vs exact ' + pz.x.toFixed(3) + ' (z=' + z.toFixed(1) + ')');
  if (!SG.CONCEPT[pz.c]) bad(pz.id + ': unknown concept ' + pz.c);
  if (![1, 2, 3, 4].includes(pz.lvl)) bad(pz.id + ': level');
  if (!pz.why || pz.why.length < 60) bad(pz.id + ': explanation too short');
  if (pz.q.length > 420) bad(pz.id + ': prompt too long (' + pz.q.length + ')');
  if (pz.yes.length > 24 || pz.no.length > 24) bad(pz.id + ': jar label too long');
  // the note path must not change the outcome distribution or throw
  const R = SG.makeRng(5 + i); const o = {}; for (let k = 0; k < 200; k++) { pz.sim(R, o); if (typeof o.note !== 'string' || !o.note) { bad(pz.id + ': missing note'); break; } }
});
console.log('bank: ' + SG.BANK.length + ' puzzles, ' + N1 + ' runs each');

// ---- 2. generated drills
const N2 = 150000; let drills = 0; const seen = {};
SG.CONCEPTS.forEach((c) => {
  seen[c.key] = new Set();
  for (let s = 0; s < 70; s++) {
    const pz = SG.makeDrill(c.key, 't' + s);
    drills++; checked++;
    seen[c.key].add(pz.q);
    if (!(pz.x >= 0 && pz.x <= 100)) { bad(pz.id + ': exact out of range ' + pz.x); continue; }
    if (pz.x < 3 || pz.x > 97) bad(pz.id + ': dull answer ' + pz.x.toFixed(2));
    const est = mc(pz, N2, 77 + s), sd = se(pz.x, N2), z = (est - pz.x) / sd;
    if (Math.abs(z) > 4.2) bad(pz.id + ': simulator ' + est.toFixed(3) + ' vs exact ' + pz.x.toFixed(3) + ' (z=' + z.toFixed(1) + ')\n      ' + pz.q);
    if (/NaN|undefined|Infinity/.test(pz.q + pz.why)) bad(pz.id + ': bad text: ' + pz.q + ' | ' + pz.why);
    if (pz.yes.length > 24 || pz.no.length > 24) bad(pz.id + ': jar label too long');
    // determinism: same seed, same drill
    const again = SG.makeDrill(c.key, 't' + s); if (again.q !== pz.q || again.x !== pz.x) bad(pz.id + ': not deterministic');
    const back = SG.puzzleById(pz.id); if (!back || back.q !== pz.q) bad(pz.id + ': puzzleById round trip');
  }
  console.log('drills ' + c.key.padEnd(7) + ' ' + seen[c.key].size + ' distinct prompts in 70 seeds');
});

// ---- 3. scoring and stats
const eq = (a, b, m) => { if (a !== b) bad(m + ': got ' + a + ', want ' + b); };
eq(SG.accuracy(50, 50.7), 100, 'accuracy within 1');
eq(SG.accuracy(40, 50), 64, 'accuracy 10 off');
eq(SG.accuracy(0, 100), 0, 'accuracy floor');
eq(SG.evidenceCost(0), 0, 'cost 0'); eq(SG.evidenceCost(10), 1, 'cost 10'); eq(SG.evidenceCost(200), 20, 'cost 200');
let r = SG.scoreRound(50, 50, 0, 50); eq(r.total, 100, 'perfect round');
r = SG.scoreRound(30, 50, 50, 50.7); eq(r.p1, Math.round((100 - 4 * 19.7) * 0.3), 'first-guess points'); eq(r.p2, 70, 'second-guess points'); eq(r.cost, 5, 'cost'); eq(r.total, r.p1 + 70 - 5, 'total');
eq(SG.verdict(SG.scoreRound(50, 50, 0, 50)), 'Called it cold', 'verdict: perfect with no evidence');
eq(SG.verdict(SG.scoreRound(51, 50, 10, 50)), 'Dead center', 'verdict: near perfect with evidence');
eq(SG.verdict(SG.scoreRound(30, 93, 60, 95.45)), 'Fooled, then fixed', 'verdict: recovery');
eq(SG.verdict(SG.scoreRound(48, 70, 20, 50)), 'Talked out of it', 'verdict: second guess worse');
eq(SG.verdict(SG.scoreRound(42, 44, 30, 50)), 'Solid', 'verdict: solid');
eq(SG.verdict(SG.scoreRound(5, 10, 0, 90)), 'Way off', 'verdict: way off');
const w = SG.wilson(5, 10); if (!(w[0] > 20 && w[0] < 35 && w[1] > 65 && w[1] < 80)) bad('wilson ' + w);
// calendar: 11 Dec 2026 is No. 11 and is the deck puzzle; yesterday is bet-half
eq(SG.dayNumber(new Date(2026, 11, 11, 17, 2)), 11, 'day number today');
eq(SG.dayNumber(new Date(2026, 11, 1, 0, 0, 1)), 1, 'day number epoch');
eq(SG.dayNumber(new Date(2026, 11, 11, 23, 59, 59)), 11, 'late evening');
eq(SG.dayNumber(new Date(2026, 11, 12, 0, 0, 1)), 12, 'after midnight');
eq(SG.dailyPuzzle(11).id, 'deck-neighbors', 'today puzzle');
eq(SG.dailyPuzzle(10).id, 'bet-half', 'yesterday puzzle');
eq(SG.dateOfDay(11).getDate(), 11, 'date of day');
if (!SG.dailyPuzzle(SG.BANK.length + 5).drill) bad('dailies past the bank should be generated');
eq(SG.dailyPuzzle(500).q, SG.dailyPuzzle(500).q, 'generated daily stable');
// stats: streaks and merging
const days = { 9: { sc: 80, g1: 50, g2: 60, n: 20, t: 1 }, 10: { sc: 60, g1: 20, g2: 50, n: 0, t: 2 }, 11: { sc: 90, g1: 90, g2: 95, n: 10, t: 3 } };
let st = SG.deriveStats(days, 11); eq(st.streak, 3, 'streak'); eq(st.games, 3, 'games'); eq(st.best, 3, 'best');
st = SG.deriveStats(days, 12); eq(st.streak, 3, 'streak survives until end of next day');
st = SG.deriveStats(days, 13); eq(st.streak, 0, 'streak broken after a missed day');
st = SG.deriveStats({ 5: days[9], 11: days[11] }, 11); eq(st.streak, 1, 'gap resets streak'); eq(st.best, 1, 'best with gap');
const m = SG.mergeSaves({ days: { 9: days[9] }, arch: {}, drills: { once: { n: 2, s: 150 } } }, { days: { 9: { sc: 10, g1: 0, g2: 0, n: 0, t: 99 }, 10: days[10] }, arch: {}, drills: { once: { n: 5, s: 400 } }, member: true });
eq(m.days[9].sc, 80, 'merge keeps the earliest result for a day'); eq(Object.keys(m.days).length, 2, 'merge unions days'); eq(m.drills.once.n, 5, 'merge keeps fuller drill record'); eq(m.member, true, 'merge member');
const txt = SG.shareText(11, SG.scoreRound(30, 93, 60, 95.45), 5);
if (!/No\. 11/.test(txt) || !/60\/100/.test(txt) || /95/.test(txt) || !/Fooled, then fixed/.test(txt) || !/5-day streak/.test(txt)) bad('share text: ' + txt);
console.log(txt);

console.log('\nchecked ' + checked + ' puzzles (' + SG.BANK.length + ' curated, ' + drills + ' generated)');
console.log(fail ? fail + ' FAILURES' : 'ALL PASS');
process.exit(fail ? 1 : 0);
