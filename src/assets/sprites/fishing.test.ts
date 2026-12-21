import { describe, expect, it } from 'vitest';
import { ALL_SPECIES } from '../../data/fishing';
import { PALETTE } from '../pixel/palette';
import { buildBite, buildBobber, buildFish, buildRipple, buildRod, FISH_SPECIES_WITH_SPRITE, ROD_GRIP, ROD_KINDS, ROD_TIP } from './fishing';

describe('fishing sprites', () => {
  it('draws a fish for every species in the table', () => {
    expect(FISH_SPECIES_WITH_SPRITE.map((s) => s.id).sort()).toEqual(ALL_SPECIES.map((s) => s.id).sort());
  });

  it('uses only palette materials in every fish', () => {
    for (const s of ALL_SPECIES) {
      for (const m of buildFish(s.id).materials()) {
        expect(PALETTE[m], `${s.id} uses ${m}`).toBeDefined();
      }
    }
  });

  it('keeps every rod grip inside its frame', () => {
    for (const kind of ROD_KINDS) {
      const g = buildRod(kind);
      expect(g.inBounds(ROD_GRIP.x, ROD_GRIP.y)).toBe(true);
      expect(g.anchorX).toBe(ROD_GRIP.x);
      expect(g.anchorY).toBe(ROD_GRIP.y);
    }
  });

  it('draws each rod tip where the tip offset says, so the line starts at the rod', () => {
    for (const kind of ROD_KINDS) {
      const g = buildRod(kind);
      const t = ROD_TIP[kind];
      const x = ROD_GRIP.x + t.x;
      const y = ROD_GRIP.y + t.y;
      expect(g.inBounds(x, y), `${kind} tip in frame`).toBe(true);
      expect(g.get(x, y), `${kind} tip drawn`).toBe('wood');
    }
  });

  it('builds the bobber, bite mark and ripple with palette materials and anchors inside the frame', () => {
    for (const g of [buildBobber(), buildBite(), buildRipple()]) {
      expect(g.anchorX).toBeGreaterThanOrEqual(0);
      expect(g.anchorX).toBeLessThan(g.width);
      expect(g.anchorY).toBeGreaterThanOrEqual(0);
      expect(g.anchorY).toBeLessThan(g.height);
      for (const m of g.materials()) {
        expect(PALETTE[m]).toBeDefined();
      }
    }
  });
});
