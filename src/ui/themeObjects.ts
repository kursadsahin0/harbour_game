import Phaser from 'phaser';
import { drawButton, drawCard, drawWoodFrame, PARCHMENT, type Box, type ButtonKind } from './uiTheme';

/**
 * Phaser objects for the UI style (P13.9, GDD 19.3): a screen's wooden frame, a plank button and
 * a parchment card. Each returns the objects it made so the screen can keep and destroy them.
 */

/** The screen frame; its zone takes the taps on the panel so they do not reach the backdrop. */
export function addPanelFrame(scene: Phaser.Scene, r: Box, depth: number, band = 6): Phaser.GameObjects.GameObject[] {
  const g = scene.add.graphics().setDepth(depth);
  drawWoodFrame(g, r, band);
  const hit = scene.add.zone(r.x, r.y, r.w, r.h).setOrigin(0, 0).setDepth(depth).setInteractive();
  return [g, hit];
}

/**
 * A plank button. A disabled one still takes the tap (so it never falls through to the
 * backdrop) and may answer it with `onDisabledTap`.
 */
export function addPlankButton(
  scene: Phaser.Scene,
  r: Box,
  depth: number,
  kind: ButtonKind,
  onTap: () => void,
  onDisabledTap?: () => void,
): Phaser.GameObjects.GameObject[] {
  const g = scene.add.graphics().setDepth(depth);
  drawButton(g, r, kind);
  const hit = scene.add.zone(r.x, r.y, r.w, r.h).setOrigin(0, 0).setDepth(depth);
  const enabled = kind !== 'disabled';
  hit.setInteractive({ useHandCursor: enabled });
  if (enabled) hit.on(Phaser.Input.Events.POINTER_DOWN, onTap);
  else if (onDisabledTap) hit.on(Phaser.Input.Events.POINTER_DOWN, onDisabledTap);
  return [g, hit];
}

/** A parchment card; `interactive` makes its zone take taps (returned last). */
export function addCard(
  scene: Phaser.Scene,
  r: Box,
  depth: number,
  fill: number = PARCHMENT.card,
  edge: number = PARCHMENT.edge,
  edgeW = 1,
  interactive = false,
): Phaser.GameObjects.GameObject[] {
  const g = scene.add.graphics().setDepth(depth);
  drawCard(g, r, fill, edge, edgeW);
  if (!interactive) return [g];
  const hit = scene.add.zone(r.x, r.y, r.w, r.h).setOrigin(0, 0).setDepth(depth).setInteractive({ useHandCursor: true });
  return [g, hit];
}

/** The dimmed world behind a screen: a warm dark wash. */
export const BACKDROP = { color: 0x0a0604, alpha: 0.45 } as const;
