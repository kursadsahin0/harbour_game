// Deterministic capture rig for LAST HARBOR: virtual time, one rAF tick per captured frame.
// Usage: node rig.mjs <script.mjs>   — the script exports default async (r) => { ... }
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const FPS = 30;
const STEP = 1000 / FPS;

const init = () => {
  let vt = 0;
  let queue = [];
  let id = 0;
  const realNow = performance.now.bind(performance);
  const t0Date = Date.now();
  window.__vt = { get: () => vt };
  performance.now = () => vt;
  Date.now = () => t0Date + vt;
  window.requestAnimationFrame = (cb) => { queue.push({ id: ++id, cb }); return id; };
  window.cancelAnimationFrame = (x) => { queue = queue.filter((q) => q.id !== x); };
  window.__tick = (ms, n = 1) => {
    for (let i = 0; i < n; i++) {
      vt += ms;
      const q = queue; queue = [];
      for (const { cb } of q) { try { cb(vt); } catch (e) { console.error(e); } }
    }
    return vt;
  };
  void realNow;
};

export async function makeRig({ w = 1920, h = 1080, dpr = 1, outDir, save = null }) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  await ctx.addInitScript(init);
  if (save) await ctx.addInitScript((data) => { try { localStorage.setItem('last-harbor.save', data); } catch {} }, fs.readFileSync(save, 'utf8'));
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 200)); });
  page.on('pageerror', (e) => console.log('pageerror:', String(e).slice(0, 300)));
  await page.goto('http://localhost:5199/');
  fs.mkdirSync(outDir, { recursive: true });
  let frame = 0;
  const r = {
    page, w, h,
    async tick(n = 1) { await page.evaluate(([s, k]) => window.__tick(s, k), [STEP, n]); },
    // advance real-ish time without capturing (setTimeouts get a little real time too)
    async idle(seconds) { const n = Math.round(seconds * FPS); for (let i = 0; i < n; i += 10) await r.tick(Math.min(10, n - i)); },
    async shot(name) { await page.screenshot({ path: path.join(outDir, name) }); },
    // capture `seconds` of footage into clip folder, frame by frame
    async rec(clip, seconds, each) {
      const dir = path.join(outDir, clip); fs.mkdirSync(dir, { recursive: true });
      const n = Math.round(seconds * FPS);
      for (let i = 0; i < n; i++) {
        if (each) await each(i, n);
        await r.tick(1);
        await page.screenshot({ path: path.join(dir, String(i).padStart(4, '0') + '.png') });
      }
      frame += n;
    },
    js: (fn, arg) => page.evaluate(fn, arg),
    async key(k, holdFrames = 2) { await page.keyboard.down(k); await r.tick(holdFrames); await page.keyboard.up(k); await r.tick(1); },
    async click(x, y) { await page.mouse.click(x, y); await r.tick(2); },
    close: () => browser.close(),
  };
  // let boot run
  await page.waitForTimeout(1500);
  await r.idle(3);
  return r;
}

if (process.argv[2]) {
  const mod = await import(path.resolve(process.argv[2]));
  const r = await makeRig({ outDir: path.resolve(process.argv[3] || '../cap'), ...(mod.opts || {}) });
  try { await mod.default(r); } finally { await r.close(); }
}
