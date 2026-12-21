import { describe, expect, it } from 'vitest';
import { interactHitZone, joystickHitZone } from './controlLayout';
import { rectHitsCircle, tutorialHintRect } from './tutorialLayout';

describe('tutorial hint placement (GDD 21 §21.20)', () => {
  for (const [w, h] of [
    [1280, 720],
    [667, 375],
    [568, 320],
    [375, 667],
    [360, 640],
    [320, 568],
  ] as const) {
    it(`${w}×${h}: on screen and never over the joystick or the action button`, () => {
      const r = tutorialHintRect(w, h, true);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(w);
      expect(r.y + r.h).toBeLessThanOrEqual(h);
      expect(rectHitsCircle(r, joystickHitZone(w, h))).toBe(false);
      expect(rectHitsCircle(r, interactHitZone(w, h))).toBe(false);
      expect(r.w).toBeGreaterThanOrEqual(200);
    });
  }

  it('sits at the bottom centre without touch controls', () => {
    const r = tutorialHintRect(1280, 720, false);
    expect(r.x + r.w / 2).toBe(640);
    expect(r.y + r.h).toBeLessThan(720);
  });
});
