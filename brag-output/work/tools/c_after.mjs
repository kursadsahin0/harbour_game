import { start, lockCam, pan } from './lib.mjs';
export const opts = { w: 540, h: 960, dpr: 2, save: '../save-after.json' };
export default async (r) => {
  await start(r); await lockCam(r, 2); await r.idle(2);
  await r.rec('after', 4.4, pan(r, { x: 40, y: 140 }, { x: -10, y: -90 }));
  await r.js(() => window.harborDev.skipMinutes(60 * 8 + 10)); await r.idle(2);
  await r.rec('night', 4.2, pan(r, { x: 0, y: -60 }, { x: 0, y: -100 }));
  console.log(await r.js(() => window.harborDev.time.clockText));
};
