import type { GestureKind } from '../types';

/** Movement (in canvas px) before a press becomes a pan. GDD 26.2: 8 px. */
export const DRAG_THRESHOLD_PX = 8;

/**
 * Classifies a press by its total displacement from the press origin.
 * Same rule for mouse and touch so a camera pan never selects an object.
 */
export function classifyGesture(dx: number, dy: number, threshold: number = DRAG_THRESHOLD_PX): GestureKind {
  return dx * dx + dy * dy >= threshold * threshold ? 'drag' : 'tap';
}
