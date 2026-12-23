import Phaser from 'phaser';
import type { Fullscreen } from '../core/fullscreen';
import { t } from '../i18n';
import { KIT } from './screenKit';
import { drawButton, drawWoodFrame, INK } from './uiTheme';

/** Side of the square button (a 44 px touch target, like the HUD's other buttons). */
export const FULLSCREEN_BUTTON_SIZE = 44;
const ICON = 0xf6e8c6;

/**
 * A small wooden square with a pixel fullscreen icon: four corner brackets that point out
 * (enter) or in (leave). Used on the title screen and in the HUD under the journal button.
 * It toggles on pointer *up*: a touch's pointer-down comes from `touchstart`, which browsers do
 * not count as a gesture that may open fullscreen; `touchend` and a mouse release are.
 * Hidden where fullscreen is unavailable (CrazyGames build, an iframe without
 * `allow="fullscreen"`). On iPhone Safari, which has no page fullscreen, the local build keeps
 * the button and a tap shows a card on how to add the game to the home screen instead.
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
  private tip: Phaser.GameObjects.GameObject[] = [];

  /** @param onPress called on pointer-down, so a screen-wide tap handler can ignore this tap */
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly fullscreen: Fullscreen,
    depth: number,
    private readonly onPress?: () => void,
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
    this.hit.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.fullscreen.available) this.fullscreen.toggle();
      else if (this.fullscreen.homeScreenTip) this.showTip();
    });
    this.offChange = fullscreen.onChange(() => this.redraw(true));
  }

  /** Places the button by its top-right corner; hidden when `visible` is false or unavailable. */
  place(right: number, top: number, visible: boolean): void {
    this.right = Math.round(right);
    this.top = Math.round(top);
    this.shown = visible && this.fullscreen.offered;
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

  /**
   * iPhone: a card over the whole screen with the "Add to Home Screen" steps. A tap anywhere
   * closes it; its press goes through onPress too, so the title does not start on that tap.
   */
  private showTip(): void {
    this.closeTip();
    const scene = this.scene;
    const { width: W, height: H } = scene.scale;
    const depth = 5000;
    const shade = scene.add.rectangle(0, 0, W, H, 0x080812, 0.65).setOrigin(0).setDepth(depth).setInteractive();
    shade.on(Phaser.Input.Events.POINTER_DOWN, (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      this.onPress?.();
    });
    shade.on(Phaser.Input.Events.POINTER_UP, () => this.closeTip());

    const w = Math.min(W - 24, 440);
    const pad = 14;
    const title = scene.add
      .text(0, 0, t('iPhone’da tam ekran'), { fontFamily: KIT.font, fontSize: '17px', fontStyle: 'bold', color: INK.text })
      .setOrigin(0.5, 0)
      .setDepth(depth + 2);
    const body = scene.add
      .text(0, 0, [
          t('Safari oyunların tam ekran açılmasına izin vermiyor. Tam ekran oynamak için:'),
          t('1. Safari’nin Paylaş düğmesine dokun.'),
          t('2. “Ana Ekrana Ekle”yi seç.'),
          t('3. Oyunu ana ekrandaki LAST HARBOR simgesinden aç.'),
        ].join('\n'), {
        fontFamily: KIT.font,
        fontSize: '13px',
        color: INK.soft,
        lineSpacing: 3,
        wordWrap: { width: w - 2 * (pad + 12) },
      })
      .setDepth(depth + 2);
    const note = scene.add
      .text(0, 0, t('Not: Ana ekrandan açılan oyun Safari’deki kaydı görmez, yeni bir kayıtla başlar.'), {
        fontFamily: KIT.font,
        fontSize: '12px',
        color: INK.dim,
        wordWrap: { width: w - 2 * (pad + 12) },
      })
      .setDepth(depth + 2);
    const close = scene.add.text(0, 0, t('Kapatmak için dokun'), { fontFamily: KIT.font, fontSize: '12px', fontStyle: 'bold', color: INK.gold }).setOrigin(0.5, 0).setDepth(depth + 2);

    const h = 12 + pad + title.height + 8 + body.height + 8 + note.height + 10 + close.height + pad + 12;
    const x = Math.round((W - w) / 2);
    const y = Math.max(8, Math.round((H - h) / 2));
    const frame = scene.add.graphics().setDepth(depth + 1);
    const inner = drawWoodFrame(frame, { x, y, w, h });
    let cy = inner.y + pad;
    title.setPosition(Math.round(W / 2), cy);
    cy += title.height + 8;
    body.setPosition(inner.x + pad, cy);
    cy += body.height + 8;
    note.setPosition(inner.x + pad, cy);
    cy += note.height + 10;
    close.setPosition(Math.round(W / 2), cy);
    this.tip = [shade, frame, title, body, note, close];
  }

  private closeTip(): void {
    for (const o of this.tip) o.destroy();
    this.tip = [];
  }

  /** Removes the button and its fullscreen listener (call on the scene's shutdown or a rebuild). */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.closeTip();
    this.offChange();
    this.bg.destroy();
    this.icon.destroy();
    this.hit.destroy();
  }
}
