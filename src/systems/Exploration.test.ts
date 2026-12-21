import { describe, expect, it } from 'vitest';
import { Exploration, type Discovery } from './Exploration';

describe('exploration (P13.6): discovered regions and ports, apart from access', () => {
  it('starts with the start region and its port known', () => {
    const e = new Exploration();
    expect(e.discoveredRegions).toEqual(['A']);
    expect(e.isPortDiscovered('lastHarbor')).toBe(true);
    expect(e.isRegionDiscovered('B')).toBe(false);
    expect(e.version).toBe(0);
  });

  it('records a discovery once and tells its listeners once', () => {
    const e = new Exploration();
    const heard: Discovery[] = [];
    e.onDiscover((d) => heard.push(d));
    expect(e.discoverRegion('B')).toBe(true);
    expect(e.discoverRegion('B')).toBe(false);
    expect(e.discoverRegion('A')).toBe(false);
    expect(e.discoverPort('sandpiper')).toBe(true);
    expect(e.discoverPort('sandpiper')).toBe(false);
    expect(heard).toEqual([
      { kind: 'region', id: 'B' },
      { kind: 'port', id: 'sandpiper' },
    ]);
    expect(e.version).toBe(2);
  });

  it('round-trips through its snapshot and drops ids the world no longer has', () => {
    const e = new Exploration();
    e.discoverRegion('D');
    e.discoverPort('saltmere');
    const back = new Exploration(e.snapshot());
    expect(back.snapshot()).toEqual(e.snapshot());
    const odd = new Exploration({ regions: ['B', 'Z', 'C'], ports: ['crowhead', 'atlantis'] });
    expect(odd.discoveredRegions).toEqual(['A', 'B', 'C']);
    expect(odd.snapshot().ports).toEqual(['lastHarbor', 'crowhead']);
  });

  it('a listener can be removed', () => {
    const e = new Exploration();
    let n = 0;
    const off = e.onDiscover(() => n++);
    off();
    e.discoverRegion('C');
    expect(n).toBe(0);
  });
});
