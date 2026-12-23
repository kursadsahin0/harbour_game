export const S = () => window.game.scene.getScene('harbor');
export async function start(r) { await r.click(r.w / 2, r.h * 0.87); await r.idle(4); }
export async function acceptQuest(r) {
  await r.js(() => { const s = window.game.scene.getScene('harbor'); for (const [dx,dy] of [[0,-1],[1,0],[0,1]]) if (s.player.placeAt({ tx: 9.5+dx, ty: 12.45+dy })) return; });
  await r.idle(0.3); await r.key('e'); await r.idle(0.8);
  await clickText(r, 'Görevi al'); await r.idle(0.8);
}
export const state = (r) => r.js(() => { const s = window.game.scene.getScene('harbor'); const f = s.fishing; return { tile: s.player.tile, can: f.canCast, phase: (f.state||f.st||{}).phase, mode: s.mode, open: s.interactions.open }; });
export async function findCast(r) {
  for (let ty = 13; ty <= 20; ty += 0.5) for (let tx = 13; tx <= 19; tx += 0.5) {
    const ok = await r.js(([tx,ty]) => window.game.scene.getScene('harbor').player.placeAt({ tx, ty }), [tx, ty]);
    if (!ok) continue;
    for (const k of ['ArrowRight','ArrowDown','ArrowLeft','ArrowUp']) {
      await r.js(([tx,ty]) => window.game.scene.getScene('harbor').player.placeAt({ tx, ty }), [tx, ty]);
      await r.page.keyboard.down(k); await r.tick(1); await r.page.keyboard.up(k); await r.tick(2);
      const st = await state(r);
      if (st.can) return { tx, ty, key: k, st };
    }
  }
  return null;
}
export async function toCast(r) {
  await r.js(() => window.game.scene.getScene('harbor').player.placeAt({ tx: 14.5, ty: 14.5 }));
  await r.page.keyboard.down('ArrowDown'); await r.tick(1); await r.page.keyboard.up('ArrowDown'); await r.tick(2);
}
// fishing driver usable inside rec(): returns per-frame callback
export function fishDriver(r, { holdFrames = 16, waitMs = 1400 } = {}) {
  let phase = 'pre'; let f0 = 0; let tapsDone = 0;
  return async (i) => {
    const st = await r.js(() => { const f = window.game.scene.getScene('harbor').fishing; return { p: f.state.phase, t: f.state.timerMs, taps: f.state.tapsLeft }; });
    if (phase === 'pre' && i >= 6) { await r.page.keyboard.down('e'); phase = 'charge'; f0 = i; }
    else if (phase === 'charge' && i - f0 >= holdFrames) { await r.page.keyboard.up('e'); phase = 'cast'; }
    else if (phase === 'cast' && st.p === 'waiting') { await r.js((w) => { const f = window.game.scene.getScene('harbor').fishing; if (f.state.waitMs > w) f.state = { ...f.state, waitMs: w }; }, waitMs); phase = 'wait'; }
    else if (phase === 'wait' && st.p === 'hooked' && st.t > 120) { await r.page.keyboard.down('e'); phase = 'hookdown'; }
    else if (phase === 'hookdown') { await r.page.keyboard.up('e'); phase = 'after'; }
    else if (phase === 'after' && st.p === 'fighting' && i % 3 === 0) { await r.page.keyboard.down('e'); phase = 'tapup'; }
    else if (phase === 'tapup') { await r.page.keyboard.up('e'); phase = 'after'; tapsDone++; }
  };
}
export async function lockCam(r, zoom = 2) {
  await r.js((z) => {
    window.__zoom = z;
    const c = window.game.scene.getScene('harbor').camera;
    c.applyZoomAndClamp = function (cx, cy) {
      this.__base = { x: cx, y: cy };
      const zz = window.__zoom; this.zoom = zz; this.camera.setZoom(zz);
      const W = this.scene.scale.width / zz, H = this.scene.scale.height / zz, b = this.bounds;
      if (window.__camOff) { cx += window.__camOff.x; cy += window.__camOff.y; }
      const cl = (v, w, a, len) => (len <= w ? a + len / 2 : Math.min(Math.max(v, a + w / 2), a + len - w / 2));
      this.camera.centerOn(cl(cx, W, b.x, b.width), cl(cy, H, b.y, b.height));
    };
    c.handleResize = function () { const b = this.__base || this.camera.midPoint; this.applyZoomAndClamp(b.x, b.y); };
    c.handleResize();
  }, zoom);
}

export async function clickText(r, text) {
  const b = await r.js((t) => { for (const sc of window.game.scene.scenes) { const o = sc.children.list.find((x) => x.text === t && x.visible); if (o) { const p = o.getBounds(); return { x: p.centerX, y: p.centerY }; } } return null; }, text);
  if (!b) { console.log('no text', text); return false; }
  await r.click(b.x, b.y); return true;
}
export const ease = (u) => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
export function pan(r, from, to) {
  return async (i, n) => { const u = ease(i / Math.max(1, n - 1));
    await r.js(([x, y]) => { window.__camOff = { x, y }; window.game.scene.getScene('harbor').camera.handleResize(); }, [from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u]); };
}
