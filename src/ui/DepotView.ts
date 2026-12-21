import Phaser from 'phaser';
import { addPanelFrame, addPlankButton, BACKDROP } from './themeObjects';
import { buttonText, FILL, INK, PARCHMENT, RARITY_ON_PARCHMENT } from './uiTheme';
import { TEXTURE_KEYS } from '../assets/textures';
import { RARITY_LABEL_TR, type Rarity } from '../data/fishing';
import { depotSummary, type FillLevel } from '../systems/depotState';
import type { FishInventory } from '../systems/FishInventory';
import { DEPOT_EVENTS } from '../systems/InteractionSystem';
import { DEPOT_UI, depotLayout, type Rect } from "./depotLayout";
import { pageLabel, pageSlice, stepPage } from "./paging";

const FONT = '"Trebuchet MS", system-ui, sans-serif';
const DEPTH_BASE = 125;
const ICON_SCALE = 2;

/** Rarity colours from GDD 13.1. */
const RARITY_COLOUR: Readonly<Record<Rarity, number>> = RARITY_ON_PARCHMENT;

/** Fill bar colours from GDD 14.3: green, yellow, red. */
const FILL_COLOUR: Readonly<Record<FillLevel, number>> = {
  low: 0x6dbe5a,
  mid: 0xf2c94c,
  high: 0xd9603f,
};

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/**
 * The depot screen. It only draws what depotSummary() reports: one card per species with
 * its icon, name, rarity and amount, plus the capacity bar. Opening and closing come from
 * DEPOT_EVENTS; ✕, a tap outside the panel and Esc ask to close. E closes through the
 * interaction system. Lives in the UI scene, so it is never zoomed.
 */
export class DepotView {
  private shown = false;
  private drawnVersion = -1;
  private drawnW = 0;
  private drawnH = 0;
  private objects: Phaser.GameObjects.GameObject[] = [];
  private readonly escKey: Phaser.Input.Keyboard.Key | null;
  private readonly pageKeys: { left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key } | null;
  /** Page of species cards shown (0-based); kept in range on every draw. */
  private page = 0;
  private perPage = 1;
  private total = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly inventory: FishInventory,
  ) {
    const kb = scene.input.keyboard;
    this.escKey = kb?.addKey(Phaser.Input.Keyboard.KeyCodes.ESC) ?? null;
    this.pageKeys = kb ? { left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT), right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT) } : null;
    scene.game.events.on(DEPOT_EVENTS.open, this.onOpen, this);
    scene.game.events.on(DEPOT_EVENTS.close, this.onClose, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.game.events.off(DEPOT_EVENTS.open, this.onOpen, this);
      scene.game.events.off(DEPOT_EVENTS.close, this.onClose, this);
    });
  }

  get isShown(): boolean {
    return this.shown;
  }

  /** Called every frame. Redraws only when the stock or the screen size changed. */
  update(): void {
    if (!this.shown) {
      return;
    }
    if (this.escKey && Phaser.Input.Keyboard.JustDown(this.escKey)) {
      this.requestClose();
      return;
    }
    if (this.pageKeys && Phaser.Input.Keyboard.JustDown(this.pageKeys.left)) this.turnPage(-1);
    if (this.pageKeys && Phaser.Input.Keyboard.JustDown(this.pageKeys.right)) this.turnPage(1);
    const { width, height } = this.scene.scale;
    if (width !== this.drawnW || height !== this.drawnH || this.inventory.version !== this.drawnVersion) {
      this.draw();
    }
  }

  private onOpen(): void {
    this.shown = true;
    this.page = 0;
    this.draw();
  }

  /** ◀ / ▶ (or ← / →). Stays on the first or last page at the ends. */
  private turnPage(delta: number): void {
    const next = stepPage(this.page, delta, this.total, this.perPage);
    if (next !== this.page) {
      this.page = next;
      this.draw();
    }
  }

  private onClose(): void {
    this.shown = false;
    this.clear();
  }

  private requestClose(): void {
    this.scene.game.events.emit(DEPOT_EVENTS.close);
  }

  private draw(): void {
    this.clear();
    const scene = this.scene;
    const { width, height } = scene.scale;
    const summary = depotSummary(this.inventory);
    const layout = depotLayout(width, height, summary.stacks.length);
    const shownPage = pageSlice(summary.stacks, this.page, layout.perPage);
    this.page = shownPage.info.page;
    this.perPage = layout.perPage;
    this.total = summary.stacks.length;
    this.drawnW = width;
    this.drawnH = height;
    this.drawnVersion = this.inventory.version;

    // Dim the harbor; a tap outside the panel closes the depot.
    const backdrop = this.keep(scene.add.rectangle(0, 0, width, height, BACKDROP.color, BACKDROP.alpha).setOrigin(0, 0));
    backdrop.setDepth(DEPTH_BASE).setInteractive();
    backdrop.on(Phaser.Input.Events.POINTER_DOWN, () => this.requestClose());

    const p = layout.panel;
    // The panel itself takes taps, so they do not reach the backdrop.
    // Wooden frame, parchment inside (P13.9 UI style, GDD 19.3).
    for (const o of addPanelFrame(scene, p, DEPTH_BASE + 1)) this.keep(o);

    this.keep(
      scene.add
        .text(layout.title.x, layout.title.y, 'Liman Deposu', { fontFamily: FONT, fontSize: '18px', color: INK.gold })
        .setDepth(DEPTH_BASE + 2),
    );

    const c = layout.closeButton;
    for (const o of addPlankButton(scene, c, DEPTH_BASE + 2, 'wood', () => this.requestClose())) this.keep(o);
    this.keep(
      scene.add
        .text(c.x + c.w / 2, c.y + c.h / 2 - 1, '✕', { fontFamily: FONT, fontSize: '20px', color: INK.onWood })
        .setOrigin(0.5, 0.5)
        .setDepth(DEPTH_BASE + 3),
    );

    // Capacity bar and text.
    const bar = layout.capacityBar;
    this.keep(scene.add.rectangle(bar.x, bar.y, bar.w, bar.h, FILL.barBack, 1).setOrigin(0, 0).setDepth(DEPTH_BASE + 2));
    const fillW = Math.round(bar.w * summary.ratio);
    if (fillW > 0) {
      this.keep(
        scene.add.rectangle(bar.x, bar.y, fillW, bar.h, FILL_COLOUR[summary.level], 1).setOrigin(0, 0).setDepth(DEPTH_BASE + 3),
      );
    }
    this.keep(
      scene.add
        .text(layout.capacityText.x, layout.capacityText.y, `Kapasite: ${summary.usedUnits} / ${summary.capacity} birim · ${summary.totalFish} balık`, {
          fontFamily: FONT,
          fontSize: '12px',
          color: INK.soft,
        })
        .setDepth(DEPTH_BASE + 2),
    );

    if (layout.pager) {
      const info = shownPage.info;
      this.pagerButton(layout.pager.prev, '◀', info.hasPrev, () => this.turnPage(-1));
      this.pagerButton(layout.pager.next, '▶', info.hasNext, () => this.turnPage(1));
      this.keep(
        scene.add
          .text(layout.pager.label.x, layout.pager.label.y, pageLabel(info), { fontFamily: FONT, fontSize: '13px', color: INK.soft })
          .setOrigin(0.5, 0.5)
          .setDepth(DEPTH_BASE + 2),
      );
    }

    // One card per species, on this page.
    shownPage.items.forEach((stack, i) => {
      const r = layout.cards[i];
      const rarity = RARITY_COLOUR[stack.species.rarity];
      this.keep(scene.add.rectangle(r.x, r.y, r.w, r.h, PARCHMENT.card, 1).setOrigin(0, 0).setStrokeStyle(1, rarity).setDepth(DEPTH_BASE + 2));
      this.keep(
        scene.add
          .image(r.x + 26, r.y + r.h / 2, TEXTURE_KEYS.fish(stack.species.id))
          .setScale(ICON_SCALE)
          .setDepth(DEPTH_BASE + 3),
      );
      const tx = r.x + 52;
      const room = r.x + r.w - 4 - tx;
      const name = this.keep(
        scene.add
          .text(tx, r.y + 6, stack.species.nameTr, { fontFamily: FONT, fontSize: '12px', color: INK.text })
          .setDepth(DEPTH_BASE + 3),
      );
      if (name.width > room) name.setFontSize(10);
      this.keep(
        scene.add
          .text(tx, r.y + 22, `×${stack.count}`, { fontFamily: FONT, fontSize: '14px', color: INK.gold })
          .setDepth(DEPTH_BASE + 3),
      );
      const detail = this.keep(
        scene.add
          .text(tx, r.y + 40, `${RARITY_LABEL_TR[stack.species.rarity]} · ${stack.usedUnits} birim`, {
            fontFamily: FONT,
            fontSize: '10px',
            color: hex(rarity),
          })
          .setDepth(DEPTH_BASE + 3),
      );
      // Narrow cards (4 columns on short screens): the short form still fits.
      if (detail.width > room) detail.setText(`${RARITY_LABEL_TR[stack.species.rarity]} · ${stack.usedUnits} b.`);
      if (detail.width > room) detail.setText(RARITY_LABEL_TR[stack.species.rarity]);
    });

    if (summary.isEmpty) {
      this.keep(
        scene.add
          .text(p.x + p.w / 2, p.y + DEPOT_UI.gridTop + 28, 'Depo boş. İskeleden olta atarak balık tut.', {
            fontFamily: FONT,
            fontSize: '13px',
            color: INK.soft,
          })
          .setOrigin(0.5, 0.5)
          .setDepth(DEPTH_BASE + 2),
      );
    }

    if (summary.isFull) {
      this.keep(
        scene.add
          .text(layout.statusText.x, layout.statusText.y, 'Depo dolu — yeni yakalanan balık geri atılır.', {
            fontFamily: FONT,
            fontSize: '12px',
            color: hex(FILL_COLOUR.high),
          })
          .setDepth(DEPTH_BASE + 2),
      );
    }

    this.keep(
      scene.add
        .text(layout.hintText.x, layout.hintText.y, layout.pager ? 'Sayfa: ◀ ▶ veya ← →. Kapat: E, Esc, ✕.' : 'Kapatmak için E, Esc, ✕ veya panelin dışına dokun.', {
          fontFamily: FONT,
          fontSize: '10px',
          color: INK.dim,
        })
        .setDepth(DEPTH_BASE + 2),
    );
  }

  private pagerButton(r: Rect, label: string, enabled: boolean, onTap: () => void): void {
    // Disabled still takes the tap, so it never reaches the backdrop and closes the screen.
    const kind = enabled ? 'wood' : 'disabled';
    for (const o of addPlankButton(this.scene, r, DEPTH_BASE + 2, kind, onTap)) this.keep(o);
    this.keep(
      this.scene.add
        .text(r.x + r.w / 2, r.y + r.h / 2 - 1, label, { fontFamily: FONT, fontSize: '18px', color: buttonText(kind) })
        .setOrigin(0.5, 0.5)
        .setDepth(DEPTH_BASE + 3),
    );
  }

  private keep<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.objects.push(obj);
    return obj;
  }

  private clear(): void {
    for (const o of this.objects) {
      o.destroy();
    }
    this.objects = [];
  }
}
