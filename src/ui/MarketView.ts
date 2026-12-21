import Phaser from 'phaser';
import { addPanelFrame, addPlankButton, BACKDROP } from './themeObjects';
import { buttonKind, buttonText, FILL, INK, PARCHMENT, RARITY_ON_PARCHMENT } from './uiTheme';
import { TEXTURE_KEYS } from '../assets/textures';
import { CHANNEL_ORDER, CHANNELS, FISH_OF_THE_DAY, ORDER_RULES, type ChannelId } from '../data/economy';
import { RARITY_LABEL_TR, type Rarity } from '../data/fishing';
import type { EconomySystem } from '../systems/EconomySystem';
import type { FishInventory } from '../systems/FishInventory';
import { speciesOf } from '../systems/FishInventory';
import { MARKET_EVENTS } from '../systems/InteractionSystem';
import { SALE_FAILURE_TR, type MarketSystem, type SaleQuote } from '../systems/MarketSystem';
import { formatCoins, formatMultiplier, formatPrice } from './format';
import { marketLayout, type MarketLayout } from './marketLayout';
import type { Rect } from './depotLayout';
import { pageLabel, pageOfIndex, pageSlice, stepPage } from './paging';
import {
  cycleSpecies,
  INITIAL_SALE_FORM,
  keepOnPage,
  reconcile,
  selectChannel,
  selectSpecies,
  setMaxQuantity,
  stepQuantity,
  type SaleForm,
} from './saleForm';

const FONT = '"Trebuchet MS", system-ui, sans-serif';
const DEPTH_BASE = 125;
/** After a sale, the sell button ignores taps this long, so a double tap never sells twice. */
const SALE_COOLDOWN_MS = 400;

const RARITY_COLOUR: Readonly<Record<Rarity, number>> = RARITY_ON_PARCHMENT;

const COLOURS = {
  panel: PARCHMENT.base,
  card: PARCHMENT.card,
  cardSelected: PARCHMENT.selected,
  border: FILL.armed,
  text: INK.text,
  soft: INK.soft,
  dim: INK.dim,
  gold: INK.gold,
  good: INK.good,
  bad: INK.bad,
  confirm: FILL.confirm,
  disabled: FILL.disabled,
} as const;

const TAB_LABEL: Readonly<Record<ChannelId, string>> = {
  stall: 'Tezgâh',
  wholesaler: 'Toptancı',
  orders: 'Sipariş',
};

interface Notice {
  readonly text: string;
  readonly good: boolean;
}

/**
 * The fish market's sale screen. It only shows what MarketSystem reports and sends the
 * player's choices back to it: pick a channel and a species, set the amount, see the price
 * before selling, confirm. The sale itself (checks, stock, coins) lives in MarketSystem.
 *
 * Mouse, touch and keyboard: ←/→ species, ↑/↓ amount, 1/2 channel, Enter sell, Esc or E close.
 */
export class MarketView {
  private shown = false;
  private dirty = true;
  private form: SaleForm = INITIAL_SALE_FORM;
  private quote: SaleQuote | null = null;
  private notice: Notice | null = null;
  private lockedUntil = 0;
  /** Page of species cards shown (0-based) and its size, from the last draw. */
  private page = 0;
  private perPage = 1;
  private objects: Phaser.GameObjects.GameObject[] = [];
  private drawn = { w: 0, h: 0, inventory: -1, market: -1 };
  private readonly keys: Record<'esc' | 'left' | 'right' | 'up' | 'down' | 'enter' | 'one' | 'two', Phaser.Input.Keyboard.Key> | null;
  private readonly offBalance: () => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly inventory: FishInventory,
    private readonly market: MarketSystem,
    private readonly economy: EconomySystem,
  ) {
    const kb = scene.input.keyboard;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb
      ? {
          esc: kb.addKey(K.ESC),
          left: kb.addKey(K.LEFT),
          right: kb.addKey(K.RIGHT),
          up: kb.addKey(K.UP),
          down: kb.addKey(K.DOWN),
          enter: kb.addKey(K.ENTER),
          one: kb.addKey(K.ONE),
          two: kb.addKey(K.TWO),
        }
      : null;
    this.offBalance = economy.onChange(() => {
      this.dirty = true;
    });
    scene.game.events.on(MARKET_EVENTS.open, this.onOpen, this);
    scene.game.events.on(MARKET_EVENTS.close, this.onClose, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.game.events.off(MARKET_EVENTS.open, this.onOpen, this);
      scene.game.events.off(MARKET_EVENTS.close, this.onClose, this);
      this.offBalance();
    });
  }

  get isShown(): boolean {
    return this.shown;
  }

  /** Called every frame. Reads keys, and redraws only when something changed. */
  update(): void {
    if (!this.shown) {
      return;
    }
    this.readKeys();
    if (!this.shown) {
      return;
    }
    const { width, height } = this.scene.scale;
    if (
      this.dirty ||
      width !== this.drawn.w ||
      height !== this.drawn.h ||
      this.inventory.version !== this.drawn.inventory ||
      this.market.version !== this.drawn.market
    ) {
      this.draw();
    }
  }

  private readKeys(): void {
    const k = this.keys;
    if (!k) {
      return;
    }
    const pressed = (key: Phaser.Input.Keyboard.Key): boolean => Phaser.Input.Keyboard.JustDown(key);
    if (pressed(k.esc)) {
      this.requestClose();
      return;
    }
    if (pressed(k.left)) this.cycle(-1);
    if (pressed(k.right)) this.cycle(1);
    if (pressed(k.up)) this.change(stepQuantity(this.form, 1, this.maxNow()));
    if (pressed(k.down)) this.change(stepQuantity(this.form, -1, this.maxNow()));
    if (pressed(k.one)) this.change(selectChannel(this.form, 'stall'));
    if (pressed(k.two)) this.change(selectChannel(this.form, 'wholesaler'));
    if (pressed(k.enter)) this.confirm();
  }

  /** ← / →: the next species in stock; the page follows it. */
  private cycle(step: 1 | -1): void {
    const stock = this.inStock();
    const next = cycleSpecies(this.form, stock, step);
    if (next.speciesId !== null) this.page = pageOfIndex(stock.indexOf(next.speciesId), this.perPage);
    this.change(next);
  }

  /** ◀ / ▶: another page. The choice moves to the first species of that page (keepOnPage). */
  private turnPage(delta: number): void {
    const next = stepPage(this.page, delta, this.inStock().length, this.perPage);
    if (next !== this.page) {
      this.page = next;
      this.notice = null;
      this.dirty = true;
    }
  }

  private onOpen(): void {
    this.shown = true;
    this.page = 0;
    this.notice = null;
    this.form = reconcile(this.form, this.inStock(), (id) => this.market.maxSellable(id, this.form.channel));
    this.draw();
  }

  private onClose(): void {
    this.shown = false;
    this.quote = null;
    this.clear();
  }

  private requestClose(): void {
    this.scene.game.events.emit(MARKET_EVENTS.close);
  }

  private inStock(): string[] {
    return this.inventory.stacks().map((s) => s.species.id);
  }

  private maxNow(): number {
    return this.form.speciesId === null ? 0 : this.market.maxSellable(this.form.speciesId, this.form.channel);
  }

  private change(next: SaleForm): void {
    if (next !== this.form) {
      this.form = next;
      this.notice = null;
      this.dirty = true;
    }
  }

  /**
   * Sells exactly the quote on screen. A second tap before the redraw finds no quote, and
   * taps during the short cooldown are ignored; MarketSystem also refuses a reused quote.
   */
  private confirm(): void {
    const quote = this.quote;
    const now = this.scene.time.now;
    if (!quote || !quote.ok || now < this.lockedUntil) {
      return;
    }
    this.quote = null;
    this.lockedUntil = now + SALE_COOLDOWN_MS;
    const result = this.market.sell(quote);
    if (result.ok) {
      const name = speciesOf(result.speciesId).nameTr;
      this.notice = {
        text: `Satıldı: ${result.sold} × ${name} (${CHANNELS[result.channel].nameTr}) · +${formatCoins(result.earned)} ₵`,
        good: true,
      };
      this.floatGain(result.earned);
    } else {
      this.notice = { text: SALE_FAILURE_TR[result.reason], good: false };
    }
    this.dirty = true;
  }

  private draw(): void {
    this.clear();
    this.dirty = false;
    const scene = this.scene;
    const { width, height } = scene.scale;
    const stacks = this.inventory.stacks();
    const L = marketLayout(width, height, stacks.length);
    const ids = stacks.map((s) => s.species.id);
    const reconciled = reconcile(this.form, ids, (id) => this.market.maxSellable(id, this.form.channel));
    // Keep the page on the chosen species when the list changes, then the choice on the page.
    if (reconciled.speciesId !== null && reconciled.speciesId !== this.form.speciesId) {
      this.page = pageOfIndex(ids.indexOf(reconciled.speciesId), L.perPage);
    }
    const shownPage = pageSlice(stacks, this.page, L.perPage);
    this.page = shownPage.info.page;
    this.perPage = L.perPage;
    const onPage = keepOnPage(reconciled, shownPage.items.map((s) => s.species.id));
    this.form = onPage.speciesId === null ? onPage : { ...onPage, quantity: Math.min(onPage.quantity, Math.max(1, this.market.maxSellable(onPage.speciesId, onPage.channel))) };
    this.drawn = { w: width, h: height, inventory: this.inventory.version, market: this.market.version };

    // Backdrop: a tap outside the panel closes the screen.
    const backdrop = this.keep(scene.add.rectangle(0, 0, width, height, BACKDROP.color, BACKDROP.alpha).setOrigin(0, 0));
    backdrop.setDepth(DEPTH_BASE).setInteractive();
    backdrop.on(Phaser.Input.Events.POINTER_DOWN, () => this.requestClose());

    const p = L.panel;
    // Wooden frame, parchment inside (P13.9 UI style, GDD 19.3).
    for (const o of addPanelFrame(scene, p, DEPTH_BASE + 1)) this.keep(o);

    this.text(L.title.x, L.title.y, 'Balıkçı Pazarı', 18, COLOURS.gold);
    this.drawBalance(L);
    this.button(L.closeButton, '✕', () => this.requestClose(), { size: 20 });
    this.drawTabs(L);

    const fish = this.market.fishOfTheDay;
    if (L.info) {
      const text = fish
        ? `Günün Balığı: ${speciesOf(fish).nameTr} — tezgâhta ${formatMultiplier(FISH_OF_THE_DAY.priceMultiplier)}, talep ×${FISH_OF_THE_DAY.demandMultiplier}`
        : 'Bugün Günün Balığı yok.';
      this.text(L.info.x, L.info.y, text, 12, COLOURS.dim);
    }

    if (stacks.length === 0) {
      const a = L.gridArea;
      this.text(a.x + a.w / 2, a.y + a.h / 2, 'Depoda satılacak balık yok. Önce olta at.', 13, COLOURS.soft).setOrigin(0.5, 0.5);
    }
    shownPage.items.forEach((stack, i) => this.drawCard(L.cards[i], stack.species.id, stack.count, fish));
    if (L.pager) {
      const info = shownPage.info;
      this.button(L.pager.prev, '◀', () => this.turnPage(-1), { enabled: info.hasPrev, size: 18 });
      this.button(L.pager.next, '▶', () => this.turnPage(1), { enabled: info.hasNext, size: 18 });
      this.text(L.pager.label.x, L.pager.label.y, pageLabel(info), 13, COLOURS.soft).setOrigin(0.5, 0.5);
    }

    this.quote =
      this.form.speciesId === null ? null : this.market.quote(this.form.speciesId, this.form.quantity, this.form.channel);
    this.drawPriceLine(L);
    this.drawControls(L);
    this.drawStatus(L);
  }

  private drawBalance(L: MarketLayout): void {
    const { x, y } = L.balance;
    const label = this.text(x, y, formatCoins(this.economy.balance), 16, COLOURS.gold).setOrigin(1, 0.5);
    this.keep(this.scene.add.image(x - label.width - 10, y, TEXTURE_KEYS.coin).setScale(2).setDepth(DEPTH_BASE + 3));
  }

  private drawTabs(L: MarketLayout): void {
    CHANNEL_ORDER.forEach((channel, i) => {
      const r = L.tabs[i];
      const status = this.market.channelStatus(channel);
      const selected = this.form.channel === channel;
      const locked = status.reason === 'channel-locked';
      const bg = this.keep(
        this.scene.add
          .rectangle(r.x, r.y, r.w, r.h, selected ? COLOURS.cardSelected : COLOURS.card, 1)
          .setOrigin(0, 0)
          .setStrokeStyle(selected ? 2 : 1, selected ? COLOURS.border : PARCHMENT.edge)
          .setDepth(DEPTH_BASE + 2),
      );
      bg.setInteractive({ useHandCursor: true });
      bg.on(Phaser.Input.Events.POINTER_DOWN, () => this.change(selectChannel(this.form, channel)));
      const title = locked ? `${TAB_LABEL[channel]} 🔒` : TAB_LABEL[channel];
      const sub = locked
        ? `Liman Sv. ${CHANNELS[channel].unlockHarborLevel}'te`
        : `${formatMultiplier(CHANNELS[channel].multiplier)}${channel === 'stall' ? ' · talep' : ' · sınırsız'}`;
      this.text(r.x + r.w / 2, r.y + 13, title, 13, locked ? COLOURS.dim : COLOURS.text).setOrigin(0.5, 0.5);
      this.text(r.x + r.w / 2, r.y + 31, sub, 10, locked ? COLOURS.dim : COLOURS.soft).setOrigin(0.5, 0.5);
    });
  }

  private drawCard(r: Rect, speciesId: string, count: number, fishOfTheDay: string | null): void {
    const species = speciesOf(speciesId);
    const selected = this.form.speciesId === speciesId;
    const bg = this.keep(
      this.scene.add
        .rectangle(r.x, r.y, r.w, r.h, selected ? COLOURS.cardSelected : COLOURS.card, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(selected ? 2 : 1, selected ? COLOURS.border : RARITY_COLOUR[species.rarity])
        .setDepth(DEPTH_BASE + 2),
    );
    bg.setInteractive({ useHandCursor: true });
    bg.on(Phaser.Input.Events.POINTER_DOWN, () => this.change(selectSpecies(this.form, speciesId)));
    this.keep(this.scene.add.image(r.x + 20, r.y + r.h / 2, TEXTURE_KEYS.fish(speciesId)).setScale(2).setDepth(DEPTH_BASE + 3));
    const tx = r.x + 40;
    const name = species.id === fishOfTheDay ? `★ ${species.nameTr}` : species.nameTr;
    this.text(tx, r.y + 5, name, 11, COLOURS.text).setWordWrapWidth(r.w - 44);
    // Unit price on the chosen channel for the next unit sold, so the cards compare channels.
    // A locked channel has no price to show.
    const locked = this.market.channelStatus(this.form.channel).reason === 'channel-locked';
    const unit = this.market.quote(speciesId, 1, this.form.channel).averageUnitPrice;
    this.text(tx, r.y + r.h - 18, locked ? `×${count} · —` : `×${count} · ${formatPrice(unit)} ₵`, 12, COLOURS.gold);
  }

  private drawPriceLine(L: MarketLayout): void {
    const q = this.quote;
    const { x, y } = L.priceLine;
    if (this.form.channel === 'orders') {
      const text = `Siparişler meydandaki İlan Panosundan teslim edilir: Σ(taban × miktar) × prim (${formatMultiplier(ORDER_RULES.premiumMin)}–${formatMultiplier(ORDER_RULES.premiumMax)}), tam teslim.`;
      this.text(x, y, text, 11, COLOURS.dim).setWordWrapWidth(L.panel.w - 28);
      return;
    }
    if (!q || !q.breakdown) {
      this.text(x, y, 'Satmak için bir balık seç.', 12, COLOURS.dim);
      return;
    }
    const b = q.breakdown;
    const demandNow = b.demand[0] ?? 1;
    const parts = [
      `Birim: ${formatPrice(q.averageUnitPrice)} ₵`,
      `Taban ${b.base} ₵`,
      `Kanal ${formatMultiplier(b.channel)}`,
    ];
    if (CHANNELS[q.channel].usesDemand) {
      parts.push(`Talep ${formatMultiplier(demandNow)}${demandNow < 1 ? ' ↓' : ''}`);
    }
    if (b.event !== 1) {
      parts.push(`Günün Balığı ${formatMultiplier(b.event)}`);
    }
    const left = this.market.capacityLeft(q.channel);
    if (left !== null) {
      parts.push(`Tezgâh kalan: ${left} birim`);
    }
    const species = speciesOf(q.speciesId);
    const line = this.text(x, y, `${species.nameTr} (${RARITY_LABEL_TR[species.rarity]}) · ${parts.join(' · ')}`, 11, COLOURS.soft).setWordWrapWidth(
      L.panel.w - 28,
    );
    // Play test (512 px wide): the wrapped second line ran into the − / + buttons. Shrink, then
    // keep only the price, the event and the stall room when it still does not fit.
    const room = L.minus.y - y - 2;
    if (line.height > room) line.setFontSize(10);
    if (line.height > room) {
      const short = [parts[0], ...parts.filter((p) => p.startsWith('Günün') || p.startsWith('Tezgâh'))];
      line.setText(`${species.nameTr} · ${short.join(' · ')}`);
    }
  }

  private drawControls(L: MarketLayout): void {
    const max = this.maxNow();
    const q = this.quote;
    const has = this.form.speciesId !== null && max > 0;
    this.button(L.minus, '−', () => this.change(stepQuantity(this.form, -1, max)), { enabled: has && this.form.quantity > 1, size: 22 });
    const qr = L.quantity;
    this.keep(this.scene.add.rectangle(qr.x, qr.y, qr.w, qr.h, PARCHMENT.shade, 1).setOrigin(0, 0).setDepth(DEPTH_BASE + 2));
    this.text(qr.x + qr.w / 2, qr.y + qr.h / 2, String(this.form.quantity), 18, COLOURS.text).setOrigin(0.5, 0.5);
    this.button(L.plus, '+', () => this.change(stepQuantity(this.form, 1, max)), { enabled: has && this.form.quantity < max, size: 22 });
    this.button(L.max, 'Maks', () => this.change(setMaxQuantity(this.form, max)), { enabled: has && this.form.quantity < max, size: 13 });

    const ok = q?.ok === true;
    const label = ok ? `Sat · ${formatCoins(q.total)} ₵` : 'Sat';
    this.button(L.confirm, label, () => this.confirm(), { enabled: ok, size: 16, fill: COLOURS.confirm });
  }

  private drawStatus(L: MarketLayout): void {
    const { x, y } = L.status;
    const q = this.quote;
    if (this.notice) {
      this.text(x, y, this.notice.text, 12, this.notice.good ? COLOURS.good : COLOURS.bad).setOrigin(0, 1);
    } else if (q && !q.ok && q.reason) {
      const reason = q.channel === 'orders' ? 'Siparişler İlan Panosunda (meydan) teslim edilir.' : SALE_FAILURE_TR[q.reason];
      this.text(x, y, reason, 12, COLOURS.bad).setOrigin(0, 1);
    } else if (q?.ok) {
      this.text(x, y, `Onaylarsan depodan ${q.quantity} balık çıkar, ${formatCoins(q.total)} ₵ kazanırsın.`, 11, COLOURS.dim).setOrigin(0, 1);
    }
  }

  /** "+36 ₵" floating up from the balance after a sale. */
  private floatGain(amount: number): void {
    const { width, height } = this.scene.scale;
    const L = marketLayout(width, height, this.inventory.stacks().length);
    const t = this.scene.add
      .text(L.balance.x, L.balance.y + 14, `+${formatCoins(amount)} ₵`, { fontFamily: FONT, fontSize: '15px', color: COLOURS.good })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH_BASE + 6);
    this.scene.tweens.add({ targets: t, y: t.y - 22, alpha: 0, duration: 900, ease: 'Sine.easeOut', onComplete: () => t.destroy() });
  }

  private button(r: Rect, label: string, onTap: () => void, opts: { enabled?: boolean; size?: number; fill?: number } = {}): void {
    const enabled = opts.enabled ?? true;
    const kind = buttonKind(enabled, opts.fill);
    for (const o of addPlankButton(this.scene, r, DEPTH_BASE + 2, kind, onTap)) this.keep(o);
    this.text(r.x + r.w / 2, r.y + r.h / 2 - 1, label, opts.size ?? 14, buttonText(kind)).setOrigin(0.5, 0.5);
  }

  private text(x: number, y: number, value: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.keep(
      this.scene.add.text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, color }).setDepth(DEPTH_BASE + 3),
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
