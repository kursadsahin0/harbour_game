import type { Point } from '../types';
import { clampLength } from '../systems/movement';

/**
 * Touch control layout in screen pixels. Pure functions, so the zones can be tested.
 * Zones are kept away from the map centre; the joystick lives bottom-left and the
 * interact button bottom-right, leaving the rest of the screen for camera drag.
 */

export interface Circle {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

const JOY_RADIUS = 56;
const JOY_HIT_RADIUS = 96;
const BUTTON_RADIUS = 40;
const BUTTON_HIT_RADIUS = 56;
const MARGIN_X = 96;
const MARGIN_Y = 110;

/**
 * Short landscape screens (a phone in Safari with its toolbars: about 800×200). The controls were
 * placed 110 px above the bottom, which put the E button in the middle of the right-hand column
 * (wallet, harbor badge, Map, Journal) and the joystick against the quest tracker. Below this
 * height both shrink into the bottom corners and the button moves left of that column.
 */
export const SHORT_SCREEN_H = 360;
const SHORT_JOY_RADIUS = 44;
const SHORT_JOY_HIT = 70;
const SHORT_BUTTON_HIT = 50;
const SHORT_EDGE = 12;
/** The right-hand HUD column: 96 px buttons 12 px from the edge (SeaMapView, ExtHud), plus a gap. */
export const RIGHT_COLUMN_W = 12 + 96 + 10;

function isShort(height: number): boolean {
  return height < SHORT_SCREEN_H;
}

export function joystickBase(_width: number, height: number): Circle {
  if (isShort(height)) {
    const r = SHORT_JOY_RADIUS;
    return { x: SHORT_EDGE + r + 4, y: height - SHORT_EDGE - r, radius: r };
  }
  return { x: MARGIN_X, y: height - MARGIN_Y, radius: JOY_RADIUS };
}

/** Area where a touch starts the joystick. */
export function joystickHitZone(width: number, height: number): Circle {
  const base = joystickBase(width, height);
  return { x: base.x, y: base.y, radius: isShort(height) ? SHORT_JOY_HIT : JOY_HIT_RADIUS };
}

export function interactButton(width: number, height: number): Circle {
  if (isShort(height)) {
    const r = BUTTON_RADIUS;
    return { x: width - RIGHT_COLUMN_W - r, y: height - SHORT_EDGE - r, radius: r };
  }
  return { x: width - MARGIN_X, y: height - MARGIN_Y, radius: BUTTON_RADIUS };
}

export function interactHitZone(width: number, height: number): Circle {
  const button = interactButton(width, height);
  return { x: button.x, y: button.y, radius: isShort(height) ? SHORT_BUTTON_HIT : BUTTON_HIT_RADIUS };
}

export function isInsideCircle(p: Point, c: Circle): boolean {
  return Math.hypot(p.x - c.x, p.y - c.y) <= c.radius;
}

/** Joystick direction from its base to a touch point, clamped to length 1. */
export function joystickVector(touch: Point, base: Circle): Point {
  return clampLength({ x: (touch.x - base.x) / base.radius, y: (touch.y - base.y) / base.radius });
}
