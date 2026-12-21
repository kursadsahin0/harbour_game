import { interactHitZone, joystickHitZone, type Circle } from './controlLayout';
import type { Rect } from './depotLayout';

/**
 * Where the tutorial hint goes (GDD 21 §21.20). The old hint sat over the touch joystick on small
 * phones. Now it is placed between the joystick and the action button when there is room, and
 * otherwise above both of them, never inside their touch zones; without touch it sits at the
 * bottom centre. Pure numbers, tested at desktop, landscape phone and small portrait sizes.
 */
export const HINT_H = 46;
const EDGE = 8;
const GAP = 8;
const MIN_MIDDLE = 240;
const MAX_W = 560;

export function tutorialHintRect(width: number, height: number, touch: boolean): Rect {
  if (!touch) {
    const w = Math.min(MAX_W, width - 2 * EDGE);
    return { x: Math.round((width - w) / 2), y: height - HINT_H - 14, w, h: HINT_H };
  }
  const joy = joystickHitZone(width, height);
  const act = interactHitZone(width, height);
  const left = joy.x + joy.radius + GAP;
  const right = act.x - act.radius - GAP;
  if (right - left >= MIN_MIDDLE) {
    const w = Math.min(MAX_W, right - left);
    return { x: Math.round(left + (right - left - w) / 2), y: height - HINT_H - 14, w, h: HINT_H };
  }
  // Too narrow: above the touch zones, full width.
  const top = Math.min(joy.y - joy.radius, act.y - act.radius) - GAP - HINT_H;
  const w = Math.min(MAX_W, width - 2 * EDGE);
  return { x: Math.round((width - w) / 2), y: Math.max(EDGE, Math.round(top)), w, h: HINT_H };
}

/** True when the rectangle and the circle share any point. */
export function rectHitsCircle(r: Rect, c: Circle): boolean {
  const nx = Math.max(r.x, Math.min(c.x, r.x + r.w));
  const ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
  return Math.hypot(nx - c.x, ny - c.y) < c.radius;
}
