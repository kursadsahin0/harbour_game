import { describe, expect, it } from 'vitest';
import {
  interactButton,
  interactHitZone,
  isInsideCircle,
  joystickBase,
  joystickHitZone,
  joystickVector,
  RIGHT_COLUMN_W,
} from './controlLayout';

const W = 900;
const H = 500;

describe('touch control layout', () => {
  it('keeps the joystick bottom-left and the button bottom-right, both on screen', () => {
    const j = joystickBase(W, H);
    const b = interactButton(W, H);
    expect(j.x).toBeLessThan(W / 2);
    expect(b.x).toBeGreaterThan(W / 2);
    expect(j.y).toBeGreaterThan(H / 2);
    expect(b.y).toBeGreaterThan(H / 2);
    expect(j.x - j.radius).toBeGreaterThanOrEqual(0);
    expect(b.x + b.radius).toBeLessThanOrEqual(W);
  });

  it('makes the interact button at least 44 px across, the touch target size in GDD 12', () => {
    expect(interactButton(W, H).radius * 2).toBeGreaterThanOrEqual(44);
  });

  it('keeps the two hit zones from overlapping each other', () => {
    const j = joystickHitZone(W, H);
    const b = interactHitZone(W, H);
    const gap = Math.hypot(b.x - j.x, b.y - j.y);
    expect(gap).toBeGreaterThan(j.radius + b.radius);
  });

  it('tests points against a circle inclusively', () => {
    const c = { x: 10, y: 10, radius: 5 };
    expect(isInsideCircle({ x: 13, y: 14 }, c)).toBe(true);
    expect(isInsideCircle({ x: 16, y: 10 }, c)).toBe(false);
  });

  it('turns a touch into a direction clamped to length 1', () => {
    const base = { x: 0, y: 0, radius: 50 };
    expect(joystickVector({ x: 25, y: 0 }, base)).toEqual({ x: 0.5, y: 0 });
    const far = joystickVector({ x: 300, y: 400 }, base);
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(1, 9);
  });

  // A phone in landscape with Safari's toolbars (user report: E over the harbor badge, joystick
  // over the quest tracker and under the camera cut-out).
  it.each([
    [820, 200],
    [820, 210],
    [740, 260],
    [568, 320],
    [667, 359],
  ])('on a short %ix%i screen keeps the controls in the bottom corners, clear of the HUD', (w, h) => {
    const j = joystickBase(w, h);
    const jz = joystickHitZone(w, h);
    const b = interactButton(w, h);
    const bz = interactHitZone(w, h);
    // On screen.
    expect(j.x - j.radius).toBeGreaterThanOrEqual(0);
    expect(j.y + j.radius).toBeLessThanOrEqual(h);
    expect(b.y + b.radius).toBeLessThanOrEqual(h);
    // The touch zone ends left of the right-hand column (wallet, badge, Map, Journal)...
    expect(bz.x + bz.radius).toBeLessThanOrEqual(w - RIGHT_COLUMN_W + 12);
    // ...and below the quest tracker (top 60 px).
    expect(j.y - j.radius).toBeGreaterThan(60);
    expect(b.y - b.radius).toBeGreaterThan(60);
    // Never on top of each other.
    expect(Math.hypot(bz.x - jz.x, bz.y - jz.y)).toBeGreaterThan(jz.radius + bz.radius);
    expect(b.radius * 2).toBeGreaterThanOrEqual(44);
  });
});
