import type { InteractableKind } from '../data/interactions';

/**
 * Which screen an interaction has open, as pure rules: E toggles, and a full screen (the
 * depot, the market, the fleet, Tobias or the order board) closes when the player walks out of its range. One view at a time.
 */
export type OpenView = InteractableKind | null;

/** Full screens cover the harbor, lock movement and turn the touch controls off. */
export function isFullScreen(view: OpenView): boolean {
  return view === 'depot' || view === 'market' || view === 'fleet' || view === 'tobias' || view === 'orders';
}

export type ViewAction =
  | { readonly type: 'open'; readonly view: InteractableKind }
  | { readonly type: 'close'; readonly view: InteractableKind }
  | null;

/** E or the touch button. Closes whatever is open; otherwise opens the nearest object's view. */
export function onInteract(open: OpenView, nearest: { readonly kind: InteractableKind } | null): ViewAction {
  if (open) {
    return { type: 'close', view: open };
  }
  if (nearest) {
    return { type: 'open', view: nearest.kind };
  }
  return null;
}

/** Every frame. A full screen closes once its object is no longer the one in range. */
export function onRangeCheck(open: OpenView, nearestKind: InteractableKind | null): ViewAction {
  if (open && isFullScreen(open) && nearestKind !== open) {
    return { type: 'close', view: open };
  }
  return null;
}

export function applyViewAction(open: OpenView, action: ViewAction): OpenView {
  if (!action) {
    return open;
  }
  return action.type === 'open' ? action.view : null;
}
