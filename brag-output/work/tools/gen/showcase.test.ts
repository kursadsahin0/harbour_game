import { test } from 'vitest';
import fs from 'node:fs';
import { newWorld, frame, capture, POSITION_AT } from '../../../../src/save/saveTestKit';
import { serializeSave } from '../../../../src/save/SaveSerializer';
import { BUILDINGS } from '../../../../src/data/buildings';

test('showcase save', () => {
  const world = newWorld(11);
  world.economy.add(900_000);
  world.reputation.awardFixed('brag:boost', 60_000);
  frame(world, 0);
  const log: string[] = [];
  for (let pass = 0; pass < 6; pass++) {
    for (const id of Object.keys(BUILDINGS) as (keyof typeof BUILDINGS)[]) {
      world.construction.allowQuestRepair(id);
      for (let guard = 0; guard < 8; guard++) {
        const plots = world.construction.needsPlot(id) && !world.construction.plotOf(id)
          ? world.construction.plotOptions(id).filter((o) => !o.failure).map((o) => o.plot.id)
          : [world.construction.plotOf(id)];
        const q = world.construction.quote(id, plots[0] ?? null, world.economy.balance);
        if (!q.ok) { log.push(`${id} p${pass}: ${q.reason}`); break; }
        const st = world.construction.start(q, world.economy);
        if (!st.ok) { log.push(`${id} start: ${(st as any).reason}`); break; }
        for (let k = 0; k < 200 && world.construction.site; k++) frame(world, 60_000);
      }
    }
  }
  const boats: string[] = [];
  for (const t of ['rowboat', 'rowboat', 'motorSkiff', 'motorSkiff', 'trawler'] as const) {
    const r = world.boats.buy(world.boats.quotePurchase(t, world.economy.balance), world.economy);
    if (r.ok) boats.push(r.boat.id); else log.push(`boat ${t}: ${r.reason}`);
  }
  frame(world, 1000);
  world.economy.restoreBalance(4_250);
  log.push('levels ' + JSON.stringify(world.construction.buildingLevels));
  log.push('rep level ' + world.reputation.level + ' coins ' + world.economy.balance + ' boats ' + boats.join(','));
  const save = capture(world, undefined, POSITION_AT);
  fs.writeFileSync(__dirname + '/../../save-after.json', serializeSave(save));
  fs.writeFileSync(__dirname + '/../../save-log.txt', log.join('\n'));
});
