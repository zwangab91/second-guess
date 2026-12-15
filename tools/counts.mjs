#!/usr/bin/env node
/* Prints the demand counts for Second Guess when the website was built with ANALYTICS=abacus:<ns>.
   Read-only, no key needed. Counters are per puzzle day (key n0015-visit-new), so the day-1 and
   day-7 return rates fall out directly:
     D1 for players first seen on day X = cohort-d1 on day X+1 / visit-new on day X
   Usage: node tools/counts.mjs [namespace] [fromDay] [toDay]   (defaults: second-guess, 15, today)
   For GoatCounter builds, read the same event names in the GoatCounter dashboard instead. */
const NS = process.argv[2] || 'second-guess';
const EPOCH = Date.UTC(2026, 11, 1);               // No. 1 = 1 Dec 2026, as in src/engine.js
const now = new Date();
const todayN = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - EPOCH) / 86400000) + 1;
const from = +(process.argv[3] || 15), to = +(process.argv[4] || todayN);
const EVENTS = ['visit-new', 'visit-return', 'cohort-d1', 'cohort-d7', 'cohort-d30', 'start-daily', 'play-daily',
  'play-archive', 'play-drill', 'share', 'pass-open', 'pass-preview-on', 'streak-played-yesterday'];
const pad4 = (n) => String(n).padStart(4, '0');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(key) {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(`https://abacus.jasoncameron.dev/get/${NS}/${key}`);
    if (res.status === 404) return 0;
    if (res.status === 429) { await sleep(10000); continue; }   // 30 requests / 10 s per IP
    if (!res.ok) throw new Error(key + ': HTTP ' + res.status);
    return (await res.json()).value;
  }
  throw new Error(key + ': rate limited');
}

const rows = {};
for (let n = from; n <= to; n++) {
  rows[n] = {};
  for (const ev of EVENTS) { rows[n][ev] = await get('n' + pad4(n) + '-' + ev); await sleep(350); }
}
const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '-');
console.log(`Second Guess counts, abacus namespace "${NS}", days ${from}-${to}, read ${now.toISOString()}`);
console.log(['day', 'new', 'return', 'daily', 'share', 'pass', 'D1', 'D7'].map((h) => h.padStart(7)).join(''));
for (let n = from; n <= to; n++) {
  const r = rows[n], d1 = rows[n + 1], d7 = rows[n + 7];
  console.log([pad4(n), r['visit-new'], r['visit-return'], r['play-daily'], r.share, r['pass-open'],
    d1 ? pct(d1['cohort-d1'], r['visit-new']) : '-', d7 ? pct(d7['cohort-d7'], r['visit-new']) : '-'].map((v) => String(v).padStart(7)).join(''));
}
