import Phaser from 'phaser';
import type { Rect } from './depotLayout';
import { buttonKind, buttonText, drawBar, drawButton, drawWoodFrame, FILL, INK, PARCHMENT, WOOD } from './uiTheme';

/**
 * Drawing helpers shared by the P09 screens (Tobias, quests, order board): the same panel,
 * button and text style as the depot, market and harbor screens. Every object drawn is kept,
 * so a redraw first clears the last one.
 */
export const KIT = {
  font: '"Trebuchet MS", system-ui, sans-serif',
  // GDD 19.3: wooden frame, parchment inside (P13.9 UI style). Fills are parchment tones.
  panel: PARCHMENT.base,
  card: PARCHMENT.card,
  cardDone: PARCHMENT.cardDone,
  border: FILL.armed,
  edge: PARCHMENT.edge,
  confirm: FILL.confirm,
  armed: FILL.armed,
  disabled: FILL.disabled,
  barBack: FILL.barBack,
  bar: FILL.bar,
  barDone: FILL.barDone,
  wood: WOOD.mid,
  text: INK.text,
  soft: INK.soft,
  dim: INK.dim,
  gold: INK.gold,
  good: INK.good,
  bad: INK.bad,
} as const;

export interface ButtonOptions {
  readonly enabled?: boolean;
  readonly size?: number;
  readonly fill?: number;
}

/** Called on every enabled button tap (the UI click sound). */
let tapSound: (() => void) | null = null;
export function setTapSound(fn: (() => void) | null): void {
  tapSound = fn;
}

export class ScreenKit {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: number,
  ) {}

  get isEmpty(): boolean {
    return this.objects.length === 0;
  }

  /** Dims the harbor; a tap outside the panel calls onTap (closes). */
  backdrop(onTap: () => void): void {
    const { width, height } = this.scene.scale;
    const bg = this.keep(this.scene.add.rectangle(0, 0, width, height, 0x0a0604, 0.45).setOrigin(0, 0).setDepth(this.depth));
    bg.setInteractive();
    bg.on(Phaser.Input.Events.POINTER_DOWN, onTap);
  }

  /** The panel takes its own taps, so they do not reach the backdrop. A wooden frame, parchment inside. */
  panel(r: Rect): void {
    const g = this.keep(this.scene.add.graphics().setDepth(this.depth + 1));
    drawWoodFrame(g, r);
    this.keep(this.scene.add.zone(r.x, r.y, r.w, r.h).setOrigin(0, 0).setDepth(this.depth + 1).setInteractive());
  }

  box(r: Rect, fill: number, stroke: number = KIT.edge, strokeW = 1): Phaser.GameObjects.Rectangle {
    return this.keep(this.scene.add.rectangle(r.x, r.y, r.w, r.h, fill, 1).setOrigin(0, 0).setStrokeStyle(strokeW, stroke).setDepth(this.depth + 2));
  }

  /** A 0..1 bar. */
  bar(r: Rect, fraction: number, done = false): void {
    drawBar(this.keep(this.scene.add.graphics().setDepth(this.depth + 2)), r, fraction, done);
  }

  /** A button. Disabled ones still take the tap, so it never falls through to the backdrop. */
  button(r: Rect, label: string, onTap: () => void, opts: ButtonOptions = {}): void {
    const enabled = opts.enabled ?? true;
    const kind = buttonKind(enabled, opts.fill);
    drawButton(this.keep(this.scene.add.graphics().setDepth(this.depth + 2)), r, kind);
    const hit = this.keep(this.scene.add.zone(r.x, r.y, r.w, r.h).setOrigin(0, 0).setDepth(this.depth + 2));
    hit.setInteractive({ useHandCursor: enabled });
    if (enabled)
      hit.on(Phaser.Input.Events.POINTER_DOWN, () => {
        tapSound?.();
        onTap();
      });
    this.text(r.x + r.w / 2, r.y + r.h / 2 - 1, label, opts.size ?? 14, buttonText(kind))
      .setOrigin(0.5, 0.5)
      .setAlign('center')
      .setWordWrapWidth(r.w - 8);
  }

  text(x: number, y: number, value: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.keep(this.scene.add.text(x, y, value, { fontFamily: KIT.font, fontSize: `${size}px`, color }).setDepth(this.depth + 3));
  }

  image(x: number, y: number, key: string, scale = 2): Phaser.GameObjects.Image {
    return this.keep(this.scene.add.image(x, y, key).setScale(scale).setDepth(this.depth + 3));
  }

  keep<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.objects.push(obj);
    return obj;
  }

  clear(): void {
    for (const o of this.objects) o.destroy();
    this.objects = [];
  }
}
