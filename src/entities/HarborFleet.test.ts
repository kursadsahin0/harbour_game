import { describe, expect, it, vi } from 'vitest';

// HarborFleet only draws: a stub scene stands in for Phaser, so the real fleet logic runs headless.
vi.mock('phaser', () => ({ default: {} }));
vi.mock('../assets/textures', async () => ({
  TEXTURE_KEYS: (await import('../assets/sprites/registry')).TEXTURE_KEYS,
  originOf: () => ({ x: 0.5, y: 0.8 }),
}));

import type Phaser from 'phaser';
import { HARBOR_LAYOUT, seaStation } from '../data/harborLayout';
import { toScreen } from '../render/iso';
import { frame, newWorld } from '../save/saveTestKit';
import type { GameWorld } from '../systems/GameWorld';
import { HarborFleet } from './HarborFleet';

class StubImage {
  x = 0;
  y = 0;
  depth = 0;
  visible = true;
  destroyed = false;
  width = 26;
  height = 16;
  texture: { key: string };
  constructor(key: string) {
    this.texture = { key };
  }
  setTexture(key: string) { this.texture = { key }; return this; }
  setOrigin() { return this; }
  setPosition(x: number, y: number) { this.x = x; this.y = y; return this; }
  setFlipX() { return this; }
  setDepth(d: number) { this.depth = d; return this; }
  setVisible(v: boolean) { this.visible = v; return this; }
  setAlpha() { return this; }
  destroy() { this.destroyed = true; }
}

function stubScene() {
  const images: StubImage[] = [];
  const scene = { add: { image: (_x: number, _y: number, key: string) => { const i = new StubImage(key); images.push(i); return i; } } };
  return { scene: scene as unknown as Phaser.Scene, images };
}

type Sprites = { boat: StubImage; shadow: StubImage; wake: StubImage; bubble: StubImage };
const spritesOf = (fleet: HarborFleet, id: string) => (fleet as unknown as { sprites: Map<string, Sprites> }).sprites.get(id)!;

function worldWithRowboats(n: number): { world: GameWorld; ids: string[] } {
  const world = newWorld();
  world.economy.add(50_000);
  if (n > 2) {
    world.reputation.awardFixed('test:boost', 600); // level 3: pier extensions
    frame(world, 0);
  }
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    if (i >= 2) {
      const pier = world.construction.quote('pier', null, world.economy.balance);
      if (!pier.ok || !world.construction.start(pier, world.economy).ok) throw new Error(`pier ${pier.reason}`);
      frame(world, 60_000);
    }
    const r = world.boats.buy(world.boats.quotePurchase('rowboat', world.economy.balance), world.economy);
    if (!r.ok) throw new Error(r.reason);
    ids.push(r.boat.id);
  }
  return { world, ids };
}

const screenOf = (p: { tx: number; ty: number }) => toScreen(p.tx + 0.5, p.ty + 0.5);

/** Steps world + fleet in 1/60 s frames, checking `check` after each draw. */
function run(world: GameWorld, fleet: HarborFleet, ms: number, check: () => void): void {
  for (let t = 0; t < ms; t += 1000 / 60) {
    frame(world, 1000 / 60);
    fleet.update(world.clock.now());
    check();
  }
}

describe('HarborFleet: a rowboat on a fleet trip never vanishes', () => {
  it('is drawn at the start, all through the trip, while unloading and back at its berth', () => {
    const { world, ids } = worldWithRowboats(1);
    const { scene, images } = stubScene();
    const fleet = new HarborFleet(scene, world.boats, world.clock);
    fleet.update(world.clock.now());
    const sp = spritesOf(fleet, ids[0]);
    const created = images.length;
    expect(sp.boat.visible).toBe(true);

    expect(world.expeditions.dispatch(ids[0], 'z1').ok).toBe(true);
    const boat = () => world.boats.boats[0];
    const statuses = new Set<string>();
    let stationSeen = false;
    const st = screenOf(seaStation(boat().berth));
    run(world, fleet, 120_000, () => {
      statuses.add(boat().status);
      expect(sp.boat.visible, `status ${boat().status}`).toBe(true);
      expect(sp.shadow.visible).toBe(true);
      expect(sp.boat.destroyed).toBe(false);
      if (Math.abs(sp.boat.x - st.x) < 0.5 && Math.abs(sp.boat.y - st.y) <= 2) stationSeen = true;
    });
    expect([...statuses]).toEqual(expect.arrayContaining(['at-sea', 'unloading']));
    expect(stationSeen).toBe(true);
    // Home again at its own berth, and the sprites were never rebuilt.
    const home = screenOf(HARBOR_LAYOUT.berths[boat().berth]);
    expect(sp.boat.x).toBeCloseTo(home.x, 5);
    expect(Math.abs(sp.boat.y - home.y)).toBeLessThanOrEqual(2); // bob
    expect(images.length).toBe(created);
    expect(images.some((i) => i.destroyed)).toBe(false);
  });

  it('stays drawn while waiting for depot space', () => {
    const { world, ids } = worldWithRowboats(1);
    world.inventory.add('sardine', world.inventory.freeUnits); // depot full
    const { scene } = stubScene();
    const fleet = new HarborFleet(scene, world.boats, world.clock);
    expect(world.expeditions.dispatch(ids[0], 'z1').ok).toBe(true);
    const sp = () => spritesOf(fleet, ids[0]);
    let waited = false;
    run(world, fleet, 100_000, () => {
      const b = world.boats.boats[0];
      if (b.status === 'waiting-storage') {
        waited = true;
        expect(sp().boat.visible).toBe(true);
        expect(sp().bubble.visible).toBe(true);
        const berth = screenOf(HARBOR_LAYOUT.berths[b.berth]);
        expect(sp().boat.x).toBeCloseTo(berth.x, 5);
      }
      expect(sp().boat.visible).toBe(true);
    });
    expect(waited).toBe(true);
  });

  it('keeps several boats at sea apart, each sprite with its own boat', () => {
    const { world, ids } = worldWithRowboats(3);
    const { scene } = stubScene();
    const fleet = new HarborFleet(scene, world.boats, world.clock);
    for (const id of ids) expect(world.expeditions.dispatch(id, 'z1').ok).toBe(true);
    run(world, fleet, 30_000, () => {
      for (const id of ids) expect(spritesOf(fleet, id).boat.visible).toBe(true);
    });
    // Mid-trip: each at the station of its own berth, all different.
    const xs = new Set<string>();
    for (const id of ids) {
      const b = world.boats.boats.find((x) => x.id === id)!;
      const st = screenOf(seaStation(b.berth));
      const s = spritesOf(fleet, id).boat;
      expect(s.x).toBeCloseTo(st.x, 5);
      xs.add(`${s.x},${Math.round(s.y)}`);
    }
    expect(xs.size).toBe(ids.length);
  });

  it('a rebuilt fleet view (new sprites) draws the same boat at the same spot and leaves the trip untouched', () => {
    const { world, ids } = worldWithRowboats(1);
    const first = new HarborFleet(stubScene().scene, world.boats, world.clock);
    expect(world.expeditions.dispatch(ids[0], 'z1').ok).toBe(true);
    run(world, first, 20_000, () => undefined);
    const before = JSON.stringify(world.boats.boats[0]);
    const a = spritesOf(first, ids[0]).boat;

    const second = new HarborFleet(stubScene().scene, world.boats, world.clock);
    second.update(world.clock.now());
    const b = spritesOf(second, ids[0]).boat;
    expect(JSON.stringify(world.boats.boats[0])).toBe(before);
    expect(b.visible).toBe(true);
    expect(b.x).toBe(a.x);
    expect(Math.abs(b.y - a.y)).toBeLessThanOrEqual(3); // only the bob phase differs
  });

  it('draws the boat whatever the camera shows: there is no culling to undo', () => {
    const { world, ids } = worldWithRowboats(1);
    const fleet = new HarborFleet(stubScene().scene, world.boats, world.clock);
    expect(world.expeditions.dispatch(ids[0], 'z1').ok).toBe(true);
    // HarborFleet takes no camera input at all: visibility is the trip state alone.
    expect(HarborFleet.length).toBe(3);
    run(world, fleet, 40_000, () => expect(spritesOf(fleet, ids[0]).boat.visible).toBe(true));
  });
});
