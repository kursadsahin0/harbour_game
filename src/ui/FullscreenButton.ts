import Phaser from 'phaser';
import type { Fullscreen } from '../core/fullscreen';
import { drawButton } from './uiTheme';

/** Side of the square button (a 44 px touch target, like the HUD's other buttons). */
export const FULLSCREEN_BUTTON_SIZE = 44;
const ICON = 0xf6e8c6;

/**
 * A small wooden square with a pixel fullscreen icon: four corner brackets that point out
 * (enter) or in (leave). Used on the title screen and in the HUD under the journal button.
 * It toggles on pointer *up*: a touch's pointer-down comes from `touchstart`, which browsers do
 * not count as a gesture that may open fullscreen; `touchend` and a mouse release are.
 * Hidden where fullscreen is unavailable (CrazyGames build, iPhone Safari, an iframe without
 * `allow="fullscreen"`).
 */
export class FullscreenButton {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly icon: Phaser.GameObjects.Graphics;
  private readonly hit: Phaser.GameObjects.Zone;
  private readonly offChange: () => void;
  private drawnKey = '';
  private right = 0;
  private top = 0;
  private shown = false;
  private destroyed = false;

  /** @param onPress called on pointer-down, so a screen-wide tap handler can ignore this tap */
  constructor(
    scene: Phaser.Scene,
    private readonly fullscreen: Fullscreen,
    depth: number,
    onPress?: () => void,
  ) {
    const s = FULLSCREEN_BUTTON_SIZE;
    this.bg = scene.add.graphics().setDepth(depth);
    this.icon = scene.add.graphics().setDepth(depth + 1);
    this.hit = scene.add.zone(0, 0, s, s).setOrigin(1, 0).setDepth(depth + 2);
    this.hit.setInteractive({ useHandCursor: true });
    this.hit.on(Phaser.Input.Events.POINTER_DOWN, (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      onPress?.();
    });
    this.hit.on(Phaser.Input.Events.POINTER_UP, () => this.fullscreen.toggle());
    this.offChange = fullscreen.onChange(() => this.redraw(true));
  }

  /** Whether the button is shown at all here. */
  get available(): boolean {
    return this.fullscreen.available;
  }

  /** Places the button by its top-right corner; hidden when `visible` is false or unavailable. */
  place(right: number, top: number, visible: boolean): void {
    this.right = Math.round(right);
    this.top = Math.round(top);
    this.shown = visible && this.fullscreen.available;
    this.redraw(false);
  }

  private redraw(force: boolean): void {
    const active = this.fullscreen.active;
    const key = `${this.right}|${this.top}|${this.shown}|${active}`;
    if (!force && key === this.drawnKey) return;
    this.drawnKey = key;
    const s = FULLSCREEN_BUTTON_SIZE;
    const x = this.right - s;
    const y = this.top;
    this.bg.clear();
    this.icon.clear();
    this.hit.setPosition(this.right, this.top);
    if (this.hit.input) this.hit.input.enabled = this.shown;
    if (!this.shown) return;
    drawButton(this.bg, { x, y, w: s, h: s }, 'wood');
    // Four corner brackets in a 20 px square: 2 px strokes, 7 px arms. Enter: each bracket hugs
    // its outer corner, arms running inward. Leave: it moves inward, arms running out to the edge.
    const L = 7;
    const T = 2;
    const span = 20;
    const left = x + Math.round((s - span) / 2);
    const topY = y + Math.round((s - span) / 2) - 1;
    this.icon.fillStyle(ICON, 1);
    for (const cx of [0, 1] as const) {
      for (const cy of [0, 1] as const) {
        const inX = cx === 0 ? 1 : -1; // towards the middle
        const inY = cy === 0 ? 1 : -1;
        let cellX = cx === 0 ? left : left + span - T;
        let cellY = cy === 0 ? topY : topY + span - T;
        if (active) {
          cellX += inX * (L - T);
          cellY += inY * (L - T);
        }
        const dirX = active ? -inX : inX;
        const dirY = active ? -inY : inY;
        this.icon.fillRect(dirX > 0 ? cellX : cellX + T - L, cellY, L, T);
        this.icon.fillRect(cellX, dirY > 0 ? cellY : cellY + T - L, T, L);
      }
    }
  }

  /** Removes the button and its fullscreen listener (call on the scene's shutdown or a rebuild). */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.offChange();
    this.bg.destroy();
    this.icon.destroy();
    this.hit.destroy();
  }
}
