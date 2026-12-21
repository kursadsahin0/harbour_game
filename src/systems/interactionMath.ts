import type { TilePoint } from '../render/iso';

/** Anything the player can interact with: an id and where it is. */
export interface InteractionPoint extends TilePoint {
  readonly id: string;
}

/**
 * The closest interactable within `radius` tiles of the player's feet. Ties go to the
 * earlier entry in the list, so the result is deterministic. Null when none is in range.
 */
export function nearestInteractable<T extends InteractionPoint>(
  feet: TilePoint,
  targets: readonly T[],
  radius: number,
): T | null {
  let best: T | null = null;
  let bestDist = Infinity;
  for (const target of targets) {
    const d = Math.hypot(target.tx - feet.tx, target.ty - feet.ty);
    if (d <= radius && d < bestDist) {
      best = target;
      bestDist = d;
    }
  }
  return best;
}
