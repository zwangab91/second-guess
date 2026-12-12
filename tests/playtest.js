/* Balance check: four kinds of player each play every curated daily 400 times. */
const SG = require('../src/engine.js');
const R = SG.makeRng(20261211);
const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += R.u(); return (u - 3) / Math.sqrt(0.5); };
const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
const sample = (pz, n) => { let h = 0; for (let i = 0; i < n; i++) if (pz.sim(R)) h++; return h; };
const players = {
  // gut pulled halfway to 50 with wide noise; never buys evidence
  'gut only':        (pz) => { const g = clamp(50 + (pz.x - 50) * 0.4 + gauss() * 18); return [g, g, 0]; },
  // weak gut, buys 50 runs and copies what the marbles say
  'copies the jars': (pz) => { const g = clamp(50 + (pz.x - 50) * 0.4 + gauss() * 18); const h = sample(pz, 50); return [g, clamp(h / 50 * 100), 50]; },
  // decent gut, 20 runs, blends gut and evidence
  'careful':         (pz) => { const g = clamp(pz.x + gauss() * 9); const h = sample(pz, 20); return [g, clamp(0.5 * g + 0.5 * h / 20 * 100), 20]; },
  // works it out exactly
  'works it out':    (pz) => { const g = clamp(pz.x + gauss() * 1.2); return [g, g, 0]; },
};
const T = 400;
console.log('player            avg   p10  p50  p90   rating after 63 days   top stamps');
Object.keys(players).forEach((name) => {
  const all = [], stamps = {}; let ratingSum = 0;
  for (let t = 0; t < T; t++) {
    let rating = 1000;
    SG.BANK.forEach((pz, i) => {
      const [g1, g2, n] = players[name](pz), s = SG.scoreRound(g1, g2, n, pz.x);
      all.push(s.total); const v = SG.verdict(s); stamps[v] = (stamps[v] || 0) + 1;
      rating = SG.ratingAfter(rating, i, pz.lvl, s.total);
    });
    ratingSum += rating;
  }
  all.sort((a, b) => a - b);
  const q = (p) => all[Math.floor(p * (all.length - 1))], avg = all.reduce((a, b) => a + b, 0) / all.length;
  const top = Object.entries(stamps).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => k + ' ' + Math.round(v / all.length * 100) + '%').join(', ');
  const r = Math.round(ratingSum / T);
  console.log(name.padEnd(17), avg.toFixed(1).padStart(5), String(q(0.1)).padStart(4), String(q(0.5)).padStart(4), String(q(0.9)).padStart(4), '  ', String(r).padStart(5), SG.rankName(r).padEnd(13), top);
});
// which dailies fool the weak gut most / least
const fooled = SG.BANK.map((pz) => { let s = 0; for (let t = 0; t < 300; t++) { const g = clamp(50 + (pz.x - 50) * 0.4 + gauss() * 18); s += SG.scoreRound(g, g, 0, pz.x).total; } return [pz.id, s / 300, pz.lvl, pz.x]; }).sort((a, b) => a[1] - b[1]);
console.log('\nhardest for a weak gut:', fooled.slice(0, 5).map((f) => f[0] + ' ' + f[1].toFixed(0)).join(', '));
console.log('easiest for a weak gut:', fooled.slice(-5).map((f) => f[0] + ' ' + f[1].toFixed(0)).join(', '));
const xs = SG.BANK.map((p) => p.x).sort((a, b) => a - b);
console.log('answers: below 25% ' + xs.filter((x) => x < 25).length + ', 25-50% ' + xs.filter((x) => x >= 25 && x < 50).length + ', 50-75% ' + xs.filter((x) => x >= 50 && x < 75).length + ', above 75% ' + xs.filter((x) => x >= 75).length + ' (median ' + xs[31].toFixed(1) + '%)');
