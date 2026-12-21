import { describe, expect, it } from 'vitest';
import { contactShadowCentre, DEPTH, SUN } from './lighting';
import { WORLD_SCENE_BOUNDS } from '../world/worldGrid';

describe('lighting', () => {
  it('casts shadows down and to the right, matching the top-left light', () => {
    expect(SUN.shadowOffsetX).toBeGreaterThan(0);
    expect(SUN.shadowOffsetY).toBeLessThan(0); // shadow centre sits just above the base line
    const centre = contactShadowCentre({ x: 100, y: 200 });
    expect(centre.x).toBe(100 + SUN.shadowOffsetX);
    expect(centre.y).toBe(200 + SUN.shadowOffsetY);
  });

  it('orders ground layers: water, ground, foam, flat decks, then standing objects by base y', () => {
    expect(DEPTH.water).toBeLessThan(DEPTH.ground);
    expect(DEPTH.ground).toBeLessThan(DEPTH.foam);
    expect(DEPTH.foam).toBeLessThan(DEPTH.flat);
    // Standing objects use their base y, anywhere in the world, which must sit between the
    // flat layers and the overlays.
    expect(DEPTH.flat).toBeLessThan(0);
    expect(DEPTH.flat).toBeLessThan(WORLD_SCENE_BOUNDS.y - 1000);
    expect(DEPTH.flyingAbove).toBeGreaterThan(540);
    expect(DEPTH.nightOverlay).toBeGreaterThan(WORLD_SCENE_BOUNDS.y + WORLD_SCENE_BOUNDS.height + 1000);
    expect(DEPTH.lights).toBeGreaterThan(DEPTH.nightOverlay);
    expect(DEPTH.flyingAbove).toBeGreaterThan(DEPTH.lights);
    expect(DEPTH.hud).toBeGreaterThan(DEPTH.flyingAbove);
  });
});
