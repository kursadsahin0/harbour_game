import { describe, expect, it } from 'vitest';
import { CAPTAIN, waterObstacleTiles } from '../captainBoat';
import { isDeckTileWith, PIER_EXTENSION_RECTS } from '../harborLayout';
import { PLAYER } from '../player';
import { inTileRect } from '../../render/iso';
import { CollisionSystem } from '../../systems/CollisionSystem';
import { canBoard, SeaCollision } from '../../systems/seaTravel';
import { components, reachMask } from '../../world/reachability';
import { cellIndex, inWorld, WORLD_GRID } from '../../world/worldGrid';
import { createBaseTerrain, reachableOnFoot, walkableOnFoot, WORLD_TERRAIN } from './harborTerrain';
import { DOCKS, dockById, dockPropTiles, HOME_DOCK, openDocks, type DockId } from './ports';
import { ISLANDS, REGIONS, regionById, type RegionId } from './regions';
import { dockAreaOf, dockAreaRect, dockAreaSize, inDockArea, reachableFromDock, walkBoundsOf } from './walkZones';

/**
 * Ports of P13.5: one dock per region the captain can reach now (Last Harbor, Sandpiper, Crowhead
 * in Grey Wind Rocks, Saltmere), none in Far Waters. Checked against the real world terrain and
 * the collision the scene uses, with every pier extension built and every level's water decor in
 * place (the hardest case for the boat).
 */
const T = WORLD_TERRAIN;
const ALL_EXTENSIONS = PIER_EXTENSION_RECTS.length;
const obstacles = waterObstacleTiles(99);
const sea = new SeaCollision(T, (tx, ty) => isDeckTileWith(ALL_EXTENSIONS, Math.floor(tx), Math.floor(ty)) || obstacles.has(`${Math.floor(tx)},${Math.floor(ty)}`));
const collision = CollisionSystem.forHarbor();
const feet = PLAYER.feetRadiusTiles;
const regionOf = (tx: number, ty: number): RegionId | null => REGIONS.find((r) => inTileRect(r.rect, Math.floor(tx), Math.floor(ty)))?.id ?? null;

describe('port data', () => {
  it('has the four P13.5 docks, ids unique, each in the region it names', () => {
    expect(DOCKS.map((d) => d.id).sort()).toEqual(['crowhead', 'lastHarbor', 'saltmere', 'sandpiper']);
    for (const d of DOCKS) {
      expect(regionOf(d.berth.tx, d.berth.ty), `${d.id} berth`).toBe(d.regionId);
      expect(regionOf(d.disembark.tx, d.disembark.ty), `${d.id} disembark`).toBe(d.regionId);
      expect(inTileRect(regionById(d.regionId).rect, Math.floor(d.berth.tx), Math.floor(d.berth.ty))).toBe(true);
    }
    const byRegion = Object.fromEntries(DOCKS.map((d) => [d.id, d.regionId]));
    expect(byRegion).toEqual({ lastHarbor: 'A', sandpiper: 'B', crowhead: 'C', saltmere: 'D' });
  });

  it('has no dock in Far Waters (region E opens in P13.6)', () => {
    expect(DOCKS.some((d) => d.regionId === 'E')).toBe(false);
    const e = regionById('E').rect;
    for (const d of DOCKS) for (const r of d.deck) expect(inTileRect(e, r.tx0, r.ty0) || inTileRect(e, r.tx1, r.ty1), d.id).toBe(false);
  });

  it('keeps every dock inside the world, and all of them open', () => {
    for (const d of DOCKS) {
      for (const p of [d.berth, d.disembark]) expect(inWorld(Math.floor(p.tx), Math.floor(p.ty)), d.id).toBe(true);
      for (const r of d.deck) expect(inWorld(r.tx0, r.ty0) && inWorld(r.tx1, r.ty1), d.id).toBe(true);
    }
    expect(openDocks()).toHaveLength(DOCKS.length);
  });

  it('keeps the Last Harbor dock on the P13.4 mooring by the main pier, painting nothing', () => {
    const home = dockById(HOME_DOCK);
    expect(home?.berth).toEqual(CAPTAIN.mooring);
    expect(home?.deck).toEqual([]);
    expect(canBoard(home!.disembark, home!.berth, CAPTAIN.boardRadiusTiles)).toBe(true);
  });

  it('looks up docks by id and refuses unknown ones', () => {
    expect(dockById('saltmere')?.name).toBe('Saltmere Quay');
    expect(dockById('farWaters')).toBeNull();
    expect(dockById(null)).toBeNull();
    expect(dockById(undefined)).toBeNull();
  });

  it('gives Saltmere a look of its own: a stone quay, warehouses and flags', () => {
    const s = dockById('saltmere')!;
    expect(s.style).toBe('stone');
    expect(s.props.filter((p) => p.kind === 'warehouse').length).toBeGreaterThanOrEqual(2);
    expect(s.props.some((p) => p.kind === 'flag')).toBe(true);
    for (const d of DOCKS.filter((x) => x.id !== 'saltmere')) expect(d.style).toBe('wood');
  });
});

describe('dock terrain', () => {
  const base = createBaseTerrain();

  it('paints each deck as Dock over former shallow water or beach, never over deep water or rock', () => {
    for (const d of DOCKS) {
      for (const r of d.deck) {
        for (let ty = r.ty0; ty <= r.ty1; ty++) {
          for (let tx = r.tx0; tx <= r.tx1; tx++) {
            expect(T.kindAt(tx, ty), `${d.id} ${tx},${ty}`).toBe('Dock');
            expect(['ShallowWater', 'Sand', 'Grass', 'Dock'], `${d.id} under ${tx},${ty}`).toContain(base.kindAt(tx, ty));
          }
        }
      }
    }
  });

  it('changes nothing else: only deck cells differ from the generated world', () => {
    const deck = new Set<string>();
    for (const d of DOCKS) for (const r of d.deck) for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) deck.add(`${tx},${ty}`);
    let changed = 0;
    for (let ty = WORLD_GRID.minTy; ty < WORLD_GRID.minTy + WORLD_GRID.rows; ty++) {
      for (let tx = WORLD_GRID.minTx; tx < WORLD_GRID.minTx + WORLD_GRID.cols; tx++) {
        if (T.kindAt(tx, ty) === base.kindAt(tx, ty)) continue;
        expect(deck.has(`${tx},${ty}`), `${tx},${ty}`).toBe(true);
        changed++;
      }
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('joins jetties to islands only through their decks: every other island neighbour is still shallow water', () => {
    const land = components((tx, ty) => T.isLand(tx, ty));
    const labels = new Set(ISLANDS.map((i) => land.labels[cellIndex(Math.floor(i.tx), Math.floor(i.ty))]));
    for (let ty = WORLD_GRID.minTy; ty < WORLD_GRID.minTy + WORLD_GRID.rows; ty++) {
      for (let tx = WORLD_GRID.minTx; tx < WORLD_GRID.minTx + WORLD_GRID.cols; tx++) {
        if (!labels.has(land.labels[cellIndex(tx, ty)])) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (T.isLand(tx + dx, ty + dy)) continue;
          const k = T.kindAt(tx + dx, ty + dy);
          if (k === 'Dock') {
            const owner = DOCKS.find((d) => d.deck.some((r) => inTileRect(r, tx + dx, ty + dy)));
            expect(owner, `dock next to island at ${tx + dx},${ty + dy}`).toBeDefined();
          } else {
            expect(k, `${tx},${ty}`).toBe('ShallowWater');
          }
        }
      }
    }
  });
});

describe('berths and landing spots', () => {
  it.each(DOCKS.map((d) => [d.id, d] as const))('%s: the moored hull floats, clear of the deck and of every obstacle', (_id, d) => {
    expect(sea.canFloat(d.berth)).toBe(true);
    // The hull box never covers a Dock cell (the boat lies beside the deck, not on it).
    for (const sx of [-1, 0, 1]) for (const sy of [-1, 0, 1]) {
      expect(T.kindAt(Math.floor(d.berth.tx + sx * CAPTAIN.hullHalfTiles), Math.floor(d.berth.ty + sy * CAPTAIN.hullHalfTiles))).not.toBe('Dock');
    }
  });

  it.each(DOCKS.map((d) => [d.id, d] as const))('%s: the disembark spot is on the deck or the shore, free of props, and the boat is within reach', (_id, d) => {
    expect(['Dock', 'Sand', 'Grass']).toContain(T.kindAt(Math.floor(d.disembark.tx), Math.floor(d.disembark.ty)));
    expect(collision.canStand(d.disembark, feet)).toBe(true);
    expect(dockPropTiles().has(`${Math.floor(d.disembark.tx)},${Math.floor(d.disembark.ty)}`)).toBe(false);
    expect(canBoard(d.disembark, d.berth, CAPTAIN.boardRadiusTiles), 'reboarding from where they landed').toBe(true);
    // Player and boat never overlap: the feet stand outside the hull's box.
    expect(Math.max(Math.abs(d.disembark.tx - d.berth.tx), Math.abs(d.disembark.ty - d.berth.ty))).toBeGreaterThan(CAPTAIN.hullHalfTiles + feet);
  });

  it('puts props on walkable dock or shore tiles only, never on the berth or the disembark spot', () => {
    for (const d of DOCKS) {
      for (const p of d.props) {
        const k = T.kindAt(Math.floor(p.tx), Math.floor(p.ty));
        expect(['Dock', 'Sand', 'Grass'], `${d.id} ${p.kind} at ${p.tx},${p.ty}`).toContain(k);
        expect(Math.hypot(p.tx - d.berth.tx, p.ty - d.berth.ty), `${d.id} ${p.kind}`).toBeGreaterThan(0.9);
      }
    }
  });
});

describe('walking at the ports (BFS over each whole area)', () => {
  const ids = DOCKS.map((d) => d.id);

  it('gives each port a walkable area of its own, reachable from its disembark spot', () => {
    for (const d of DOCKS) {
      expect(inDockArea(d, d.disembark), d.id).toBe(true);
      expect(dockAreaOf(d.disembark), d.id).toBe(d.id);
      expect(dockAreaSize(d.id), d.id).toBeGreaterThan(d.id === 'crowhead' ? 20 : 40);
    }
    // The areas never touch: a walker always stays where they landed.
    const others = (id: DockId) => DOCKS.filter((x) => x.id !== id);
    for (const d of DOCKS) for (const o of others(d.id)) expect(inDockArea(o, d.disembark), `${d.id} in ${o.id}`).toBe(false);
  });

  it('keeps the Last Harbor area the P13.3 one (spawn-based)', () => {
    expect(dockAreaOf(PLAYER.spawn)).toBe('lastHarbor');
    expect(inDockArea(dockById('lastHarbor')!, { tx: -10.5, ty: 5.5 })).toBe(reachableOnFoot({ tx: -10.5, ty: 5.5 }));
  });

  it.each(ids.filter((id) => id !== 'lastHarbor'))('%s: every walkable cell of the area walks back to the dock, and the deck joins the land', (id) => {
    const d = dockById(id)!;
    const rect = dockAreaRect(id)!;
    const back = reachMask(d.disembark, walkableOnFoot);
    let land = 0;
    let cellsInArea = 0;
    for (let ty = rect.ty0; ty <= rect.ty1; ty++) {
      for (let tx = rect.tx0; tx <= rect.tx1; tx++) {
        if (!inDockArea(d, { tx, ty })) continue;
        cellsInArea++;
        // 4-neighbour steps are symmetric: reachable from the dock = can walk back to it.
        expect(back[cellIndex(tx, ty)], `${id} ${tx},${ty}`).toBe(1);
        if (T.isLand(tx, ty)) land++;
      }
    }
    expect(cellsInArea).toBe(dockAreaSize(id));
    expect(land, `${id}: the deck reaches walkable land`).toBeGreaterThan(10);
  });

  it('closes rocks and water to walking: the Crowhead cliffs and the sea are outside every area', () => {
    const crow = dockById('crowhead')!;
    const r = dockAreaRect('crowhead')!;
    let rock = 0;
    for (let ty = r.ty0 - 3; ty <= r.ty1 + 3; ty++) {
      for (let tx = r.tx0 - 3; tx <= r.tx1 + 3; tx++) {
        const k = T.kindAt(tx, ty);
        if (k === 'Rock' || k === 'DeepWater' || k === 'ShallowWater') {
          expect(inDockArea(crow, { tx, ty }), `${k} at ${tx},${ty}`).toBe(false);
          if (k === 'Rock') rock++;
        }
      }
    }
    expect(rock, 'Crowhead has cliffs round its beach').toBeGreaterThan(0);
  });

  it('accepts a spot on a port only through its area, never a cut-off island or the open sea', () => {
    expect(reachableFromDock(dockById('saltmere')!.disembark)).toBe(true);
    expect(reachableFromDock({ tx: 0.5, ty: 140.5 })).toBe(true); // Saltmere's coast, P13.0 centre
    expect(reachableFromDock({ tx: 165.5, ty: 95.5 })).toBe(false); // Misty, Far Waters: no dock
    expect(reachableFromDock({ tx: 150.5, ty: 150.5 })).toBe(false);
    expect(reachableFromDock({ tx: Number.NaN, ty: 1 })).toBe(false);
  });

  it('frames each port on foot: the camera bounds hold the whole area', () => {
    for (const d of DOCKS.filter((x) => x.id !== 'lastHarbor')) {
      const b = walkBoundsOf(d.id);
      const r = dockAreaRect(d.id)!;
      const s = { x: (r.tx0 - r.ty0) * 16 + 480, y: (r.tx0 + r.ty0) * 8 + 48 };
      expect(s.x >= b.x && s.x <= b.x + b.width && s.y >= b.y && s.y <= b.y + b.height, d.id).toBe(true);
    }
  });
});
