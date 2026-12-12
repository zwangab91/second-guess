/* Renders site/og.png, the 1200x630 card shown when the game's link is shared. Run: node tools/make_og.js */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const root = path.resolve(__dirname, '..');
const font = (pkg, file) => 'file://' + path.join(root, 'node_modules/@fontsource', pkg, 'files', file);

function jar(x, y, w, h, n, color) {
  const cols = 9, r = (w - 12) / (2 * cols); let out = '';
  out += `<path d="M${x} ${y} V${y + h - 22} Q${x} ${y + h} ${x + 22} ${y + h} H${x + w - 22} Q${x + w} ${y + h} ${x + w} ${y + h - 22} V${y}" fill="#FFFCF2" stroke="#1B1E3F" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`;
  let i = 0;
  for (let row = 0; i < n; row++) {
    const inRow = row % 2 ? cols - 1 : cols;
    for (let c = 0; c < inRow && i < n; c++, i++) {
      const cx = x + 6 + r + c * 2 * r + (row % 2 ? r : 0), cy = y + h - 8 - r - row * r * 1.74;
      out += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r - 1).toFixed(1)}" fill="${color}"/><circle cx="${(cx - r * 0.3).toFixed(1)}" cy="${(cy - r * 0.32).toFixed(1)}" r="${(r * 0.22).toFixed(1)}" fill="#fff" fill-opacity=".6"/>`;
    }
  }
  return out;
}
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:'Alfa Slab One';src:url('${font('alfa-slab-one', 'alfa-slab-one-latin-400-normal.woff2')}') format('woff2')}
@font-face{font-family:'Figtree';font-weight:700;src:url('${font('figtree', 'figtree-latin-700-normal.woff2')}') format('woff2')}
@font-face{font-family:'IBM Plex Mono';font-weight:600;src:url('${font('ibm-plex-mono', 'ibm-plex-mono-latin-600-normal.woff2')}') format('woff2')}
html,body{margin:0}body{width:1200px;height:630px;background:#FFD23F;color:#1B1E3F;display:grid;grid-template-columns:1fr 470px;align-items:center;overflow:hidden}
.l{padding-left:76px}.m{font:400 104px/0.95 'Alfa Slab One';text-transform:uppercase;letter-spacing:.01em}.m i{font-style:normal;color:#E5402F;display:block}
.t{font:700 38px/1.25 'Figtree';margin-top:34px;max-width:560px}.s{font:600 22px/1 'IBM Plex Mono';letter-spacing:.08em;text-transform:uppercase;margin-top:30px}
svg{display:block}
</style></head><body><div class="l"><div class="m">Second <i>Guess</i></div><div class="t">One question a day about chance. Trust your gut, then check it.</div><div class="s">Guess · Check · Guess again</div></div>
<svg width="430" height="420" viewBox="0 0 430 420"><path d="M171 6 L201 30 V44 M259 6 L229 30 V44" fill="none" stroke="#1B1E3F" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M215 62 L198 86 H232 Z" fill="#1B1E3F"/>
${jar(8, 100, 188, 300, 63, '#E5402F')}${jar(234, 100, 188, 300, 37, '#B4B9CF')}</svg></body></html>`;
(async () => {
  const tmp = path.join(root, 'tools', '.og.html'); fs.writeFileSync(tmp, html);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto('file://' + tmp); await page.evaluate(() => document.fonts.ready);
  fs.mkdirSync(path.join(root, 'site'), { recursive: true });
  await page.screenshot({ path: path.join(root, 'site', 'og.png') });
  await browser.close(); fs.unlinkSync(tmp);
  console.log('wrote site/og.png', fs.statSync(path.join(root, 'site', 'og.png')).size, 'bytes');
})();
