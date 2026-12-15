/* Checks the analytics switch. Off (the default build): no counter script in either build and no
   event is ever sent. On: the events a demand read needs (new and returning visits, the day-1 and
   day-7 cohort marks, starts, finishes, shares, Season Pass interest) are sent, and nothing else.
   The counter is stubbed, so this runs offline. */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const url = 'file://' + path.join(ROOT, 'site/index.html');
let fail = 0;
const check = (ok, msg) => { if (!ok) { fail++; console.log('FAIL  ' + msg); } else console.log('ok    ' + msg); };

/* the build side: default off, a code turns it on, anything odd is refused */
const site = fs.readFileSync(path.join(ROOT, 'site/index.html'), 'utf8');
const setting = (fs.readFileSync(path.join(ROOT, 'build.py'), 'utf8').match(/^ANALYTICS = '([^']*)'/m) || [])[1] || '';
const tags = (v) => execFileSync('python3', ['-I', path.join(__dirname, 'counter_tags.py'), v], { encoding: 'utf8' });
if (setting) check(site.indexOf(tags(setting)) > 0, 'committed website build carries the counter set in build.py (' + setting + ')');
else check(!/data-goatcounter|gc\.zgo\.at|SG_ANALYTICS=/.test(site), 'committed website build has no counter (ANALYTICS is off)');
check(!/SG_ANALYTICS=/.test(fs.readFileSync(path.join(ROOT, 'dist/second-guess.html'), 'utf8')), 'the Claude artifact build never carries a counter');
check(tags('') === '', 'empty code: no tags');
check(tags('abacus:second-guess') === '<script>window.SG_ANALYTICS={"kind":"abacus","ns":"second-guess","host":"second-guess.onrender.com"}</script>\n', 'abacus:<ns> -> abacus config bound to the live host');
check(/data-goatcounter="https:\/\/secondguess\.goatcounter\.com\/count" async src="https:\/\/gc\.zgo\.at\/count\.js"/.test(tags('secondguess')), 'site code -> goatcounter.com endpoint');
check(/data-goatcounter="https:\/\/stats\.example\.org\/count" async src="https:\/\/stats\.example\.org\/count\.js"/.test(tags('https://stats.example.org/count')), 'self-hosted endpoint -> its own count.js');
let refused = false; try { tags('x"><script>alert(1)</script>'); } catch (e) { refused = true; }
check(refused, 'a value that could break out of the attribute is refused');

async function setSlider(page, v) {
  await page.evaluate((val) => { const i = document.getElementById('gIn'); i.value = val; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, v);
}
async function playDaily(page) {
  await setSlider(page, 40); await page.click('#rLock');
  await setSlider(page, 90); await page.click('#rLock'); await page.clock.runFor(7000);
}
/* records what would leave the page: GoatCounter calls and abacus hits */
const STUB = () => {
  window.__ev = []; window.goatcounter = { count: (o) => window.__ev.push((o.event ? '' : 'NOT-EVENT:') + o.path) };
  window.fetch = (u) => { window.__ev.push(String(u)); return Promise.resolve(new Response('{"value":1}')); };
};
const events = (page) => page.evaluate(() => window.__ev.slice());

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function open(cfg, extra) {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles' }, extra || {}));
    /* pin the config so the page's own setting (the live one, bound to the live host) can't replace it */
    await ctx.addInitScript((c) => { Object.defineProperty(window, 'SG_ANALYTICS', { value: c || undefined, writable: false }); }, cfg || null);
    await ctx.addInitScript(STUB);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date('2026-12-11T17:02:00-08:00') });
    await page.goto(url); await page.clock.runFor(500);
    return page;
  }

  /* off: even with a counter present on the page, nothing is sent */
  const off = await open(null);
  await playDaily(off);
  await off.evaluate(() => document.getElementById('rShare').click());
  check((await events(off)).length === 0, 'off: no events sent');

  /* on, GoatCounter */
  const page = await open({ kind: 'gc' });
  check(JSON.stringify(await events(page)) === '["ev/visit/new"]', 'first open: visit/new only -> ' + JSON.stringify(await events(page)));
  await page.reload(); await page.clock.runFor(300);
  check((await events(page)).length === 0, 'a reload the same day sends no second visit');
  await playDaily(page);
  await page.evaluate(() => document.getElementById('rShare').click());
  check(JSON.stringify(await events(page)) === '["ev/start/daily","ev/play/daily","ev/share"]', 'daily round: start, finish, share -> ' + JSON.stringify(await events(page)));
  await page.evaluate(() => { window.__ev.length = 0; });
  await page.click('#tab-you'); await page.clock.runFor(100);
  await page.click('#openPass'); await page.click('#memberSw'); await page.click('#passClose');
  check(JSON.stringify(await events(page)) === '["ev/pass/open","ev/pass/preview-on"]', 'Season Pass interest -> ' + JSON.stringify(await events(page)));

  /* next day: a returning visit and the day-1 cohort mark */
  await page.clock.setFixedTime(new Date('2026-12-12T08:00:00-08:00'));
  await page.reload(); await page.clock.runFor(300);
  check(JSON.stringify(await events(page)) === '["ev/visit/return","ev/cohort/d1","ev/streak/played-yesterday"]', 'day 1: return + cohort/d1 -> ' + JSON.stringify(await events(page)));
  /* a week after the first visit */
  await page.clock.setFixedTime(new Date('2026-12-18T08:00:00-08:00'));
  await page.reload(); await page.clock.runFor(300);
  check(JSON.stringify(await events(page)) === '["ev/visit/return","ev/cohort/d7"]', 'day 7: return + cohort/d7 -> ' + JSON.stringify(await events(page)));
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('second-guess.save.v1')));
  check(saved.first === 11 && saved.seen === 18, 'save keeps only the first-seen day and last-counted day (' + saved.first + ', ' + saved.seen + ')');

  /* on, abacus: one public counter per event per puzzle day */
  const ab = await open({ kind: 'abacus', ns: 'second-guess', host: '' });
  await playDaily(ab);
  const H = 'https://abacus.jasoncameron.dev/hit/second-guess/n0011-';
  check(JSON.stringify(await events(ab)) === JSON.stringify([H + 'visit-new', H + 'start-daily', H + 'play-daily']), 'abacus: day-keyed hits -> ' + JSON.stringify(await events(ab)));
  /* abacus bound to the live host sends nothing from anywhere else (this file:// page) */
  const elsewhere = await open({ kind: 'abacus', ns: 'second-guess', host: 'second-guess.onrender.com' });
  check((await events(elsewhere)).length === 0, 'abacus: nothing sent off the live host');
  /* Do Not Track / Global Privacy Control */
  const gpcCtx = await browser.newContext({ timezoneId: 'America/Los_Angeles' });
  await gpcCtx.addInitScript(() => { Object.defineProperty(window, 'SG_ANALYTICS', { value: { kind: 'gc' }, writable: false }); Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }); });
  await gpcCtx.addInitScript(STUB);
  const gpc = await gpcCtx.newPage(); await gpc.goto(url); await gpc.waitForTimeout(300);
  check((await events(gpc)).length === 0, 'Global Privacy Control: nothing sent');

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(fail ? fail + ' FAILED' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
