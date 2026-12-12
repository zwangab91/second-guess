/* Drives the built page in a real browser: plays a full daily round, a drill and an archive
   round, checks the numbers on screen against the engine, and saves screenshots. */
const { chromium } = require('playwright');
const path = require('path');
const SG = require('../src/engine.js');
const OUT = process.env.SHOTS || path.join(__dirname, '../shots');
require('fs').mkdirSync(OUT, { recursive: true });
const url = 'file://' + path.resolve(__dirname, process.env.PAGE || '../dist/preview.html');
let fail = 0;
const check = (ok, msg) => { if (!ok) { fail++; console.log('FAIL  ' + msg); } else console.log('ok    ' + msg); };

async function setSlider(page, v) {
  await page.evaluate((val) => { const i = document.getElementById('gIn'); i.value = val; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, v);
}
const text = (page, id) => page.evaluate((i) => document.getElementById(i).textContent, id);

(async () => {
  const browser = await chromium.launch();
  const scheme = process.env.SCHEME || 'light';
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: scheme, timezoneId: 'America/Los_Angeles' });
  const page = await ctx.newPage();
  const errors = [];
  /* the website build loads its fonts from Google; an offline or sandboxed run cannot reach them, and that is not a page error */
  const isFontHost = (u) => /fonts\.(googleapis|gstatic)\.com/.test(u || '');
  page.on('console', (m) => { if (m.type() === 'error' && !isFontHost((m.location() || {}).url)) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  // freeze "today" to Fri 11 Dec 2026, 5 pm local
  await page.clock.install({ time: new Date('2026-12-11T17:02:00-08:00') });
  await page.goto(url);
  await page.clock.runFor(500);
  await page.screenshot({ path: OUT + '/' + scheme + '-01-first.png', fullPage: true });

  check((await text(page, 'rNo')) === 'No. 0011', 'today is No. 0011');
  check((await text(page, 'rDate')) === 'Fri 11 Dec', 'date label');
  check((await text(page, 'rQ')).indexOf('52-card deck') > 0, 'today is the deck puzzle');
  check(await page.evaluate(() => document.getElementById('rLock').disabled), 'lock disabled before the slider is touched');
  check(await page.evaluate(() => document.getElementById('how').open), 'how-to open for a new player');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  check(!overflow, 'no horizontal scroll at 390px');

  // first guess 30
  await setSlider(page, 30);
  check((await text(page, 'gOut')) === '30', 'readout follows the slider');
  await page.click('#rLock');
  check((await text(page, 'rStep')) === 'Your second guess', 'moved to the second guess');
  check(!(await page.evaluate(() => document.getElementById('rEv').hidden)), 'evidence offered');
  // buy 10 runs
  await page.click('#ev10');
  await page.clock.runFor(900);
  await page.screenshot({ path: OUT + '/' + scheme + '-02-evidence-mid.png', fullPage: true });
  await page.clock.runFor(2500);
  const tally = await text(page, 'rTally');
  check(/of 10 runs/.test(tally), 'tally after 10 runs: ' + tally);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('second-guess.save.v1')));
  check(saved.cur.today.n === 10 && saved.cur.today.g1 === 30, 'progress saved mid-round');
  await page.click('#ev50');
  await page.clock.runFor(4000);
  check(/of 60 runs/.test(await text(page, 'rTally')), 'tally after 60 runs');
  check(!(await page.evaluate(() => document.getElementById('gBand').hidden)), 'evidence band shown');
  await page.screenshot({ path: OUT + '/' + scheme + '-03-evidence.png', fullPage: true });

  // reload mid-round: nothing can be re-rolled
  await page.reload(); await page.clock.runFor(300);
  check(/of 60 runs/.test(await text(page, 'rTally')), 'evidence survives a reload');
  check((await text(page, 'rStep')) === 'Your second guess', 'phase survives a reload');

  // second guess 93, lock, reveal
  await setSlider(page, 93);
  await page.click('#rLock');
  await page.clock.runFor(1500);
  await page.screenshot({ path: OUT + '/' + scheme + '-04-reveal-mid.png', fullPage: true });
  await page.clock.runFor(5000);
  const sc = SG.scoreRound(30, 93, 60, SG.dailyPuzzle(11).x);
  check((await text(page, 'scN')) === String(sc.total), 'score on screen ' + (await text(page, 'scN')) + ' = engine ' + sc.total);
  check((await text(page, 'exactVal')) === '95.5%', 'exact answer shown: ' + (await text(page, 'exactVal')));
  check(/of 10,000 runs/.test(await text(page, 'rTally')), 'reveal ran 10,000: ' + (await text(page, 'rTally')));
  const share = await page.evaluate(() => { document.getElementById('rShare').click(); return new Promise((r) => setTimeout(() => r(document.getElementById('shareBox').value || document.getElementById('rShare').textContent), 50)); });
  await page.clock.runFor(100);
  console.log('      share/button: ' + JSON.stringify(share));
  check(/Next puzzle in 6 h 5\d min/.test(await text(page, 'rNext')), 'countdown: ' + (await text(page, 'rNext')));
  check((await text(page, 'streakChip')) === '1-day streak', 'streak chip');
  await page.screenshot({ path: OUT + '/' + scheme + '-05-result.png', fullPage: true });

  // reload: result is locked in
  await page.reload(); await page.clock.runFor(300);
  check((await text(page, 'scN')) === String(sc.total), 'result survives a reload');
  check(await page.evaluate(() => document.getElementById('stGuess').hidden), 'cannot replay today');

  // practice
  await page.click('#tab-practice'); await page.clock.runFor(100);
  await page.screenshot({ path: OUT + '/' + scheme + '-06-practice.png', fullPage: true });
  check(/3 drills left today/.test(await text(page, 'drillQuota')), 'free drill quota: ' + (await text(page, 'drillQuota')));
  for (let i = 0; i < 3; i++) {
    await page.click('#tab-practice'); await page.clock.runFor(100);
    await page.locator('#conceptRows .go').nth(i * 3).click(); await page.clock.runFor(300);
    check((await text(page, 'rNo')) === 'Drill', 'drill ' + (i + 1) + ' opened: ' + (await text(page, 'rQ')).slice(0, 60));
    await setSlider(page, 40 + i * 10); await page.click('#rLock');
    if (i === 0) { await page.click('#ev10'); await page.clock.runFor(3000); }
    await setSlider(page, 50); await page.click('#rLock'); await page.clock.runFor(6000);
    check(/^\d+$/.test(await text(page, 'scN')), 'drill ' + (i + 1) + ' scored ' + (await text(page, 'scN')));
    if (i === 0) await page.screenshot({ path: OUT + '/' + scheme + '-07-drill-result.png', fullPage: true });
  }
  await page.click('#tab-practice'); await page.clock.runFor(100);
  check(/0 drills left today/.test(await text(page, 'drillQuota')), 'quota used up');
  await page.locator('#conceptRows .go').first().click(); await page.clock.runFor(200);
  check(await page.evaluate(() => document.getElementById('passDlg').open), 'fourth drill opens the Season Pass sheet');
  await page.screenshot({ path: OUT + '/' + scheme + '-08-pass.png' });
  await page.click('#memberSw'); await page.click('#passClose'); await page.clock.runFor(100);
  check(/unlimited/.test(await text(page, 'drillQuota')), 'preview pass unlocks drills');

  // archive
  await page.click('#tab-archive'); await page.clock.runFor(100);
  const rows = await page.locator('#archRows .row').count();
  check(rows === 10, 'archive lists 10 past puzzles (' + rows + ')');
  await page.screenshot({ path: OUT + '/' + scheme + '-09-archive.png', fullPage: true });
  await page.locator('#archRows .go').first().click(); await page.clock.runFor(300);
  check((await text(page, 'rNo')) === 'No. 0010', 'yesterday opens');
  await setSlider(page, 60); await page.click('#rLock'); await setSlider(page, 58); await page.click('#rLock'); await page.clock.runFor(6000);
  const sc2 = SG.scoreRound(60, 58, 0, SG.dailyPuzzle(10).x);
  check((await text(page, 'scN')) === String(sc2.total), 'archive score ' + sc2.total);

  // you
  await page.click('#tab-you'); await page.clock.runFor(100);
  check((await text(page, 'stGames')) === '1', 'one daily played');
  check((await text(page, 'stStreak')) === '1', 'streak 1');
  const expectRating = SG.ratingAfter(1000, 0, 3, sc.total);
  check((await text(page, 'stRating')) === String(expectRating), 'rating ' + expectRating);
  await page.screenshot({ path: OUT + '/' + scheme + '-10-you.png', fullPage: true });

  // next day: a new puzzle, streak carries
  await page.clock.setFixedTime(new Date('2026-12-12T08:00:00-08:00'));
  await page.reload(); await page.clock.runFor(300);
  await page.click('#tab-today'); await page.clock.runFor(300);
  check((await text(page, 'rNo')) === 'No. 0012', 'next morning is No. 0012');
  check((await text(page, 'streakChip')) === '1-day streak', 'streak still alive next day');
  await page.screenshot({ path: OUT + '/' + scheme + '-11-next-day.png', fullPage: true });

  // desktop width
  await page.setViewportSize({ width: 1280, height: 900 }); await page.clock.runFor(400);
  await page.screenshot({ path: OUT + '/' + scheme + '-12-desktop.png' });

  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(fail ? fail + ' FAILURES' : 'ALL PASS');
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
