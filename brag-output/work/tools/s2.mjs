import { start, acceptQuest, findCast, state } from './lib.mjs';
export default async (r) => {
  await start(r); await acceptQuest(r);
  console.log(JSON.stringify(await state(r)));
  const c = await findCast(r); console.log(JSON.stringify(c));
  console.log(await r.js(() => Object.keys(window.game.scene.getScene('harbor').fishing)));
};
