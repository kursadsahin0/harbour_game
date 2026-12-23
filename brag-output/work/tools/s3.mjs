import { start, acceptQuest, toCast } from './lib.mjs';
import { fishDriver } from './lib.mjs';
export default async (r) => {
  await start(r); await acceptQuest(r); await toCast(r); await r.idle(0.5);
  const drv = fishDriver(r);
  await r.rec('fishtest', 7, async (i) => { await drv(i); if (i % 15 === 0) console.log(i, JSON.stringify(await r.js(() => window.game.scene.getScene('harbor').fishing.state))); });
};
