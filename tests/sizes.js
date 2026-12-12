const { chromium } = require('playwright');
const path = require('path');
const OUT = process.env.SHOTS || path.join(__dirname, '../shots');
require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  for (const [w, h, name] of [[320, 640, 'w320'], [1280, 860, 'w1280'], [768, 1024, 'w768']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('file://' + path.resolve(__dirname, '../dist/preview.html'));
    await page.waitForTimeout(400);
    for (const v of ['today', 'practice', 'archive', 'you']) {
      await page.click('#tab-' + v); await page.waitForTimeout(150);
      const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      if (o.sw > o.cw) console.log('OVERFLOW', name, v, o);
    }
    await page.click('#tab-today'); await page.waitForTimeout(200);
    await page.evaluate(() => { const i = document.getElementById('gIn'); i.value = 40; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.click('#rLock'); await page.waitForTimeout(300);
    await page.click('#ev50'); await page.waitForTimeout(2600);
    const o2 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    if (o2.sw > o2.cw) console.log('OVERFLOW', name, 'evidence', o2);
    await page.screenshot({ path: OUT + '/' + name + '-evidence.png' });
    await page.click('#rLock'); await page.waitForTimeout(5200);
    const o3 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    if (o3.sw > o3.cw) console.log('OVERFLOW', name, 'result', o3);
    await page.screenshot({ path: OUT + '/' + name + '-result.png' });
    console.log(name, 'done', errors.length ? 'ERRORS ' + errors.join('|') : 'no errors');
    await ctx.close();
  }
  await browser.close();
})();
