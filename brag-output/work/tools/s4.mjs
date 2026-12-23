import { start, acceptQuest, toCast, lockCam } from './lib.mjs';
export const opts = { w: 540, h: 960, dpr: 2 };
export default async (r) => {
  await r.shot('p0.png');
  await start(r); await lockCam(r, 2); await acceptQuest(r); await toCast(r); await r.idle(1);
  await r.shot('p1.png');
};
