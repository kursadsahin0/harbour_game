// Type only: the pure rules below are tested without a browser (Phaser needs `window`).
import type Phaser from 'phaser';

/**
 * Shrinks the whole game on short screens (D-P15-19). Every HUD panel, button and font is sized
 * in screen pixels; on a phone in landscape with Safari's toolbars (about 820×210) they covered
 * most of the picture. Below UI_SCALE_REF_H the game is laid out on a larger virtual screen
 * (size / scale) and the canvas is shown at the real size, so everything keeps its proportions
 * and layout code needs no change: it only ever sees `scene.scale.width/height`.
 *
 * Phaser 4.2's RESIZE mode always makes the game exactly the parent's size, so the game runs in
 * NONE mode and this module does the resizing: the canvas gets the virtual size, its CSS the real
 * size. Input stays right: Phaser maps pointers through the canvas's on-screen rectangle.
 */

/** Below this height (CSS px) the game shrinks. */
export const UI_SCALE_REF_H = 320;
/**
 * The smallest scale: 12 px HUD text is then about 9.6 px on screen. Was 0.7 (8.4 px); the user
 * found the text too small on the phone and asked for it "a bit bigger".
 */
export const UI_SCALE_MIN = 0.8;

/** The display scale for a parent of this size: 1 down to UI_SCALE_REF_H, then smaller. */
export function uiScaleFor(width: number, height: number): number {
  if (!(width > 0) || !(height > 0) || height >= UI_SCALE_REF_H) return 1;
  const s = Math.max(UI_SCALE_MIN, height / UI_SCALE_REF_H);
  // Steps of 1/40 so small size changes (a toolbar sliding) do not re-layout for nothing.
  return Math.floor(s * 40) / 40;
}

/** The virtual game size for a parent of this size. */
export function virtualSize(width: number, height: number): { width: number; height: number; scale: number } {
  const scale = uiScaleFor(width, height);
  return { width: Math.max(1, Math.floor(width / scale)), height: Math.max(1, Math.floor(height / scale)), scale };
}

/** Keeps the game's size in step with its parent element; returns a function that stops it. */
export function installUiScale(game: Phaser.Game, parent: HTMLElement): () => void {
  let last = '';
  const apply = (): void => {
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (!(w > 0) || !(h > 0)) return;
    const v = virtualSize(w, h);
    const key = `${w}x${h}`;
    if (key === last) return;
    last = key;
    const scale = game.scale;
    scale.zoom = v.scale;
    scale.resize(v.width, v.height);
    // Set the CSS size every time: Phaser's NONE-mode resize skips it when it equals the game size,
    // which would leave a stale size after going back to scale 1.
    const style = game.canvas.style;
    style.width = `${w}px`;
    style.height = `${h}px`;
    scale.refresh();
  };
  const observer = new ResizeObserver(apply);
  observer.observe(parent);
  window.addEventListener('orientationchange', apply);
  if (game.isBooted) apply();
  else game.events.once('ready', apply); // Phaser.Core.Events.READY
  return () => {
    observer.disconnect();
    window.removeEventListener('orientationchange', apply);
  };
}
