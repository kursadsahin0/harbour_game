export default async (r) => {
  await r.click(960, 940); await r.idle(4);
  const res = await r.js(() => { const s = window.game.scene.getScene('harbor');
    for (const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[0.8,0.6],[1.2,0.3]]) { if (s.player.placeAt({ tx: 9.5+dx, ty: 12.45+dy })) return [dx,dy]; } return null; });
  console.log('placed', res);
  await r.idle(0.5);
  await r.key('e'); await r.idle(1.5);
  await r.shot('t2.png');
  console.log(await r.js(() => { const s = window.game.scene.getScene('harbor'); return JSON.stringify({ mode: s.mode, tile: s.player.tile, cur: s.interactions.current?.id, open: s.interactions.open }); }));
};
