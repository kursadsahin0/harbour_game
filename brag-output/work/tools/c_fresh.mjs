import { start, lockCam, pan, acceptQuest, toCast, fishDriver } from './lib.mjs';
export const opts = { w: 540, h: 960, dpr: 2 };
export default async (r) => {
  await start(r); await lockCam(r, 2); await r.idle(1);
  await r.rec('fresh', 3.4, pan(r, { x: 10, y: -150 }, { x: 0, y: -40 }));
  await r.js(() => { window.__camOff = null; });
  await r.js(() => { const s = window.game.scene.getScene('harbor'); for (const [dx,dy] of [[0,-1],[1,0],[0,1]]) if (s.player.placeAt({ tx: 9.5+dx, ty: 12.45+dy })) return; });
  await r.idle(0.4); await r.key('e'); await r.idle(0.3);
  await r.rec('tobias', 3.2);
  const { clickText } = await import('./lib.mjs'); await clickText(r, 'Görevi al'); await r.idle(1.5);
  await toCast(r); await r.idle(1.5);
  const drv = fishDriver(r);
  await r.rec('fish', 6.0, drv);
};
