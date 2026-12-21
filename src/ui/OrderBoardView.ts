import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../assets/textures';
import { ORDER_BOARD } from '../data/orderBoard';
import type { FishInventory } from '../systems/FishInventory';
import { ORDER_BOARD_EVENTS } from '../systems/InteractionSystem';
import { ORDER_FAILURE_TR } from '../systems/OrderBoardSystem';
import type { QuestHub } from '../systems/QuestHub';
import { formatCoins } from './format';
import { orderBoardLayout } from './questLayout';
import { historyLine, orderCard } from './questText';
import { KIT, ScreenKit } from './screenKit';

const DEPTH_BASE = 125;
const TAP_COOLDOWN_MS = 400;
/** The armed "Onayla" button goes back to "Teslim et" after this long. */
const ARM_MS = 4000;

/**
 * The order board at the notice board (GDD 8.1, 12): up to three orders, each with the fish it
 * asks for against the depot, the reward in coins and reputation, the time left, and a deliver
 * button; delivered orders below. Delivery takes two taps (Teslim et → Onayla), the rules and the
 * payment are in OrderBoardSystem. Esc or E closes.
 */
export class OrderBoardView {
  private shown = false;
  private dirty = true;
  private drawn = { w: 0, h: 0, version: -1, stock: -1 };
  private armed: { id: string; at: number } | null = null;
  private notice: { text: string; good: boolean } | null = null;
  private lastTap = -Infinity;
  private readonly kit: ScreenKit;
  private readonly esc: Phaser.Input.Keyboard.Key | null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly hub: QuestHub,
    private readonly inventory: FishInventory,
    private readonly notify: (text: string) => void,
  ) {
    this.kit = new ScreenKit(scene, DEPTH_BASE);
    this.esc = scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.ESC) ?? null;
    const events = scene.game.events;
    events.on(ORDER_BOARD_EVENTS.open, this.onOpen, this);
    events.on(ORDER_BOARD_EVENTS.close, this.onClose, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(ORDER_BOARD_EVENTS.open, this.onOpen, this);
      events.off(ORDER_BOARD_EVENTS.close, this.onClose, this);
    });
  }

  get isShown(): boolean {
    return this.shown;
  }

  update(): void {
    if (!this.shown) return;
    if (this.esc && Phaser.Input.Keyboard.JustDown(this.esc)) {
      this.requestClose();
      return;
    }
    const now = this.scene.time.now;
    if (this.armed && now - this.armed.at > ARM_MS) {
      this.armed = null;
      this.dirty = true;
    }
    const { width, height } = this.scene.scale;
    if (
      this.dirty ||
      width !== this.drawn.w ||
      height !== this.drawn.h ||
      this.hub.version !== this.drawn.version ||
      this.inventory.version !== this.drawn.stock
    ) {
      this.draw();
    }
  }

  private onOpen(): void {
    this.shown = true;
    this.armed = null;
    this.notice = null;
    this.draw();
  }

  private onClose(): void {
    this.shown = false;
    this.armed = null;
    this.kit.clear();
  }

  private requestClose(): void {
    this.scene.game.events.emit(ORDER_BOARD_EVENTS.close);
  }

  /** First tap arms, second tap within a few seconds delivers. */
  private deliverTap(orderId: string): void {
    const now = this.scene.time.now;
    if (now - this.lastTap < TAP_COOLDOWN_MS) return;
    this.lastTap = now;
    if (!this.armed || this.armed.id !== orderId) {
      this.armed = { id: orderId, at: now };
      this.notice = null;
      this.dirty = true;
      return;
    }
    this.armed = null;
    const r = this.hub.orders.deliver(orderId);
    if (r.ok) {
      const text = `Teslim edildi · +${formatCoins(r.coins)} ₵${r.stars > 0 ? ` +${formatCoins(r.stars)} ★` : ''}`;
      this.notice = { text, good: true };
      this.notify(`📦 ${text}`);
    } else {
      this.notice = { text: ORDER_FAILURE_TR[r.reason], good: false };
    }
    this.dirty = true;
  }

  private draw(): void {
    const kit = this.kit;
    kit.clear();
    this.dirty = false;
    const { width, height } = this.scene.scale;
    this.drawn = { w: width, h: height, version: this.hub.version, stock: this.inventory.version };
    const L = orderBoardLayout(width, height);

    kit.backdrop(() => this.requestClose());
    kit.panel(L.panel);
    kit.text(L.title.x, L.title.y, 'İlan Panosu', 18, KIT.gold);
    kit.text(L.day.x, L.day.y, `Gün ${this.hub.day.day} · Siparişler`, 12, KIT.dim);
    kit.button(L.close, '✕', () => this.requestClose(), { size: 20 });

    const cardArea = { x: L.cards[0].x, y: L.cards[0].y, w: L.cards[L.cards.length - 1].x + L.cards[0].w - L.cards[0].x, h: L.cards[0].h };
    if (!this.hub.boardAvailable) {
      const why =
        this.hub.boardLevel < 1
          ? "Pano harap. Tobias'ın “Panodaki İlan” göreviyle ücretsiz onarılır."
          : `Siparişler Liman Sv.${ORDER_BOARD.minHarborLevel}'te gelir.`;
      kit.text(cardArea.x + cardArea.w / 2, cardArea.y + cardArea.h / 2, why, 13, KIT.soft).setOrigin(0.5, 0.5).setAlign('center').setWordWrapWidth(cardArea.w - 20);
    } else {
      const orders = this.hub.orders.orders;
      L.cards.forEach((r, i) => {
        const order = orders[i];
        if (!order) {
          kit.box(r, KIT.panel, KIT.edge);
          kit.text(r.x + r.w / 2, r.y + r.h / 2, 'Boş · yeni sipariş\nsabah gelir', 12, KIT.dim).setOrigin(0.5, 0.5).setAlign('center');
          return;
        }
        const armed = this.armed?.id === order.id;
        const card = orderCard(order, this.hub.orders.quote(order.id), (id) => this.inventory.count(id), armed);
        kit.box(r, KIT.card, armed ? KIT.border : KIT.edge, armed ? 2 : 1);
        kit.text(r.x + 8, r.y + 6, card.merchant, 13, KIT.gold);
        kit.text(r.x + r.w - 6, r.y + 8, card.days, 10, order.daysLeft <= 1 ? KIT.bad : KIT.dim).setOrigin(1, 0);
        card.lines.forEach((line, j) => {
          const y = r.y + 34 + j * 22;
          kit.image(r.x + 16, y, TEXTURE_KEYS.fish(line.speciesId), 1.5);
          kit.text(r.x + 30, y, line.text, 11, line.enough ? KIT.good : KIT.bad).setOrigin(0, 0.5).setWordWrapWidth(r.w - 36);
        });
        kit.text(r.x + 8, r.y + 80, card.reward, 11, KIT.text).setWordWrapWidth(r.w - 12);
        const b = L.buttons[i];
        kit.button(b, card.button, () => this.deliverTap(order.id), {
          enabled: card.canDeliver,
          fill: armed ? KIT.armed : KIT.confirm,
          size: card.button.length > 14 ? 12 : 14,
        });
      });
    }

    const history = this.hub.orders.history.slice(0, 2);
    const lines = history.length > 0 ? history.map(historyLine) : ['Tamamlanan sipariş yok. Teslim: depodaki balıkla, eksiksiz.'];
    lines.forEach((t, i) => kit.text(L.history.x, L.history.y + i * 15, t, 11, history.length > 0 ? KIT.soft : KIT.dim));
    if (this.notice) {
      kit.text(L.status.x, L.status.y, this.notice.text, 12, this.notice.good ? KIT.good : KIT.bad).setOrigin(0, 1);
    } else {
      kit.text(L.status.x, L.status.y, 'Kısmi teslim yok · Ödül: Σ(taban × miktar) × prim + 1 ★ / 5 ₵', 10, KIT.dim).setOrigin(0, 1);
    }
  }
}
