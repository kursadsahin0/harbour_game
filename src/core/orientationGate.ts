import type { PauseController } from '../platform/PauseController';
import type { PlatformTarget } from '../platform/targets/types';

/**
 * Landscape only on phones and tablets (D-P15-18). A touch device held upright gets a full-screen
 * "turn your device" card and the game pauses with the 'orientation' reason; turning it back hides
 * the card and lifts only that reason (an ad or platform pause keeps its own). Desktop windows are
 * never blocked, whatever their shape: a narrow browser window is not a phone.
 *
 * GamePix is the exception: its rules ask for a game that plays in both orientations with no
 * "turn your device" prompt (P14.1 report, GamePix row "Mobil / yön"), so its build keeps D-P11.1-03.
 *
 * No `screen.orientation.lock()`: browsers allow it only in fullscreen, and the portals run the
 * game in their own iframe, so the card is the one behaviour that works everywhere.
 */

/** Whether this build asks phones and tablets to play in landscape (D-P15-18). */
export function landscapeOnly(target: PlatformTarget): boolean {
  return target !== 'gamepix';
}

/** True when this screen must be turned before play: a touch-first device in portrait. */
export function mustRotate(width: number, height: number, coarsePointer: boolean): boolean {
  if (!coarsePointer) return false;
  if (!(width > 0) || !(height > 0)) return false;
  return height > width;
}

export interface OrientationGateEnv {
  readonly win: Pick<Window, 'innerWidth' | 'innerHeight' | 'addEventListener' | 'removeEventListener' | 'matchMedia'>;
  /** The card element (index.html #rotate-hint); shown with the `shown` class. */
  readonly card: HTMLElement | null;
}

/** Watches size and orientation; returns a function that removes the listeners. */
export function installOrientationGate(env: OrientationGateEnv, pause: PauseController): () => void {
  const coarse = env.win.matchMedia('(pointer: coarse)');
  const check = (): void => {
    const rotate = mustRotate(env.win.innerWidth, env.win.innerHeight, coarse.matches);
    env.card?.classList.toggle('shown', rotate);
    if (rotate) pause.pause('orientation');
    else pause.resume('orientation');
  };
  check();
  env.win.addEventListener('resize', check);
  env.win.addEventListener('orientationchange', check);
  // The pointer kind can change without a resize (a tablet's keyboard detached; device emulation).
  coarse.addEventListener?.('change', check);
  return () => {
    env.win.removeEventListener('resize', check);
    env.win.removeEventListener('orientationchange', check);
    coarse.removeEventListener?.('change', check);
  };
}
