import { describe, expect, it } from 'vitest';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import { dockById } from '../data/world/ports';
import { accessAreaAt } from '../data/world/regionAccess';
import { CAPTAIN } from '../data/captainBoat';
import { seaRoute } from './docking';
import { travelCheck, type TravelState } from './mapTravel';
import { accessContext, blockingAreaAt, type AccessContext } from './regionAccess';
import { SeaCollision } from './seaTravel';

const ctx = (level: number, ...types: string[]) => accessContext(level, types.map((typeId) => ({ typeId })));
const atHome = (c: AccessContext, over: Partial<TravelState> = {}): TravelState => ({
  ctx: c,
  hasBoat: true,
  mode: 'aboard',
  night: false,
  dockedAt: 'lastHarbor',
  walkArea: null,
  docking: false,
  ...over,
});

describe('map travel check (P13.6)', () => {
  it('only to open regions, with the lock reasons when closed', () => {
    const locked = travelCheck('B', atHome(ctx(1, 'rowboat')));
    expect(locked.ok).toBe(false);
    expect(!locked.ok && locked.reasons).toEqual(['Liman Sv.3 gerekir (şu an Sv.1)', 'Motorbot gerekir (en iyi teknen: Kayık)']);
    const open = travelCheck('B', atHome(ctx(3, 'motorSkiff')));
    expect(open.ok && open.dock.id).toBe('sandpiper');
  });

  it('Far Waters has no port: never a map trip there', () => {
    const r = travelCheck('E', atHome(ctx(99, 'purseSeiner')));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reasons[0]).toMatch(/liman yok/);
  });

  it('refuses at night, without a boat, during docking and to the port the captain is at', () => {
    const c = ctx(5, 'trawler');
    expect(travelCheck('B', atHome(c, { night: true })).ok).toBe(false);
    expect(travelCheck('B', atHome(c, { hasBoat: false })).ok).toBe(false);
    expect(travelCheck('B', atHome(c, { docking: true })).ok).toBe(false);
    expect(travelCheck('A', atHome(c)).ok).toBe(false);
    expect(travelCheck('A', atHome(c, { dockedAt: null })).ok).toBe(true); // under way in A: back to the Last Harbor
  });

  it('on foot, only from the port where the boat is moored', () => {
    const c = ctx(3, 'motorSkiff');
    expect(travelCheck('B', atHome(c, { mode: 'onFoot', walkArea: 'lastHarbor' })).ok).toBe(true);
    expect(travelCheck('B', atHome(c, { mode: 'onFoot', walkArea: null })).ok).toBe(false);
    expect(travelCheck('A', atHome(c, { mode: 'onFoot', dockedAt: 'sandpiper', walkArea: 'sandpiper' })).ok).toBe(true);
  });
});

describe('the route a map trip sails obeys the same locks as steering by hand', () => {
  const seaFor = (c: AccessContext, current: string | null) =>
    new SeaCollision(WORLD_TERRAIN, (tx, ty) => blockingAreaAt(tx, ty, c, current as never) !== null);
  const home = dockById('lastHarbor')!;
  const sandpiper = dockById('sandpiper')!;
  const saltmere = dockById('saltmere')!;
  const crowhead = dockById('crowhead')!;

  it('finds a safe route to an open port that never enters a locked area', () => {
    const c = ctx(3, 'motorSkiff');
    for (const target of [sandpiper, saltmere]) {
      const route = seaRoute(seaFor(c, 'A'), home.berth, target.berth);
      expect(route, target.id).not.toBeNull();
      for (const p of route!) {
        const a = accessAreaAt(p.tx, p.ty);
        expect(a === null || ['A', target.regionId].includes(a.regionId), `${target.id} ${p.tx},${p.ty}`).toBe(true);
      }
    }
  });

  it('has no route into a locked region', () => {
    expect(seaRoute(seaFor(ctx(3, 'motorSkiff'), 'A'), home.berth, crowhead.berth)).toBeNull();
    expect(seaRoute(seaFor(ctx(1, 'rowboat'), 'A'), home.berth, sandpiper.berth)).toBeNull();
  });

  it('the boat at every port can float (the hull fits the berth)', () => {
    const sea = seaFor(ctx(5, 'trawler'), null);
    for (const d of [home, sandpiper, saltmere, crowhead]) expect(sea.canFloat(d.berth, CAPTAIN.hullHalfTiles), d.id).toBe(true);
  });
});
