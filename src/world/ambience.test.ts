import { describe, expect, it } from 'vitest';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import { toScreen, toTile } from '../render/iso';
import { rainDrops, rainSplashes, seabirds, seaGlints, swellAt, WakeTrails, WAKE_LIFE_MS } from './ambience';

const view = (tx: number, ty: number, w = 1024, h = 768) => {
  const p = toScreen(tx, ty);
  return { x: p.x - w / 2, y: p.y - h / 2, width: w, height: h };
};

describe('P13.7 sea swell', () => {
  it('is calm at the Last Harbor and livelier at Grey Wind and in the Far Waters', () => {
    const harbor = swellAt(18, 15);
    expect(harbor).toBeCloseTo(0.25, 5);
    expect(swellAt(110, -40)).toBeGreaterThan(1); // Grey Wind Rocks
    expect(swellAt(170, 110)).toBeGreaterThan(1); // Far Waters
    expect(swellAt(85, 85)).toBeGreaterThan(harbor); // Sandpiper, beyond the calm radius
  });
});

describe('P13.7 sea glints', () => {
  it('are fixed in the world: the same tick gives the same glints in overlapping views', () => {
    const a = seaGlints(view(140, -30), 9, WORLD_TERRAIN);
    const b = seaGlints({ ...view(140, -30), x: view(140, -30).x + 200 }, 9, WORLD_TERRAIN);
    const key = (g: number[]) => {
      const s = new Set<string>();
      for (let i = 0; i < g.length; i += 3) s.add(`${g[i]},${g[i + 1]},${g[i + 2]}`);
      return s;
    };
    const sa = key(a);
    const shared = [...key(b)].filter((k) => sa.has(k));
    expect(shared.length).toBeGreaterThan(5);
  });

  it('sit on the 2 px block grid and only over open water', () => {
    const g = seaGlints(view(110, -40), 4, WORLD_TERRAIN);
    expect(g.length).toBeGreaterThan(0);
    for (let i = 0; i < g.length; i += 3) {
      expect(g[i] % 2).toBe(0);
      expect(g[i + 1] % 2).toBe(0);
      const t = toTile({ x: g[i] + 3, y: g[i + 1] + 1 });
      expect(WORLD_TERRAIN.kindAt(Math.floor(t.tx), Math.floor(t.ty))).toBe('DeepWater');
    }
  });

  it('are fewer in the harbor than on the cold open sea, and change over time', () => {
    let harbor = 0;
    let cold = 0;
    for (let t = 0; t < 48; t++) {
      harbor += seaGlints(view(30, 20), t, WORLD_TERRAIN).length;
      cold += seaGlints(view(140, -30), t, WORLD_TERRAIN).length;
    }
    expect(cold).toBeGreaterThan(harbor * 2);
    expect(seaGlints(view(140, -30), 3, WORLD_TERRAIN)).not.toEqual(seaGlints(view(140, -30), 30, WORLD_TERRAIN));
  });

  it('halve on low quality', () => {
    let full = 0;
    let low = 0;
    for (let t = 0; t < 24; t++) {
      full += seaGlints(view(140, -30), t, WORLD_TERRAIN, 1).length;
      low += seaGlints(view(140, -30), t, WORLD_TERRAIN, 0.5).length;
    }
    expect(low).toBeLessThan(full * 0.7);
  });
});

describe('P13.7 rain', () => {
  it('falls: the same drop moves down between two moments, and the field depends only on the world cell', () => {
    const r = view(22, 12);
    const a = rainDrops(r, 1000);
    const b = rainDrops(r, 1050);
    expect(a.length).toBe(b.length);
    expect(a.length).toBeGreaterThan(300);
    expect(a).not.toEqual(b);
    expect(rainDrops(r, 1000)).toEqual(a); // deterministic for a view and a moment
  });

  it('is about half as dense on low quality', () => {
    const r = view(22, 12);
    expect(rainDrops(r, 0, 0.5).length).toBeLessThan(rainDrops(r, 0, 1).length * 0.6);
  });

  it('rings only on water', () => {
    const s = rainSplashes(view(22, 12), 2, WORLD_TERRAIN);
    expect(s.length).toBeGreaterThan(0);
    for (let i = 0; i < s.length; i += 3) {
      const t = toTile({ x: s[i] + 3, y: s[i + 1] + 1 });
      expect(WORLD_TERRAIN.isWater(Math.floor(t.tx), Math.floor(t.ty))).toBe(true);
    }
  });
});

describe('P13.7 distant seabirds', () => {
  it('glide slowly across the view and use the four bird frames', () => {
    const r = view(60, 60, 3000, 2000);
    const a = seabirds(r, 10000);
    const b = seabirds(r, 10100);
    expect(a.length).toBeGreaterThan(0);
    expect(a.length).toBe(b.length);
    for (let i = 0; i < a.length; i += 3) {
      expect(Math.abs(b[i] - a[i])).toBeLessThan(10); // ≤ ~40 px/s: a distant, slow glide
      expect([0, 1, 2, 3]).toContain(a[i + 2]);
    }
  });
});

describe('P13.7 wake trails', () => {
  it('drop puffs behind a moving boat, keep them where they fell, and let them fade', () => {
    const w = new WakeTrails();
    for (let i = 0; i < 20; i++) {
      w.track('b', 100 + i * 4, 50, true);
      w.step(16);
    }
    expect(w.puffs.length).toBeGreaterThan(5);
    const first = { ...w.puffs[0] };
    w.track('b', 300, 50, true);
    expect(w.puffs[0].x).toBe(first.x);
    w.step(WAKE_LIFE_MS);
    expect(w.puffs.length).toBe(0); // all faded once their life is over
  });

  it('leave nothing for a boat at rest, and stay within a fixed pool', () => {
    const w = new WakeTrails();
    for (let i = 0; i < 50; i++) w.track('b', 100, 50, false);
    expect(w.puffs.length).toBe(0);
    for (let i = 0; i < 500; i++) w.track('b', i * 10, 0, true);
    expect(w.puffs.length).toBeLessThanOrEqual(64);
  });

  it('pick fresh frames first', () => {
    expect(WakeTrails.frameOf(0)).toBe(0);
    expect(WakeTrails.frameOf(WAKE_LIFE_MS - 1)).toBe(3);
  });
});
