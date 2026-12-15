/* Second Guess — page controller. Depends on window.SG (engine.js). */
(function () {
'use strict';
const SG = window.SG;
const $ = (id) => document.getElementById(id);
function el(tag, props, kids) {
  const n = document.createElement(tag);
  if (props) for (const k in props) {
    if (k === 'class') n.className = props[k];
    else if (k === 'text') n.textContent = props[k];
    else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), props[k]);
    else n.setAttribute(k, props[k]);
  }
  (kids || []).forEach((c) => n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
  return n;
}
const reduceMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const fmtPct = (x) => (Math.abs(x - Math.round(x)) < 0.05 ? String(Math.round(x)) : x.toFixed(1)) + '%';
const pad4 = (n) => String(n).padStart(4, '0');
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (d) => WD[d.getDay()] + ' ' + d.getDate() + ' ' + MO[d.getMonth()];
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const newSeed = () => ((Math.random() * 4294967296) ^ Date.now()) >>> 0;
const FREE_DRILLS = 3, REVEAL_RUNS = 10000;
/* true when the page runs as a Claude artifact; false on its own website */
const IN_CLAUDE = !!(window.claude && typeof window.claude.use === 'function');

/* ------------------------------------------------------------------ save */
const KEY = 'second-guess.save.v1';
function blankSave() { return { v: 1, days: {}, arch: {}, drills: {}, cur: {}, free: { day: 0, used: 0 }, member: false, sound: false, seenHow: false, seq: 0, first: 0, seen: 0 }; }
let save = blankSave();
function loadLocal() {
  try { const raw = window.localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s && s.v === 1) save = Object.assign(blankSave(), s); } } catch (e) { /* storage blocked: play without it */ }
}
function persist(localOnly) {
  try { window.localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
  if (!localOnly) cloudPush();
}
let today = SG.dayNumber();
const stats = () => SG.deriveStats(save.days, today);
const resultFor = (n) => save.days[n] || save.arch[n] || null;

/* ------------------------------------------------------------- analytics
   Anonymous counts only: no cookies, no ids, nothing about the player leaves the page except an
   event name. Off unless the website build was given an ANALYTICS value (build.py), which sets
   window.SG_ANALYTICS; inside Claude and on a build without one, every call below does nothing.
   Also off for players who send Do Not Track or Global Privacy Control.
   Backends: "abacus" adds 1 to a public counter per event per puzzle day (key n0015-visit-new),
   sent only from the live host; "gc" hands the event to GoatCounter's count.js.
   Return visits come from the local save: `first` is the day this device first opened the game,
   so "visit/new" on day X and "cohort/d1" on day X+1 give the day-1 return rate. */
const ANA = window.SG_ANALYTICS || null;
const anaOn = !!ANA && !(navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true) &&
  !(ANA.kind === 'abacus' && ANA.host && location.hostname !== ANA.host);
const trackQ = [];
let trackTries = 0;
function trackFlush() {
  const gc = window.goatcounter;
  if (gc && typeof gc.count === 'function') {
    while (trackQ.length) { const name = trackQ.shift(); try { gc.count({ path: 'ev/' + name, title: name, event: true }); } catch (e) { /* ignore */ } }
    return;
  }
  /* count.js loads async; wait for it a little, then give up quietly (blocked or offline) */
  if (trackQ.length && trackTries++ < 20) setTimeout(trackFlush, 500);
}
function track(name) {
  if (!anaOn) return;
  if (ANA.kind === 'abacus') {
    const key = 'n' + pad4(today) + '-' + name.replace(/\//g, '-');
    try { fetch('https://abacus.jasoncameron.dev/hit/' + ANA.ns + '/' + key, { mode: 'cors', credentials: 'omit', keepalive: true }).catch(() => {}); } catch (e) { /* counting never breaks the page */ }
    return;
  }
  trackQ.push(name); trackFlush();
}
/* once per local day per device: new or returning, and the day-1/7/30 cohort marks */
function trackVisit() {
  const fresh = !save.first;
  if (fresh) {
    const played = Object.keys(save.days).concat(Object.keys(save.arch)).map(Number).filter((n) => n > 0);
    save.first = played.length ? Math.min(today, Math.min.apply(null, played)) : today;
  }
  if (save.seen === today) { if (fresh) persist(true); return; }
  save.seen = today; persist(true);
  const age = today - save.first;
  track(age === 0 && fresh ? 'visit/new' : 'visit/return');
  if (age === 1 || age === 7 || age === 30) track('cohort/d' + age);
  if (save.days[today - 1]) track('streak/played-yesterday');
}

/* ---------------------------------------------------------------- colors */
let col = null;
function readColors() {
  const cs = getComputedStyle(document.documentElement), g = (n) => cs.getPropertyValue(n).trim();
  col = { hit: g('--hit'), miss: g('--miss'), ink: g('--ink'), ink2: g('--ink-2'), card: g('--card'), soft: g('--soft'), rule: g('--rule'), truth: g('--truth'), mono: g('--mono') || 'monospace' };
}

/* ----------------------------------------------------------------- sound */
let actx = null;
function beep(freq, dur, vol, type) {
  if (!save.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch (e) { /* no audio here */ }
}
const tick = (hit) => beep(hit ? 860 + Math.random() * 140 : 400 + Math.random() * 70, 0.07, 0.05, 'triangle');
const chime = () => { beep(660, 0.18, 0.06); setTimeout(() => beep(990, 0.32, 0.06), 130); };

/* ------------------------------------------------------- marble machine */
function Machine(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, g = null;
  let hits = 0, miss = 0, pendH = 0, pendM = 0, unit = 1, fixedUnit = 0;
  let fallers = [], job = null, raf = 0, after = null;

  function layout() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(220, rect.width || 320); H = Math.max(140, rect.height || 196);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const gap = Math.max(36, W * 0.12), top = 42, jarW = Math.min(184, (W - gap - 14) / 2), jarH = H - top - 4;
    let cols = 8, r, rows, cap;
    do { cols++; r = (jarW - 8) / (2 * cols); rows = Math.floor((jarH - 8 - 2 * r) / (r * 1.74)) + 1; cap = rows * cols - Math.floor(rows / 2); } while (cap < 104 && cols < 26);
    g = { gap, top, jarW, jarH, lx: W / 2 - gap / 2 - jarW, rx: W / 2 + gap / 2, cols, r, rows, cap };
  }
  function slot(jx, i) {
    let row = 0, rem = i;
    for (;;) { const inRow = row % 2 ? g.cols - 1 : g.cols; if (rem < inRow) break; rem -= inRow; row++; }
    return [jx + 4 + g.r + rem * 2 * g.r + (row % 2 ? g.r : 0), g.top + g.jarH - 5 - g.r - row * g.r * 1.74];
  }
  function fitUnit() {
    if (fixedUnit) return fixedUnit;
    const m = Math.max(hits + pendH, miss + pendM), steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
    for (let i = 0; i < steps.length; i++) if (m / steps[i] <= g.cap) return steps[i];
    return 1000;
  }
  function jar(x) {
    const rad = 14, y = g.top, w = g.jarW, h = g.jarH;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + h - rad); ctx.quadraticCurveTo(x, y + h, x + rad, y + h);
    ctx.lineTo(x + w - rad, y + h); ctx.quadraticCurveTo(x + w, y + h, x + w, y + h - rad); ctx.lineTo(x + w, y);
    ctx.fillStyle = col.card; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = col.ink; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x, y); ctx.moveTo(x + w, y); ctx.lineTo(x + w + 5, y); ctx.stroke();
  }
  function hopper() {
    const cx = W / 2;
    ctx.lineWidth = 2.5; ctx.strokeStyle = col.ink; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 24, 2); ctx.lineTo(cx - 8, 14); ctx.lineTo(cx - 8, 20); ctx.moveTo(cx + 24, 2); ctx.lineTo(cx + 8, 14); ctx.lineTo(cx + 8, 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, g.top - 16); ctx.lineTo(cx - 9, g.top - 3); ctx.lineTo(cx + 9, g.top - 3); ctx.closePath(); ctx.fillStyle = col.ink; ctx.fill();
  }
  function marble(x, y, r, c) {
    ctx.beginPath(); ctx.arc(x, y, Math.max(1, r - 0.7), 0, 6.2832); ctx.fillStyle = c; ctx.fill();
    ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.32, r * 0.22, 0, 6.2832); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fill();
  }
  function fallerPos(f, now) {
    const u = (now - f.t0) / f.dur;
    if (u < 0) return null;
    const cx = W / 2, y0 = 6, yPeg = g.top - 20, yMouth = g.top + 2;
    if (u < 0.2) { const k = u / 0.2; return [cx, y0 + (yPeg - y0) * k * k]; }
    if (u < 0.5) { const k = (u - 0.2) / 0.3; return [cx + (f.tx - cx) * k, yPeg + (yMouth - yPeg) * k - Math.sin(k * Math.PI) * 9]; }
    const k = Math.min(1, (u - 0.5) / 0.5); return [f.tx, yMouth + (f.ty - yMouth) * k * k];
  }
  function draw(now) {
    if (!g) return;
    now = now || performance.now();
    ctx.clearRect(0, 0, W, H);
    hopper(); jar(g.lx); jar(g.rx);
    const nh = Math.min(g.cap, Math.round(hits / unit)), nm = Math.min(g.cap, Math.round(miss / unit));
    for (let i = 0; i < nh; i++) { const p = slot(g.lx, i); marble(p[0], p[1], g.r, col.hit); }
    for (let i = 0; i < nm; i++) { const p = slot(g.rx, i); marble(p[0], p[1], g.r, col.miss); }
    for (let i = 0; i < fallers.length; i++) { const f = fallers[i], p = fallerPos(f, now); if (p) marble(p[0], p[1], g.r, f.hit ? col.hit : col.miss); }
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    if (job) {
      const p = job, k = Math.min(1, (now - p.t0) / p.dur);
      const target = k >= 1 ? p.total : Math.max(p.done, Math.min(p.total, Math.ceil(p.total * Math.pow(k, 2.6))));
      const delta = target - p.done;
      if (delta > 0) {
        const h = p.step(delta); hits += h; miss += delta - h; p.done = target;
        const spawn = Math.min(3, delta);
        for (let i = 0; i < spawn; i++) {
          const isHit = Math.random() < h / delta, jx = isHit ? g.lx : g.rx;
          const top = slot(jx, Math.min(g.cap - 1, Math.round((isHit ? hits : miss) / unit)));
          fallers.push({ hit: isHit, t0: now + i * 18, dur: 430, tx: jx + 10 + Math.random() * (g.jarW - 20), ty: top[1], real: false });
        }
        if (p.tickFn) p.tickFn(hits, p.done);
      }
      if (k >= 1) { job = null; after = p.doneFn; }
    }
    if (fallers.length) {
      const keep = [];
      for (let i = 0; i < fallers.length; i++) {
        const f = fallers[i];
        if (now - f.t0 >= f.dur) {
          if (f.real) { if (f.hit) { hits++; pendH--; } else { miss++; pendM--; } unit = fitUnit(); if (f.land) f.land(f.hit); if (f.last) after = f.last; }
        } else keep.push(f);
      }
      fallers = keep;
    }
    draw(now);
    if (job || fallers.length) kick();
    else if (after) { const cb = after; after = null; cb(); }
  }
  const api = {
    get unit() { return unit; },
    resize() { layout(); unit = fitUnit(); draw(); },
    stop() { if (raf) cancelAnimationFrame(raf); raf = 0; fallers = []; job = null; after = null; pendH = pendM = 0; },
    set(h, m) { api.stop(); fixedUnit = 0; hits = h; miss = m; unit = fitUnit(); draw(); },
    /* evidence: each outcome is one marble, dropped one after another */
    drop(outcomes, gapMs, land, done) {
      fixedUnit = 0;
      if (reduceMotion() || !gapMs) {
        outcomes.forEach((h) => { if (h) hits++; else miss++; unit = fitUnit(); if (land) land(h); });
        draw(); if (done) done(); return;
      }
      const now = performance.now();
      outcomes.forEach((h, i) => {
        unit = fitUnit();
        const jx = h ? g.lx : g.rx, idx = Math.min(g.cap - 1, Math.floor((h ? hits + pendH : miss + pendM) / unit)), p = slot(jx, idx);
        if (h) pendH++; else pendM++;
        fallers.push({ hit: h, t0: now + i * gapMs, dur: 520, tx: p[0], ty: p[1], real: true, land, last: i === outcomes.length - 1 ? (done || null) : null });
      });
      kick();
    },
    /* reveal: `total` fresh runs poured in over durMs; step(k) runs k of them and returns how many hit */
    pour(total, durMs, step, tickFn, doneFn) {
      api.stop(); hits = 0; miss = 0; fixedUnit = Math.max(1, Math.round(total / 100)); unit = fixedUnit;
      if (reduceMotion() || !durMs) { const h = step(total); hits = h; miss = total - h; draw(); if (tickFn) tickFn(hits, total); if (doneFn) doneFn(); return; }
      job = { total, done: 0, t0: performance.now(), dur: durMs, step, tickFn, doneFn };
      draw(); kick();
    },
    redraw() { draw(); },
  };
  layout();
  return api;
}

/* ------------------------------------------------------ convergence chart */
function drawChart(canvas, d) {
  const rect = canvas.getBoundingClientRect(), W = Math.max(240, rect.width || 320), H = Math.max(120, rect.height || 168);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5), ctx = canvas.getContext('2d');
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const L = 36, Rm = 70, T = 10, B = 26, w = W - L - Rm, h = H - T - B, decades = Math.log10(d.total);
  const X = (n) => L + (Math.log10(Math.max(1, n)) / decades) * w, Y = (p) => T + (1 - p / 100) * h;
  ctx.font = '500 11px ' + col.mono; ctx.textBaseline = 'middle';
  [0, 25, 50, 75, 100].forEach((v) => {
    ctx.beginPath(); ctx.moveTo(L, Y(v)); ctx.lineTo(L + w, Y(v)); ctx.strokeStyle = col.rule; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.stroke();
    if (v % 50 === 0) { ctx.fillStyle = col.ink2; ctx.textAlign = 'right'; ctx.fillText(v + '%', L - 6, Y(v)); }
  });
  ctx.textAlign = 'center'; ctx.fillStyle = col.ink2;
  for (let e = 0; e <= decades + 1e-9; e++) {
    const n = Math.pow(10, e), x = X(n);
    ctx.beginPath(); ctx.moveTo(x, T + h); ctx.lineTo(x, T + h + 4); ctx.strokeStyle = col.ink2; ctx.stroke();
    ctx.fillText(n >= 1000 ? n / 1000 + 'k' : String(n), x, T + h + 13);
  }
  ctx.textAlign = 'left'; ctx.fillText('runs', L + w + 16, T + h + 13);
  const dash = (y, c, pattern, lw) => { ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + w, y); ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.setLineDash(pattern); ctx.stroke(); ctx.setLineDash([]); };
  const has = d.g1 != null && d.g2 != null, same = d.g1 === d.g2;
  if (has && !same) dash(Y(d.g1), col.ink2, [2, 5], 1.5);
  if (has) dash(Y(d.g2), col.ink, [6, 4], 1.5);
  if (d.truth != null) dash(Y(d.truth), col.truth, [], 2.5);
  if (d.pts.length) {
    ctx.beginPath();
    d.pts.forEach((p, i) => { const x = X(p[0]), y = Y(p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.strokeStyle = col.hit; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.stroke();
    const last = d.pts[d.pts.length - 1];
    ctx.beginPath(); ctx.arc(X(last[0]), Y(last[1]), 4, 0, 6.2832); ctx.fillStyle = col.hit; ctx.fill();
  }
  /* right-hand labels, pushed apart so they never overlap */
  const labels = [];
  if (!has) { /* no guesses to label */ }
  else if (same) labels.push({ y: Y(d.g2), t: 'both ' + d.g2, c: col.ink, b: false });
  else { labels.push({ y: Y(d.g1), t: '1st ' + d.g1, c: col.ink2, b: false }); labels.push({ y: Y(d.g2), t: '2nd ' + d.g2, c: col.ink, b: false }); }
  if (d.truth != null) labels.push({ y: Y(d.truth), t: fmtPct(d.truth), c: col.truth, b: true });
  labels.sort((a, b) => a.y - b.y);
  const minGap = 13;
  for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < minGap) labels[i].y = labels[i - 1].y + minGap;
  const over = labels.length ? labels[labels.length - 1].y - (T + h + 2) : 0;
  if (over > 0) for (let i = labels.length - 1; i >= 0; i--) { labels[i].y -= over; if (i && labels[i].y - labels[i - 1].y >= minGap) break; }
  for (let i = labels.length - 2; i >= 0; i--) if (labels[i + 1].y - labels[i].y < minGap) labels[i].y = labels[i + 1].y - minGap;
  ctx.textAlign = 'left';
  labels.forEach((l) => { ctx.font = (l.b ? '600 12px ' : '500 11px ') + col.mono; ctx.fillStyle = l.c; ctx.fillText(l.t, L + w + 8, l.y); });
}

/* ------------------------------------------------------------------ round */
let machine = null;
const R = { slot: null, pz: null, dayN: 0, prog: null, busy: false, pts: [], res: null, delta: null, token: 0 };
const slotEl = { today: 'slot-today', drill: 'slot-drill', arch: 'slot-arch' };

function setSlider(v) {
  const inp = $('gIn'); inp.value = v;
  $('gOut').textContent = String(Math.round(+inp.value));
}
function showBand() {
  const p = R.prog, band = $('gBand');
  if (!p || !p.n) { band.hidden = true; $('lgBand').hidden = true; return; }
  const w = SG.wilson(p.h, p.n);
  band.style.setProperty('--a', (w[0] / 100).toFixed(4)); band.style.setProperty('--b', (w[1] / 100).toFixed(4));
  band.hidden = false; $('lgBand').hidden = false;
}
function showTally(h, n, live) {
  $('capYesN').textContent = h.toLocaleString('en-US'); $('capNoN').textContent = (n - h).toLocaleString('en-US');
  const t = $('rTally');
  if (!n) t.textContent = 'Nothing run yet';
  else t.textContent = h.toLocaleString('en-US') + ' of ' + n.toLocaleString('en-US') + ' runs · ' + (h / n * 100).toFixed(n >= 1000 ? 1 : 0) + '%' + (live ? '' : '');
}
function evButtons() {
  const p = R.prog, left = SG.MAX_EVIDENCE - p.n;
  $('ev10').disabled = R.busy || left < 1; $('ev50').disabled = R.busy || left < 1;
  $('evHelp').hidden = p.n > 0;
  const cost = $('evCost'); cost.hidden = left >= 1; cost.textContent = left < 1 ? 'That is all the evidence you can buy: ' + SG.MAX_EVIDENCE + ' runs.' : '';
  $('rStepSide').textContent = p.n ? 'up to ' + SG.W_SECOND + ', minus ' + SG.evidenceCost(p.n) + ' for evidence' : 'worth up to ' + SG.W_SECOND;
  $('rLock').disabled = R.busy;
}

function startRound(slot, pz, dayN) {
  R.token++; R.slot = slot; R.pz = pz; R.dayN = dayN || 0; R.busy = false; R.pts = []; R.res = null; R.delta = null;
  const host = $(slotEl[slot]), art = $('round');
  if (art.parentNode !== host) host.appendChild(art);
  art.hidden = false; host.hidden = false;
  if (!machine) { readColors(); machine = Machine($('mc')); } else { machine.stop(); machine.resize(); }

  /* ticket header */
  if (slot === 'drill') { $('rNo').textContent = 'Drill'; $('rDate').textContent = SG.CONCEPT[pz.c].name; }
  else { $('rNo').textContent = 'No. ' + pad4(dayN); $('rDate').textContent = fmtDate(SG.dateOfDay(dayN)); }
  const pips = $('rLvl').children; for (let i = 0; i < 4; i++) pips[i].className = i < pz.lvl ? 'on' : '';
  $('rLvl').setAttribute('aria-label', 'Difficulty ' + pz.lvl + ' of 4');
  const back = $('rBack'); back.hidden = slot === 'today'; back.textContent = slot === 'drill' ? 'All drills' : 'All past puzzles';
  $('rQ').textContent = pz.q; $('capYes').textContent = pz.yes; $('capNo').textContent = pz.no; $('rNote').textContent = '';

  /* progress for this slot */
  const key = slot === 'drill' ? pz.id : 'd' + dayN;
  let p = save.cur[slot];
  if (!p || p.key !== key) { p = { key, phase: 'first', g1: null, n: 0, h: 0 }; save.cur[slot] = p; }
  R.prog = p;
  const done = slot === 'drill' ? (p.phase === 'done' ? p.res : null) : resultFor(dayN);
  if (done) { R.res = done; renderDone(true); } else renderGuess();
}

function renderGuess() {
  const p = R.prog, first = p.phase === 'first';
  $('stGuess').hidden = false; $('stDone').hidden = true; $('stGuess').classList.toggle('second', !first);
  $('rStep').textContent = first ? 'Your first guess' : 'Your second guess';
  $('rStepSide').textContent = first ? 'worth up to ' + SG.W_FIRST : 'worth up to ' + SG.W_SECOND;
  $('rEv').hidden = first; $('gLegend').hidden = first;
  const ghost = $('gGhost'); ghost.hidden = first;
  const trk = $('gTrk');
  if (first) {
    trk.classList.add('fresh'); $('gIn').value = 50; $('gOut').textContent = '?';
    $('gBand').hidden = true; machine.set(0, 0); showTally(0, 0);
    $('rLock').textContent = 'Lock in first guess'; $('rLock').disabled = true;
  } else {
    trk.classList.remove('fresh'); ghost.style.setProperty('--p', (p.g1 / 100).toFixed(4));
    setSlider(p.d != null ? p.d : p.g1); showBand(); machine.set(p.h, p.n - p.h); showTally(p.h, p.n);
    $('rLock').textContent = 'Lock in second guess'; evButtons();
  }
}

function onSlide() {
  const p = R.prog; if (!p || p.phase === 'done') return;
  $('gTrk').classList.remove('fresh'); $('gOut').textContent = String(Math.round(+$('gIn').value));
  if (p.phase === 'first') $('rLock').disabled = false; else p.d = +$('gIn').value;
}
function nudge(dv) {
  const inp = $('gIn'), fresh = $('gTrk').classList.contains('fresh');
  inp.value = Math.max(0, Math.min(100, (fresh ? 50 : +inp.value) + dv)); onSlide();
}

function lockGuess() {
  const p = R.prog; if (!p || R.busy) return;
  if (p.phase === 'first') {
    p.g1 = Math.round(+$('gIn').value); p.phase = 'evidence'; p.d = p.g1;
    track('start/' + (R.slot === 'drill' ? 'drill' : R.slot === 'today' ? 'daily' : 'archive'));
    if (!save.seenHow) { save.seenHow = true; $('how').open = false; }
    persist(); renderGuess(); say('First guess locked at ' + p.g1 + ' percent. You can buy evidence, then lock a second guess.');
    setTimeout(() => bringIntoView($('rLock'), 'nearest'), 30); return;
  }
  if (p.phase !== 'evidence') return;
  const pz = R.pz, g2 = Math.round(+$('gIn').value), sc = SG.scoreRound(p.g1, g2, p.n, pz.x);
  const res = { g1: p.g1, g2, n: p.n, h: p.h, sc: sc.total, t: Date.now() };
  const before = stats();
  let counted = false;
  if (R.slot === 'drill') { const d = save.drills[pz.c] || { n: 0, s: 0 }; d.n++; d.s += sc.total; save.drills[pz.c] = d; }
  else if (R.slot === 'today' && R.dayN === SG.dayNumber()) { save.days[R.dayN] = res; counted = true; }
  else save.arch[R.dayN] = res;
  p.phase = 'done'; p.res = res; persist();
  track(R.slot === 'drill' ? 'play/drill' : counted ? 'play/daily' : 'play/archive');
  const now = stats();
  R.res = res; R.delta = counted ? { r0: before.rating, r1: now.rating, streak: now.streak } : null;
  renderDone(false); refreshChrome();
}

function buyEvidence(k) {
  const p = R.prog, pz = R.pz; if (!p || p.phase !== 'evidence' || R.busy) return;
  k = Math.min(k, SG.MAX_EVIDENCE - p.n); if (k <= 0) return;
  const rng = SG.makeRng(newSeed()), outs = [], notes = [];
  for (let i = 0; i < k; i++) { const o = {}; outs.push(!!pz.sim(rng, o)); notes.push(o.note || ''); }
  let shownN = p.n, shownH = p.h; const base = p.n, token = R.token;
  /* commit before animating, so a reload cannot re-roll the evidence */
  p.n += k; p.h += outs.filter(Boolean).length; persist();
  R.busy = true; evButtons();
  machine.drop(outs, k <= 10 ? 120 : 30, (hit) => {
    if (token !== R.token) return;
    const note = notes[shownN - base]; shownN++; if (hit) shownH++;
    showTally(shownH, shownN); tick(hit);
    $('rNote').textContent = 'Run ' + shownN + ': ' + (note || (hit ? R.pz.yes : R.pz.no));
  }, () => {
    if (token !== R.token) return;
    R.busy = false; showTally(p.h, p.n); showBand(); evButtons();
    say(p.h + ' of ' + p.n + ' runs so far, ' + Math.round(p.h / p.n * 100) + ' percent.');
    if (machine.unit > 1) $('rNote').textContent = 'Each marble now stands for ' + machine.unit + ' runs';
  });
}

const say = (t) => { const s = $('sr'); if (s) s.textContent = t; };
function bringIntoView(node, where) {
  try { node.scrollIntoView({ block: where || 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); } catch (e) { /* older browsers */ }
}
function offBy(e) { return e <= 1 ? 'within 1' : 'off by ' + Math.round(e); }
function renderDone(instant) {
  const pz = R.pz, res = R.res, sc = SG.scoreRound(res.g1, res.g2, res.n, pz.x), token = R.token;
  $('stGuess').hidden = true; $('rEv').hidden = true; $('stDone').hidden = false; $('resBody').hidden = true;
  $('rNote').textContent = ''; $('chartCap').textContent = 'Running the story ' + REVEAL_RUNS.toLocaleString('en-US') + ' times';
  $('shareBox').hidden = true; $('rShare').textContent = 'Copy my result';
  const rng = SG.makeRng(newSeed()); let done = 0, hitsAcc = 0, nextCk = 1, lastTick = 0; R.pts = [];
  const step = (k) => {
    let h = 0;
    for (let i = 0; i < k; i++) { if (pz.sim(rng)) { h++; hitsAcc++; } done++; if (done >= nextCk) { R.pts.push([done, hitsAcc / done * 100]); nextCk = Math.max(done + 1, Math.ceil(done * 1.05)); } }
    return h;
  };
  const chart = () => drawChart($('chart'), { pts: R.pts, g1: res.g1, g2: res.g2, truth: null, total: REVEAL_RUNS });
  const finish = () => {
    if (token !== R.token) return;
    if (!R.pts.length || R.pts[R.pts.length - 1][0] !== done) R.pts.push([done, hitsAcc / done * 100]);
    drawChart($('chart'), { pts: R.pts, g1: res.g1, g2: res.g2, truth: pz.x, total: REVEAL_RUNS });
    showTally(hitsAcc, done);
    $('rNote').textContent = 'Each marble stands for ' + machine.unit + ' runs';
    $('chartCap').textContent = 'The red line is the share of runs where it happened. It settles on the blue line, the exact answer.';
    fillResult(pz, res, sc, instant);
    say('Exact answer ' + fmtPct(pz.x) + '. Your score is ' + sc.total + ' out of 100.');
    if (!instant) bringIntoView($('chart'), 'start');
  };
  if (!instant) bringIntoView($('rQ'), 'start');
  machine.pour(REVEAL_RUNS, instant ? 0 : 3800, step, (h, n) => {
    if (token !== R.token) return;
    showTally(h, n); chart();
    const now = performance.now(); if (now - lastTick > 70) { lastTick = now; tick(Math.random() < h / Math.max(1, n)); }
  }, finish);
}

function fillResult(pz, res, sc, instant) {
  $('resBody').hidden = false;
  $('exactVal').textContent = fmtPct(pz.x);
  $('scV').textContent = SG.verdict(sc);
  const lines = $('scLines'); lines.textContent = '';
  const row = (label, strong, tail, pts, cls) => {
    const dt = el('dt', cls ? { class: cls } : null, [label + ' ']); if (strong) dt.appendChild(el('b', { text: strong })); if (tail) dt.appendChild(document.createTextNode(' ' + tail));
    lines.appendChild(dt); lines.appendChild(el('dd', cls ? { class: cls, text: pts } : { text: pts }));
  };
  row('First guess', res.g1 + '%', '· ' + offBy(sc.e1), '+' + sc.p1 + ' of ' + SG.W_FIRST);
  row('Second guess', res.g2 + '%', '· ' + offBy(sc.e2), '+' + sc.p2 + ' of ' + SG.W_SECOND);
  row('Evidence', plural(res.n, 'run'), '', sc.cost ? '−' + sc.cost : '0');
  const v = $('scV'); v.classList.remove('pop'); if (!instant && !reduceMotion()) { void v.offsetWidth; v.classList.add('pop'); }
  const scN = $('scN');
  if (instant || reduceMotion()) scN.textContent = String(sc.total);
  else {
    const t0 = performance.now(), token = R.token;
    const up = (now) => { if (token !== R.token) return; const k = Math.min(1, (now - t0) / 700); scN.textContent = String(Math.round(sc.total * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(up); };
    requestAnimationFrame(up); chime();
  }
  const meta = $('scMeta'); meta.textContent = '';
  const chip = (t) => meta.appendChild(el('span', { class: 'chip', text: t }));
  if (R.slot === 'today' && save.days[R.dayN]) {
    const st = stats();
    if (R.delta) chip('Rating ' + R.delta.r0 + ' → ' + R.delta.r1); else chip('Rating ' + st.rating);
    if (st.streak > 0) chip(st.streak + '-day streak');
  } else if (R.slot === 'drill') chip('Practice: rating unchanged');
  else chip(save.days[R.dayN] ? 'Played on the day' : 'From the archive: rating unchanged');
  $('whyT').textContent = pz.drill ? 'Why ' + fmtPct(pz.x) + '?' : pz.name;
  $('whyP').textContent = pz.why;
  const wd = $('whyDrill'); wd.hidden = R.slot === 'drill'; wd.textContent = 'Practice this idea: ' + SG.CONCEPT[pz.c].name;
  $('rShare').hidden = R.slot === 'drill';
  $('rAgain').textContent = R.slot === 'drill' ? 'Another drill on this idea' : R.slot === 'arch' ? 'Back to the archive' : 'Practice with a drill';
  $('rYest').hidden = !(R.slot === 'today' && today > 1 && !resultFor(today - 1));
  nextLine();
}
function nextLine() {
  const n = $('rNext');
  if (R.slot !== 'today' || !R.res) { n.textContent = R.slot === 'drill' ? SG.CONCEPT[R.pz.c].primer : ''; return; }
  const now = new Date(), mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), m = Math.max(1, Math.round((mid - now) / 60000));
  n.textContent = 'Next puzzle in ' + (m >= 60 ? Math.floor(m / 60) + ' h ' : '') + (m % 60) + ' min';
}
function shareResult() {
  const pz = R.pz, res = R.res; if (!res) return;
  const sc = SG.scoreRound(res.g1, res.g2, res.n, pz.x), st = stats();
  const site = !IN_CLAUDE && location.protocol === 'https:' ? location.host : '';
  const text = SG.shareText(R.dayN, sc, R.slot === 'today' ? st.streak : 0, site);
  const box = $('shareBox'), btn = $('rShare');
  track('share');
  const fallback = () => { box.value = text; box.hidden = false; box.focus(); box.select(); btn.textContent = 'Select and copy the text below'; };
  try { navigator.clipboard.writeText(text).then(() => { btn.textContent = 'Copied. Paste it anywhere.'; setTimeout(() => { btn.textContent = 'Copy my result'; }, 2600); }, fallback); } catch (e) { fallback(); }
}

/* ------------------------------------------------------------------ views */
let view = 'today';
function refreshChrome() {
  const st = stats(), chip = $('streakChip');
  chip.hidden = st.streak < 1; chip.textContent = st.streak + '-day streak';
}
function show(v, keepHash) {
  if (['today', 'practice', 'archive', 'you'].indexOf(v) < 0) v = 'today';
  view = v;
  ['today', 'practice', 'archive', 'you'].forEach((k) => { $('v-' + k).hidden = k !== v; const t = $('tab-' + k); if (k === v) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
  if (!keepHash) { try { if (location.hash.slice(1) !== v) history.replaceState(null, '', '#' + v); } catch (e) { /* ignore */ } }
  if (machine) machine.stop();
  if (v === 'today') { $('how').open = !save.seenHow; startRound('today', SG.dailyPuzzle(today), today); }
  else if (v === 'practice') renderPractice();
  else if (v === 'archive') renderArchive();
  else renderYou();
  refreshChrome();
}

function drillsLeft() { if (save.free.day !== today) save.free = { day: today, used: 0 }; return Math.max(0, FREE_DRILLS - save.free.used); }
function renderPractice() {
  const cur = save.cur.drill, live = cur && cur.phase !== 'done' ? SG.puzzleById(cur.key) : null;
  $('slot-drill').hidden = true; $('practice-list').hidden = false;
  $('drillQuota').textContent = save.member ? 'Season Pass preview: unlimited drills in every idea.' : FREE_DRILLS + ' free drills a day. ' + plural(drillsLeft(), 'drill') + ' left today.';
  $('quickDrill').textContent = live ? 'Resume your drill' : 'Quick drill, any idea';
  const rows = $('conceptRows'); rows.textContent = '';
  SG.CONCEPTS.forEach((c) => {
    const d = save.drills[c.key];
    rows.appendChild(el('div', { class: 'row' }, [
      el('h3', { text: c.name }), el('p', { text: c.primer }),
      el('span', { class: 'stat', text: d && d.n ? 'Average ' + Math.round(d.s / d.n) + ' over ' + plural(d.n, 'drill') : 'Not tried yet' }),
      el('button', { type: 'button', class: 'go', text: 'Drill', 'aria-label': 'Drill: ' + c.name, onclick: () => newDrill(c.key) }),
    ]));
  });
}
function newDrill(concept) {
  if (!save.member && drillsLeft() < 1) { openPass(); return; }
  if (!save.member) save.free.used++;
  save.seq++;
  const pz = SG.makeDrill(concept, save.seq + '-' + (newSeed() % 100000));
  save.cur.drill = { key: pz.id, phase: 'first', g1: null, n: 0, h: 0 }; persist(true);
  $('practice-list').hidden = true; startRound('drill', pz, 0);
  $('round').scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' });
}
function quickDrill() {
  const cur = save.cur.drill, live = cur && cur.phase !== 'done' ? SG.puzzleById(cur.key) : null;
  if (live) { $('practice-list').hidden = true; startRound('drill', live, 0); return; }
  newDrill(SG.CONCEPTS[Math.floor(Math.random() * SG.CONCEPTS.length)].key);
}

function renderArchive() {
  $('slot-arch').hidden = true; $('archive-list').hidden = false;
  const rows = $('archRows'); rows.textContent = '';
  $('archSub').textContent = today <= 1 ? 'Nothing here yet. Yesterday\'s puzzle shows up tomorrow.' : save.member ? 'Season Pass preview: every past puzzle is open.' : 'Yesterday\'s puzzle is free. The rest come with the Season Pass.';
  for (let n = today - 1; n >= 1 && n > today - 366; n--) {
    const pz = SG.dailyPuzzle(n), res = resultFor(n), open = save.member || n === today - 1 || !!res;
    const btn = res ? el('button', { type: 'button', class: 'go done', text: String(res.sc), 'aria-label': 'No. ' + n + ', your score ' + res.sc + '. See the result.' })
      : el('button', { type: 'button', class: 'go' + (open ? '' : ' locked'), text: open ? 'Play' : 'Pass', 'aria-label': (open ? 'Play No. ' : 'Season Pass needed for No. ') + n });
    btn.addEventListener('click', () => { if (!open) { openPass(); return; } $('archive-list').hidden = true; startRound('arch', pz, n); $('round').scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' }); });
    rows.appendChild(el('div', { class: 'row' }, [
      el('span', { class: 'a-no', text: 'No. ' + pad4(n) + ' · ' + fmtDate(SG.dateOfDay(n)) }),
      el('h3', { text: res ? pz.name : 'Not played' }),
      el('span', { class: 'stat', text: res ? SG.CONCEPT[pz.c].name : 'Difficulty ' + pz.lvl + ' of 4' }),
      btn,
    ]));
  }
}

function renderYou() {
  const st = stats();
  $('rankName').textContent = SG.rankName(st.rating);
  $('stRating').textContent = String(st.rating); $('stStreak').textContent = String(st.streak);
  $('stGames').textContent = String(st.games); $('stAvg').textContent = st.games ? String(Math.round(st.avg)) : '0';
  const hist = st.hist.slice(-14), wrap = $('histWrap'); wrap.hidden = hist.length < 2;
  if (hist.length >= 2) {
    const bars = $('histBars'); bars.textContent = '';
    hist.forEach((h) => { const b = el('i', { title: 'No. ' + h.n + ': ' + h.sc }); b.style.height = Math.max(4, h.sc) + '%'; bars.appendChild(b); });
    $('histFrom').textContent = 'No. ' + hist[0].n; $('histTo').textContent = 'No. ' + hist[hist.length - 1].n;
    bars.setAttribute('aria-label', 'Your last ' + hist.length + ' daily scores: ' + hist.map((h) => h.sc).join(', '));
  }
  const facts = $('facts'); facts.textContent = ''; $('factsEmpty').hidden = st.games >= 3; facts.hidden = st.games < 3;
  if (st.games >= 3) {
    const b = Math.round(st.bias), gain = st.e1 - st.e2;
    facts.appendChild(el('li', { text: Math.abs(b) < 2 ? 'Your first guesses lean neither high nor low.' : 'Your first guesses run ' + plural(Math.abs(b), 'point') + ' too ' + (b > 0 ? 'high' : 'low') + ' on average.' }));
    facts.appendChild(el('li', { text: 'First guesses miss by ' + st.e1.toFixed(1) + ' points on average, second guesses by ' + st.e2.toFixed(1) + '.' }));
    facts.appendChild(el('li', { text: gain > 0.5 ? 'Second-guessing moves you ' + gain.toFixed(1) + ' points closer.' : gain < -0.5 ? 'Second-guessing moves you ' + (-gain).toFixed(1) + ' points further away. Trust your first answer more.' : 'Second-guessing barely changes your accuracy.' }));
    facts.appendChild(el('li', { text: 'You buy ' + Math.round(st.evidence) + ' runs of evidence per puzzle on average.' }));
  }
  /* by idea: daily and archive results plus drills */
  const table = $('ideaTable'), agg = {}; table.textContent = '';
  const add = (c, sc) => { const a = agg[c] || (agg[c] = { n: 0, s: 0 }); a.n++; a.s += sc; };
  Object.keys(save.days).forEach((n) => add(SG.dailyPuzzle(+n).c, save.days[n].sc));
  Object.keys(save.arch).forEach((n) => add(SG.dailyPuzzle(+n).c, save.arch[n].sc));
  Object.keys(save.drills).forEach((c) => { const a = agg[c] || (agg[c] = { n: 0, s: 0 }); a.n += save.drills[c].n; a.s += save.drills[c].s; });
  const keys = SG.CONCEPTS.filter((c) => agg[c.key]).sort((a, b) => agg[a.key].s / agg[a.key].n - agg[b.key].s / agg[b.key].n);
  $('ideaWrap').hidden = !keys.length; $('ideaLock').hidden = save.member || !keys.length; table.hidden = !save.member;
  if (save.member && keys.length) {
    ['Idea', 'Played', 'Average'].forEach((t) => table.appendChild(el('span', { class: 'hd', text: t })));
    keys.forEach((c) => { table.appendChild(el('span', { text: c.name })); table.appendChild(el('span', { text: String(agg[c.key].n) })); table.appendChild(el('span', { text: String(Math.round(agg[c.key].s / agg[c.key].n)) })); });
  }
  $('passState').textContent = save.member ? 'You are previewing the pass-holder side on this device.' : 'You are on the free side: one puzzle a day, yesterday\'s puzzle, and ' + FREE_DRILLS + ' drills.';
  setSwitch($('soundSw'), save.sound); cloudUi();
  const rd = $('reelDay'); rd.max = String(today); if (!rd.value) rd.value = String(Math.max(1, today - 1));
}

/* ------------------------------------------------------------ pass + bits */
function setSwitch(b, on) { b.setAttribute('aria-checked', on ? 'true' : 'false'); }
function openPass() { track('pass/open'); setSwitch($('memberSw'), save.member); const d = $('passDlg'); try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
function closePass() { const d = $('passDlg'); try { d.close(); } catch (e) { d.removeAttribute('open'); } if (view === 'practice') renderPractice(); else if (view === 'archive') renderArchive(); else if (view === 'you') renderYou(); }
function soundUi() {
  const on = save.sound; $('sndWave').style.display = on ? '' : 'none'; $('sndOff').style.display = on ? 'none' : '';
  $('sndBtn').setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on'); setSwitch($('soundSw'), on);
}
function toggleSound() { save.sound = !save.sound; persist(true); soundUi(); if (save.sound) tick(true); }
let resetArmed = 0;
function resetAll() {
  const btn = $('resetBtn'), hint = $('resetHint');
  if (Date.now() - resetArmed > 6000) { resetArmed = Date.now(); btn.textContent = 'Yes, erase'; hint.textContent = 'This cannot be undone. Press again to confirm.'; return; }
  resetArmed = 0; const keep = { member: save.member, sound: save.sound, first: save.first, seen: save.seen };
  save = Object.assign(blankSave(), keep, { seenHow: true }); persist(true); cloudPush(true);
  btn.textContent = 'Erase'; hint.textContent = 'Erased. You are starting fresh.'; renderYou(); refreshChrome();
}

/* ------------------------------------------------------------- reel maker
   Plays one puzzle hands-free in a 9:16 frame so the daily short can be screen-recorded:
   question (4 s), countdown (5 s), 10,000 runs (5.5 s), answer. */
let reelToken = 0, reelMachine = null, reelDayN = 0;
function reelQuiet(q) { $('reelCtl').classList.toggle('quiet', q); }
function closeReel() { reelToken++; if (reelMachine) reelMachine.stop(); $('reel').hidden = true; document.documentElement.style.overflow = ''; }
function playReel(n) {
  const pz = SG.dailyPuzzle(n), token = ++reelToken; reelDayN = n;
  $('reel').hidden = false; document.documentElement.style.overflow = 'hidden';
  $('reelNo').textContent = 'No. ' + pad4(n); $('reelQ').textContent = pz.q; $('reelQ').classList.toggle('long', pz.q.length > 250);
  $('reelYes').textContent = pz.yes; $('reelNo2').textContent = pz.no; $('reelYesN').textContent = '0'; $('reelNoN').textContent = '0';
  ['reelTally', 'reelChart', 'reelAns', 'reelAsk', 'reelFoot'].forEach((id) => { $(id).hidden = true; });
  if (reelMachine) reelMachine.stop();
  reelMachine = Machine($('reelMc')); reelMachine.set(0, 0);
  const at = (ms, fn) => setTimeout(() => { if (token === reelToken) fn(); }, ms);
  reelQuiet(false); at(1200, () => reelQuiet(true));
  at(4000, () => { $('reelAsk').hidden = false; $('reelCount').textContent = '5'; });
  for (let i = 1; i < 5; i++) at(4000 + i * 1000, () => { $('reelCount').textContent = String(5 - i); tick(false); });
  at(9000, () => {
    $('reelAsk').hidden = true; $('reelTally').hidden = false; $('reelChart').hidden = false;
    const rng = SG.makeRng(newSeed()), pts = []; let done = 0, acc = 0, nextCk = 1, lastTick = 0;
    const step = (k) => { let h = 0; for (let i = 0; i < k; i++) { if (pz.sim(rng)) { h++; acc++; } done++; if (done >= nextCk) { pts.push([done, acc / done * 100]); nextCk = Math.max(done + 1, Math.ceil(done * 1.05)); } } return h; };
    const tally = (h, m) => { $('reelYesN').textContent = h.toLocaleString('en-US'); $('reelNoN').textContent = (m - h).toLocaleString('en-US'); $('reelTally').textContent = m.toLocaleString('en-US') + ' runs · ' + (h / m * 100).toFixed(1) + '%'; };
    reelMachine.pour(REVEAL_RUNS, 5500, step, (h, m) => {
      if (token !== reelToken) return;
      tally(h, m); drawChart($('reelChart'), { pts, g1: null, g2: null, truth: null, total: REVEAL_RUNS });
      const now = performance.now(); if (now - lastTick > 70) { lastTick = now; tick(Math.random() < h / Math.max(1, m)); }
    }, () => {
      if (token !== reelToken) return;
      tally(acc, done); $('reelChart').hidden = true; $('reelVal').textContent = fmtPct(pz.x); $('reelAns').hidden = false; $('reelFoot').hidden = false; chime();
      at(6000, () => reelQuiet(false));
    });
  });
}

/* -------------------------------------------------------- cloud backup
   Optional: when this page runs as a Claude artifact, results can be backed up to the viewer's
   private space (data/users/<id>/save) so they follow the player across devices. The game is
   fully playable without it; everything here fails quiet. */
const cloud = { state: 'local', ref: null, remote: null, definitive: false, writing: false, dirty: false, perms: null, timer: 0 };
const cloudDoc = () => ({ v: 1, days: save.days, arch: save.arch, drills: save.drills });
function canon(d) {
  const sortObj = (o) => { const out = {}; Object.keys(o || {}).sort().forEach((k) => { const v = o[k]; out[k] = v && typeof v === 'object' ? sortObj(v) : v; }); return out; };
  return JSON.stringify(sortObj({ days: (d && d.days) || {}, arch: (d && d.arch) || {}, drills: (d && d.drills) || {} }));
}
function cloudUi() {
  const s = $('cloudState'), b = $('cloudBtn'); if (!s) return;
  const msg = { local: 'Your progress is saved in this browser.', ask: 'Your progress is saved in this browser. Back it up to keep it across devices.', busy: 'Connecting to your backup.',
    on: 'Backed up to your Claude account. It follows you across devices.', denied: 'Backup was declined. You can allow it from this page\'s Permissions menu.', slow: 'Backup cannot be reached right now. Your progress is still saved in this browser.',
    off: 'Backup is not available here. Your progress is saved in this browser.' };
  s.textContent = msg[cloud.state] || msg.local; b.hidden = cloud.state !== 'ask';
}
function setCloud(st) { cloud.state = st; cloudUi(); }
function cloudPush(force) {
  if (!cloud.ref || cloud.state !== 'on' || !cloud.definitive) return;
  if (!force && canon(cloudDoc()) === canon(cloud.remote)) return;
  if (cloud.writing) { cloud.dirty = true; return; }
  cloud.writing = true; const doc = JSON.parse(JSON.stringify(cloudDoc()));
  cloud.ref.set(doc).then(() => { cloud.remote = doc; }, () => { /* keep local copy; try again on the next change */ })
    .then(() => { cloud.writing = false; if (cloud.dirty) { cloud.dirty = false; cloudPush(); } });
}
function cloudSnap(snap) {
  const fromCache = !!(snap.metadata && snap.metadata.fromCache);
  if (!fromCache) { cloud.definitive = true; clearTimeout(cloud.timer); if (cloud.state !== 'on') setCloud('on'); }
  const data = snap.exists ? snap.data() : null;
  if (data) {
    cloud.remote = data;
    const merged = SG.mergeSaves(cloudDoc(), data);
    if (canon(merged) !== canon(cloudDoc())) {
      save.days = merged.days; save.arch = merged.arch; save.drills = merged.drills; persist(true);
      if (!R.busy && !(R.prog && R.prog.phase === 'evidence')) show(view, true); else refreshChrome();
    }
  } else if (!fromCache) cloud.remote = null;
  cloudPush();
}
async function cloudStart(interactive) {
  try {
    if (!IN_CLAUDE) { setCloud('local'); return; }
    const perms = await window.claude.use('permissions');
    if (interactive) {
      setCloud('busy');
      if (perms) { const st = await perms.request(['db', 'user']); if (st.db === 'denied') { setCloud('denied'); return; } if (st.db !== 'granted') { setCloud('off'); return; } }
    } else {
      if (!perms) { setCloud('off'); return; }
      const st = await perms.state('db');
      if (st === 'prompt') { setCloud('ask'); return; }
      if (st !== 'granted') { setCloud(st === 'denied' ? 'denied' : 'off'); return; }
    }
    const both = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    const db = both[0], user = both[1];
    if (!db || !user) { setCloud('off'); return; }
    const uid = await user.id();
    if (!uid) { setCloud('off'); return; }
    cloud.ref = db.doc('data/users/' + uid + '/save');
    cloud.timer = setTimeout(() => { if (!cloud.definitive) setCloud('slow'); }, 10000);
    cloud.ref.onSnapshot(cloudSnap, () => { clearTimeout(cloud.timer); cloud.ref = null; setCloud('slow'); });
  } catch (e) { setCloud('off'); }
}

/* ------------------------------------------------------------------- boot */
function boot() {
  loadLocal(); readColors(); soundUi();
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => show(t.getAttribute('data-view'))));
  const inp = $('gIn'); inp.addEventListener('input', onSlide); inp.addEventListener('change', () => { if (R.prog && R.prog.phase === 'evidence') persist(true); });
  inp.addEventListener('pointerdown', () => { if ($('gTrk').classList.contains('fresh')) setTimeout(onSlide, 0); });
  $('gMinus').addEventListener('click', () => nudge(-1)); $('gPlus').addEventListener('click', () => nudge(1));
  $('rLock').addEventListener('click', lockGuess);
  $('ev10').addEventListener('click', () => buyEvidence(10)); $('ev50').addEventListener('click', () => buyEvidence(50));
  $('rShare').addEventListener('click', shareResult);
  $('rBack').addEventListener('click', () => { if (machine) machine.stop(); R.token++; if (R.slot === 'drill') renderPractice(); else renderArchive(); });
  $('rAgain').addEventListener('click', () => { if (R.slot === 'drill') newDrill(R.pz.c); else if (R.slot === 'arch') renderArchive(); else show('practice'); });
  $('rYest').addEventListener('click', () => { const n = today - 1; show('archive'); $('archive-list').hidden = true; startRound('arch', SG.dailyPuzzle(n), n); });
  $('whyDrill').addEventListener('click', () => { const c = R.pz.c; show('practice'); newDrill(c); });
  $('quickDrill').addEventListener('click', quickDrill);
  $('openPass').addEventListener('click', openPass); $('ideaLock').addEventListener('click', openPass);
  $('passClose').addEventListener('click', closePass); $('passDlg').addEventListener('close', () => { if (view === 'practice') renderPractice(); else if (view === 'archive') renderArchive(); else if (view === 'you') renderYou(); });
  $('memberSw').addEventListener('click', () => { save.member = !save.member; persist(true); setSwitch($('memberSw'), save.member); if (save.member) track('pass/preview-on'); });
  $('soundSw').addEventListener('click', toggleSound); $('sndBtn').addEventListener('click', toggleSound);
  $('resetBtn').addEventListener('click', resetAll); $('cloudBtn').addEventListener('click', () => cloudStart(true));
  $('reelGo').addEventListener('click', () => { const n = Math.max(1, Math.min(today, Math.round(+$('reelDay').value) || today - 1 || 1)); $('reelDay').value = n; playReel(n); });
  $('reelClose').addEventListener('click', closeReel); $('reelAgain').addEventListener('click', () => playReel(reelDayN));
  $('reelStage').addEventListener('click', () => { reelQuiet(false); const t = reelToken; setTimeout(() => { if (t === reelToken && $('reelAns').hidden) reelQuiet(true); }, 2500); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('reel').hidden) closeReel(); });
  $('how').addEventListener('toggle', () => { if (!$('how').open && !save.seenHow) { save.seenHow = true; persist(true); } });

  const repaint = () => { readColors(); if (machine) machine.redraw(); if (R.res && !$('stDone').hidden && R.pts.length) drawChart($('chart'), { pts: R.pts, g1: R.res.g1, g2: R.res.g2, truth: $('resBody').hidden ? null : R.pz.x, total: REVEAL_RUNS }); };
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', repaint); } catch (e) { /* old browser */ }
  try { new MutationObserver(repaint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch (e) { /* ignore */ }
  let rw = 0; window.addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(() => { if (machine && !$('round').hidden) machine.resize(); repaint(); }, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(repaint);
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h && h !== view) show(h, true); });
  /* a new puzzle at local midnight, even if the page stays open */
  setInterval(() => { const t = SG.dayNumber(); if (t !== today) { today = t; if (view === 'today' && !R.busy) show('today', true); else refreshChrome(); } else if (view === 'today') nextLine(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { const t = SG.dayNumber(); if (t !== today) { today = t; show(view, true); } } });

  /* the reel maker is a tool for whoever runs the game: shown inside Claude, or on the website with ?maker */
  $('makerPanel').hidden = !(IN_CLAUDE || /[?&]maker\b/.test(location.search));
  show(location.hash.slice(1) || 'today', true);
  trackVisit();
  cloudStart(false);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
