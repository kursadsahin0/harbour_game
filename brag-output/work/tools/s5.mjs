import { start, lockCam } from './lib.mjs';
export const opts = { w: 540, h: 960, dpr: 2, save: '../save-after.json' };
export default async (r) => {
  await start(r); await lockCam(r, 2); await r.idle(2);
  await r.shot('a1.png');
  await r.js(() => { window.__camOff = { x: 0, y: -80 }; window.game.scene.getScene('harbor').camera.handleResize(); });
  await r.idle(0.5); await r.shot('a2.png');
  await r.js(() => { window.harborDev.skipMinutes(60 * 15); }); await r.idle(2); await r.shot('a3.png');
  console.log(await r.js(() => { const s = window.game.scene.getScene('harbor'); return JSON.stringify({ tile: s.player.tile, clock: window.harborDev.time.clockText, cams: s.cameras.main.midPoint }); }));
};
