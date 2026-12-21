import type { Point } from '../types';

/**
 * Smooth camera follow with look-ahead (P13.4, camera-systems skill). Pure TypeScript.
 *
 * The focus closes on the goal by 1 - exp(-rate · dt) each frame, the frame-rate independent form
 * (a fixed lerp per frame would trail far more at 30 fps than at 144). The goal is the target
 * plus a lead along its velocity, capped, so the view opens up in the direction of travel.
 */
export interface FollowConfig {
  /** Smoothing rate, 1/s: higher is snappier. */
  readonly rate: number;
  /** Look-ahead: this many seconds of the target's velocity... */
  readonly leadSeconds: number;
  /** ...but never more than this many pixels. */
  readonly maxLeadPx: number;
}

/** The point the camera aims for: the target plus a capped lead along its velocity. */
export function followGoal(target: Point, velocity: Point, cfg: FollowConfig): Point {
  let lx = velocity.x * cfg.leadSeconds;
  let ly = velocity.y * cfg.leadSeconds;
  const len = Math.hypot(lx, ly);
  if (len > cfg.maxLeadPx) {
    lx *= cfg.maxLeadPx / len;
    ly *= cfg.maxLeadPx / len;
  }
  return { x: target.x + lx, y: target.y + ly };
}

/** One follow step of `deltaMs` from `focus` toward the goal for this target and velocity. */
export function followStep(focus: Point, target: Point, velocity: Point, deltaMs: number, cfg: FollowConfig): Point {
  const goal = followGoal(target, velocity, cfg);
  const t = 1 - Math.exp(-cfg.rate * Math.max(0, deltaMs) / 1000);
  return { x: focus.x + (goal.x - focus.x) * t, y: focus.y + (goal.y - focus.y) * t };
}
