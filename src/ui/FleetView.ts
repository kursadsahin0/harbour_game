import Phaser from 'phaser';
import { addPanelFrame, addPlankButton, BACKDROP } from './themeObjects';
import { buttonKind, buttonText, FILL, INK, PARCHMENT } from './uiTheme';
import { TEXTURE_KEYS } from '../assets/textures';
import { BOAT_ORDER, BOAT_TYPES, type BoatTypeId } from '../data/boats';
import { REGION_ORDER, SEA_REGIONS, type RegionId } from '../data/seaRegions';
import { fishTotal, unitsOf } from '../systems/boatCatch';
import { BOAT_STATUS_TR, isAvailable, PURCHASE_FAILURE_TR, type Boat, type BoatStatus, type BoatSystem, type PurchaseQuote } from '../systems/BoatSystem';
import type { EconomySystem } from '../systems/EconomySystem';
import { DISPATCH_FAILURE_TR, LICENSE_FAILURE_TR, type ExpeditionSystem, type LicenseQuote } from '../systems/ExpeditionSystem';
import { speciesOf } from '../systems/FishInventory';
import { FLEET_EVENTS } from '../systems/InteractionSystem';
import type { Rect } from './depotLayout';
import { fleetLayout, type FleetLayout } from './fleetLayout';
import { boatTripTimes, catchBaseValue, catchSummary, coins, formatDuration } from './fleetText';
import { formatCoins } from './format';
import { pageLabel, pageOfIndex, pageSlice, stepPage } from './paging';

const FONT = '"Trebuchet MS", system-ui, sans-serif';
const DEPTH_BASE = 125;
/** Taps on a button this soon after the one before are ignored, so a double tap acts once. */
const TAP_COOLDOWN_MS = 400;
/** The armed "Onayla" purchase button falls back to "Satın Al" after this long. */
const ARM_MS = 4000;
/** Redraw rate while a boat is moving, for the progress bars and timers. */
const LIVE_REDRAW_MS = 250;

const COLOURS = {
  panel: PARCHMENT.base,
  card: PARCHMENT.card,
  cardSelected: PARCHMENT.selected,
  cardLocked: PARCHMENT.cardLocked,
  border: FILL.armed,
  edge: PARCHMENT.edge,
  text: INK.text,
  soft: INK.soft,
  dim: INK.dim,
  gold: INK.gold,
  good: INK.good,
  bad: INK.bad,
  confirm: FILL.confirm,
  disabled: FILL.disabled,
  bar: FILL.bar,
  barBack: FILL.barBack,
} as const;

const STATUS_COLOUR: Readonly<Record<BoatStatus, string>> = {
  docked: COLOURS.soft,
  'at-sea': '#1f6a78',
  unloading: COLOURS.gold,
  'waiting-storage': COLOURS.bad,
  returned: COLOURS.good,
};

type Tab = 'fleet' | 'shop';

interface Notice {
  readonly text: string;
  readonly good: boolean;
}

/**
 * The fleet screen, opened at the dock board: buy boats, see each boat's state, pick a zone and
 * send a boat out, and read what it brought back. It only shows what BoatSystem and
 * ExpeditionSystem report and passes the player's choices to them; every rule lives there.
 *
 * Mouse, touch and keyboard: 1/2 tabs, ←/→ boat, ↑/↓ zone, Enter send, Esc or E close.
 */
export class FleetView {
  private shown = false;
  private dirty = true;
  private tab: Tab = 'fleet';
  private boatId: string | null = null;
  private regionId: RegionId = 'z1';
  /** Berth page on short screens (P13.8); it follows the selected boat unless the player turns it. */
  private rowPage = 0;
  private pageFollowsBoat = true;
  private notice: Notice | null = null;
  private armed: { quote: PurchaseQuote; at: number } | null = null;
  private licenseArmed: { quote: LicenseQuote; at: number } | null = null;
  private lastTap = -Infinity;
  private lastDraw = 0;
  private objects: Phaser.GameObjects.GameObject[] = [];
  private drawn = { w: 0, h: 0, fleet: -1, trips: -1 };
  private readonly keys: Record<'esc' | 'left' | 'right' | 'up' | 'down' | 'enter' | 'one' | 'two', Phaser.Input.Keyboard.Key> | null;
  private readonly offBalance: () => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly boats: BoatSystem,
    private readonly trips: ExpeditionSystem,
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
    scene.game.events.on(FLEET_EVENTS.open, this.onOpen, this);
    scene.game.events.on(FLEET_EVENTS.close, this.onClose, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.game.events.off(FLEET_EVENTS.open, this.onOpen, this);
      scene.game.events.off(FLEET_EVENTS.close, this.onClose, this);
      this.offBalance();
    });
  }

  get isShown(): boolean {
    return this.shown;
  }

  /** Called every frame. Reads keys; redraws on a change, and a few times a second while boats move. */
  update(): void {
    if (!this.shown) {
      return;
    }
    this.readKeys();
    if (!this.shown) {
      return;
    }
    const now = this.scene.time.now;
    if (this.armed && now - this.armed.at > ARM_MS) {
      this.armed = null;
      this.dirty = true;
    }
    if (this.licenseArmed && now - this.licenseArmed.at > ARM_MS) {
      this.licenseArmed = null;
      this.dirty = true;
    }
    const { width, height } = this.scene.scale;
    const live = this.tab === 'fleet' && this.boats.boats.some((b) => b.status === 'at-sea' || b.status === 'unloading');
    if (
      this.dirty ||
      width !== this.drawn.w ||
      height !== this.drawn.h ||
      this.boats.version !== this.drawn.fleet ||
      this.trips.version !== this.drawn.trips ||
      (live && now - this.lastDraw >= LIVE_REDRAW_MS)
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
    if (pressed(k.one)) this.setTab('fleet');
    if (pressed(k.two)) this.setTab('shop');
    if (this.tab === 'fleet') {
      if (pressed(k.left)) this.cycleBoat(-1);
      if (pressed(k.right)) this.cycleBoat(1);
      if (pressed(k.up)) this.cycleRegion(-1);
      if (pressed(k.down)) this.cycleRegion(1);
      if (pressed(k.enter)) this.send();
    }
  }

  private onOpen(): void {
    this.shown = true;
    this.notice = null;
    this.armed = null;
    this.tab = this.boats.boats.length === 0 ? 'shop' : 'fleet';
    this.pageFollowsBoat = true;
    this.pickDefaults();
    this.pickRegionFor(this.boatId);
    this.draw();
  }

  /** Closing marks finished trips as seen: those boats go back to "Limanda". */
  private onClose(): void {
    this.shown = false;
    this.armed = null;
    this.licenseArmed = null;
    for (const b of this.boats.boats) {
      if (b.status === 'returned') {
        this.boats.acknowledge(b.id);
      }
    }
    this.clear();
  }

  private requestClose(): void {
    this.scene.game.events.emit(FLEET_EVENTS.close);
  }

  private setTab(tab: Tab): void {
    if (tab !== this.tab) {
      this.tab = tab;
      this.armed = null;
      this.notice = null;
      this.dirty = true;
    }
  }

  /**
   * Makes sure a boat is selected: the first free one. Its zone is re-picked only when the boat
   * changes, so a locked zone the player tapped stays selected and shows why it is locked.
   */
  private pickDefaults(): void {
    const list = this.boats.boats;
    if (!this.boatId || !this.boats.owns(this.boatId)) {
      this.boatId = (list.find((b) => isAvailable(b)) ?? list[0])?.id ?? null;
      this.pickRegionFor(this.boatId);
    }
  }

  private pickRegionFor(boatId: string | null): void {
    const boat = boatId ? this.boats.get(boatId) : undefined;
    if (!boat) {
      return;
    }
    const trips = BOAT_TYPES[boat.typeId].trips;
    if (trips[this.regionId] && this.trips.regionStatus(this.regionId).open) {
      return;
    }
    this.regionId = REGION_ORDER.find((r) => trips[r] && this.trips.regionStatus(r).open) ?? REGION_ORDER.find((r) => trips[r]) ?? 'z1';
  }

  private selectBoat(id: string): void {
    if (id !== this.boatId) {
      this.boatId = id;
      this.notice = null;
      this.pickRegionFor(id);
      this.pageFollowsBoat = true;
      this.dirty = true;
    }
  }

  /** ◀ / ▶ on the berth pages. The choice moves to the first boat of the new page, if any. */
  private turnPage(delta: number, perPage: number): void {
    const next = stepPage(this.rowPage, delta, this.boats.berths, perPage);
    if (next === this.rowPage) return;
    this.rowPage = next;
    const first = this.boats.boats
      .filter((b) => b.berth >= next * perPage && b.berth < (next + 1) * perPage)
      .sort((a, b) => a.berth - b.berth)[0];
    if (first) this.selectBoat(first.id);
    this.pageFollowsBoat = false;
    this.dirty = true;
  }

  private selectRegion(id: RegionId): void {
    if (id !== this.regionId) {
      this.regionId = id;
      this.notice = null;
      this.licenseArmed = null;
      this.dirty = true;
    }
  }

  private cycleBoat(step: number): void {
    const list = this.boats.boats;
    if (list.length === 0) return;
    const i = Math.max(0, list.findIndex((b) => b.id === this.boatId));
    this.selectBoat(list[(i + step + list.length) % list.length].id);
  }

  private cycleRegion(step: number): void {
    const i = REGION_ORDER.indexOf(this.regionId);
    this.selectRegion(REGION_ORDER[(i + step + REGION_ORDER.length) % REGION_ORDER.length]);
  }

  /** True once per tap: a second tap inside the cooldown is ignored. */
  private takeTap(): boolean {
    const now = this.scene.time.now;
    if (now - this.lastTap < TAP_COOLDOWN_MS) {
      return false;
    }
    this.lastTap = now;
    return true;
  }

  private send(): void {
    if (!this.boatId || !this.takeTap()) {
      return;
    }
    const boat = this.boats.get(this.boatId);
    const result = this.trips.dispatch(this.boatId, this.regionId);
    if (result.ok && boat) {
      const region = SEA_REGIONS[result.regionId];
      const fuel = BOAT_TYPES[boat.typeId].fuelPerTrip;
      this.notice = {
        text: `${boat.name} ${region.short} ${region.nameTr} için yola çıktı.${fuel > 0 ? ` Yakıt −${coins(fuel)}.` : ''}`,
        good: true,
      };
      // Move the selection to the next free boat, so a second send uses the other boat.
      const next = this.boats.boats.find((b) => isAvailable(b));
      if (next) this.selectBoat(next.id);
    } else if (!result.ok) {
      this.notice = { text: DISPATCH_FAILURE_TR[result.reason], good: false };
    }
    this.dirty = true;
  }

  /** Zone license (GDD 7.5): first tap arms, a second deliberate tap pays. */
  private licenseTap(regionId: RegionId): void {
    if (!this.takeTap()) {
      return;
    }
    const region = SEA_REGIONS[regionId];
    if (!this.licenseArmed || this.licenseArmed.quote.regionId !== regionId) {
      const quote = this.trips.quoteLicense(regionId, this.economy.balance);
      this.licenseArmed = quote.ok ? { quote, at: this.scene.time.now } : null;
      this.notice = quote.ok
        ? { text: `${region.short} ${region.nameTr} lisansı: ${coins(quote.price)}, bir kez ödenir. Onaylamak için yeniden dokun.`, good: true }
        : { text: LICENSE_FAILURE_TR[quote.reason ?? 'unknown-region'], good: false };
      this.dirty = true;
      return;
    }
    const quote = this.licenseArmed.quote;
    this.licenseArmed = null;
    const result = this.trips.buyLicense(quote);
    this.notice = result.ok
      ? { text: `${region.short} ${region.nameTr} lisansı alındı · −${coins(quote.price)}. Motorbot ile sefere gönderebilirsin.`, good: true }
      : { text: LICENSE_FAILURE_TR[result.reason], good: false };
    this.dirty = true;
  }

  /** First tap arms the button ("Onayla"); a second, deliberate tap buys. */
  private buyTap(typeId: BoatTypeId): void {
    if (!this.takeTap()) {
      return;
    }
    const now = this.scene.time.now;
    if (!this.armed || this.armed.quote.typeId !== typeId) {
      const quote = this.boats.quotePurchase(typeId, this.economy.balance);
      this.armed = quote.ok ? { quote, at: now } : null;
      this.notice = quote.ok
        ? { text: `${BOAT_TYPES[typeId].nameTr} için ${coins(quote.price)} ödenecek. Onaylamak için yeniden dokun.`, good: true }
        : { text: PURCHASE_FAILURE_TR[quote.reason ?? 'unknown-boat'], good: false };
      this.dirty = true;
      return;
    }
    const quote = this.armed.quote;
    this.armed = null;
    const result = this.boats.buy(quote, this.economy);
    if (result.ok) {
      this.notice = { text: `${result.boat.name} alındı · −${coins(result.price)}. Bölge seçip sefere gönder.`, good: true };
      this.boatId = result.boat.id;
      this.pickRegionFor(result.boat.id);
      this.tab = 'fleet';
    } else {
      this.notice = { text: PURCHASE_FAILURE_TR[result.reason], good: false };
    }
    this.dirty = true;
  }

  private draw(): void {
    this.clear();
    this.dirty = false;
    const scene = this.scene;
    const { width, height } = scene.scale;
    this.pickDefaults();
    const L = fleetLayout(width, height, this.boats.berths, BOAT_ORDER.length);
    this.drawn = { w: width, h: height, fleet: this.boats.version, trips: this.trips.version };
    this.lastDraw = scene.time.now;

    const backdrop = this.keep(scene.add.rectangle(0, 0, width, height, BACKDROP.color, BACKDROP.alpha).setOrigin(0, 0));
    backdrop.setDepth(DEPTH_BASE).setInteractive();
    backdrop.on(Phaser.Input.Events.POINTER_DOWN, () => this.requestClose());

    const p = L.panel;
    // Wooden frame, parchment inside (P13.9 UI style, GDD 19.3).
    for (const o of addPanelFrame(scene, p, DEPTH_BASE + 1)) this.keep(o);
    this.text(L.title.x, L.title.y, 'Rıhtım · Filo', 18, COLOURS.gold);
    this.drawBalance(L);
    this.button(L.closeButton, '✕', () => this.requestClose(), { size: 20 });

    const owned = this.boats.boats.length;
    this.tabButton(L.tabs[0], `Filom ${owned}/${this.boats.berths}`, 'fleet');
    this.tabButton(L.tabs[1], 'Tekne Al', 'shop');

    if (this.tab === 'fleet') {
      this.drawFleet(L);
    } else {
      this.drawShop(L);
    }
    this.drawStatus(L);
  }

  private drawBalance(L: FleetLayout): void {
    const { x, y } = L.balance;
    const label = this.text(x, y, formatCoins(this.economy.balance), 16, COLOURS.gold).setOrigin(1, 0.5);
    this.keep(this.scene.add.image(x - label.width - 10, y, TEXTURE_KEYS.coin).setScale(2).setDepth(DEPTH_BASE + 3));
  }

  private tabButton(r: Rect, label: string, tab: Tab): void {
    const selected = this.tab === tab;
    const bg = this.box(r, selected ? COLOURS.cardSelected : COLOURS.card, selected ? COLOURS.border : COLOURS.edge, selected ? 2 : 1);
    bg.setInteractive({ useHandCursor: true });
    bg.on(Phaser.Input.Events.POINTER_DOWN, () => this.setTab(tab));
    this.text(r.x + r.w / 2, r.y + r.h / 2, label, 14, COLOURS.text).setOrigin(0.5, 0.5);
  }

  // ── Fleet tab ──────────────────────────────────────────────────────────────

  private drawFleet(L: FleetLayout): void {
    const list = this.boats.boats;
    const perPage = Math.max(1, L.rows.length);
    const berths = Array.from({ length: this.boats.berths }, (_, i) => i);
    if (this.pageFollowsBoat) {
      const selected = this.boatId ? this.boats.get(this.boatId) : undefined;
      if (selected) this.rowPage = pageOfIndex(selected.berth, perPage);
      this.pageFollowsBoat = false;
    }
    const page = pageSlice(berths, this.rowPage, perPage);
    this.rowPage = page.info.page;
    if (L.pager) {
      this.button(L.pager.prev, '◀', () => this.turnPage(-1, perPage), { enabled: page.info.hasPrev, size: 18 });
      this.button(L.pager.next, '▶', () => this.turnPage(1, perPage), { enabled: page.info.hasNext, size: 18 });
      this.text(L.pager.label.x, L.pager.label.y, pageLabel(page.info), 13, COLOURS.soft).setOrigin(0.5, 0.5);
    }
    L.rows.forEach((r, i) => {
      const berth = page.items[i];
      if (berth === undefined) return;
      const boat = list.find((b) => b.berth === berth);
      if (boat) {
        this.drawBoatRow(r, boat, L.compact, L.narrow);
      } else {
        this.drawEmptyBerth(r, berth);
      }
    });
    this.drawRegions(L);
  }

  private drawEmptyBerth(r: Rect, berth: number): void {
    const bg = this.box(r, COLOURS.cardLocked, COLOURS.edge, 1);
    bg.setInteractive({ useHandCursor: true });
    bg.on(Phaser.Input.Events.POINTER_DOWN, () => this.setTab('shop'));
    const first = this.boats.boats.length === 0;
    const text = first
      ? `${berth + 1}. yanaşma yeri boş. İlk tekneni al: Kayık ${coins(BOAT_TYPES.rowboat.price)} → Tekne Al`
      : `${berth + 1}. yanaşma yeri boş → Tekne Al`;
    this.text(r.x + 12, r.y + r.h / 2, text, 12, COLOURS.dim).setOrigin(0, 0.5).setWordWrapWidth(r.w - 24);
  }

  private drawBoatRow(r: Rect, boat: Boat, compact: boolean, narrow = false): void {
    const selected = boat.id === this.boatId;
    const bg = this.box(r, selected ? COLOURS.cardSelected : COLOURS.card, selected ? COLOURS.border : COLOURS.edge, selected ? 2 : 1);
    bg.setInteractive({ useHandCursor: true });
    bg.on(Phaser.Input.Events.POINTER_DOWN, () => this.selectBoat(boat.id));

    const loaded = boat.status === 'unloading' || boat.status === 'waiting-storage';
    const iconScale = boat.typeId === 'trawler' ? 0.6 : 1;
    this.keep(
      this.scene.add
        .image(r.x + 30, r.y + r.h / 2 + 2, TEXTURE_KEYS.boat(boat.typeId, loaded))
        .setScale(iconScale)
        .setDepth(DEPTH_BASE + 3)
        .setAlpha(boat.status === 'at-sea' ? 0.45 : 1),
    );
    const tx = r.x + 64;
    const nameY = r.y + (compact ? 5 : 8);
    this.text(tx, nameY, boat.name, 14, COLOURS.text);
    const statusLabel = this.text(r.x + r.w - 10, nameY, BOAT_STATUS_TR[boat.status], 13, STATUS_COLOUR[boat.status]).setOrigin(1, 0);
    const detailW = r.w - 74;
    // Narrow rows (P13.8) put the detail right under the name, with room for a second line.
    const detailY = narrow ? nameY + 20 : r.y + r.h - (compact ? 18 : 22);
    const detail = this.boatDetail(boat);
    this.text(tx, detailY, detail, 11, COLOURS.soft).setWordWrapWidth(detailW);

    if (boat.status === 'at-sea') {
      const progress = this.trips.progress(boat.id);
      if (progress) {
        const barX = tx + 70;
        const barW = Math.max(40, r.x + r.w - 10 - statusLabel.width - 12 - barX);
        const barY = nameY + 7;
        this.keep(this.scene.add.rectangle(barX, barY, barW, 6, COLOURS.barBack, 1).setOrigin(0, 0.5).setDepth(DEPTH_BASE + 3));
        this.keep(
          this.scene.add
            .rectangle(barX, barY, Math.max(1, barW * progress.fraction), 6, COLOURS.bar, 1)
            .setOrigin(0, 0.5)
            .setDepth(DEPTH_BASE + 4),
        );
      }
    }
  }

  private boatDetail(boat: Boat): string {
    const type = BOAT_TYPES[boat.typeId];
    switch (boat.status) {
      case 'docked':
        return `Kapasite ${type.capacityUnits} birim · Sefer ${boatTripTimes(boat.typeId)} · ${boat.tripsCompleted} sefer`;
      case 'at-sea': {
        const p = this.trips.progress(boat.id);
        const region = boat.trip ? SEA_REGIONS[boat.trip.regionId] : null;
        return `${region ? `${region.short} ${region.nameTr}` : ''} · dönüşe ${formatDuration(p?.remainingMs ?? 0)}`;
      }
      case 'unloading':
        return `İskelede boşaltılıyor · ${formatDuration(this.trips.unloadRemainingMs(boat.id) ?? 0)}`;
      case 'waiting-storage':
        return `Depo dolu: ${unitsOf(boat.cargo)} birim teknede bekliyor. Yer açılınca (gece ise sabah) boşaltır.`;
      case 'returned': {
        const r = boat.lastReport;
        if (!r) return 'Dönüş yaptı.';
        return `${SEA_REGIONS[r.regionId].short}: ${fishTotal(r.caught)} balık (${catchSummary(r.caught)}) · taban ≈ ${coins(catchBaseValue(r.caught))}`;
      }
    }
  }

  private drawRegions(L: FleetLayout): void {
    const boat = this.boatId ? this.boats.get(this.boatId) : undefined;
    REGION_ORDER.forEach((id, i) => {
      const r = L.regions[i];
      const region = SEA_REGIONS[id];
      const status = this.trips.regionStatus(id);
      const suited = boat ? BOAT_TYPES[boat.typeId].trips[id] !== undefined : true;
      const selected = id === this.regionId;
      const fill = !status.open ? COLOURS.cardLocked : selected ? COLOURS.cardSelected : COLOURS.card;
      const bg = this.box(r, fill, selected ? COLOURS.border : COLOURS.edge, selected ? 2 : 1);
      bg.setInteractive({ useHandCursor: true });
      bg.on(Phaser.Input.Events.POINTER_DOWN, () => this.selectRegion(id));
      const title = `${region.short} ${region.nameTr}${status.open ? '' : ' 🔒'}`;
      let sub: string;
      if (!status.open) {
        sub = this.lockText(id);
      } else if (!suited && boat) {
        sub = `${BOAT_TYPES[boat.typeId].nameTr} gidemez`;
      } else {
        sub = 'Açık';
      }
      const colour = status.open && suited ? COLOURS.text : COLOURS.dim;
      const head = this.text(r.x + 8, r.y + (L.compact ? 5 : 8), title, 12, colour).setWordWrapWidth(r.w - 12);
      // The 🔒 alone on a second line sat on the note: the grey box and the note already say locked.
      if (!status.open && head.height > 18) head.setText(`${region.short} ${region.nameTr}`);
      const subColour = status.open && suited ? COLOURS.good : COLOURS.dim;
      // Bottom-aligned at every size, so a two-line note ("Liman Sv.3 + 600 ₵ lisans") stays inside
      // the button (play test: it ran out of the box at 512 px wide). If it meets the title, smaller.
      const note = this.text(r.x + 8, r.y + r.h - 5, sub, 10, subColour).setOrigin(0, 1).setWordWrapWidth(r.w - 12);
      if (note.y - note.height < head.y + head.height) note.setFontSize(9);
    });

    const check = boat ? this.trips.checkDispatch(boat.id, this.regionId) : null;
    const selectedStatus = this.trips.regionStatus(this.regionId);
    if (selectedStatus.reason === 'license-required') {
      // The send button becomes the license purchase for a zone that only needs its license.
      const quote = this.trips.quoteLicense(this.regionId, this.economy.balance);
      const armed = this.licenseArmed?.quote.regionId === this.regionId;
      const label = armed
        ? `Onayla · ${coins(quote.price)}`
        : quote.ok
          ? `Lisans al · ${coins(quote.price)}`
          : `${coins(quote.price - this.economy.balance)} eksik`;
      this.button(L.send, label, () => this.licenseTap(this.regionId), {
        enabled: quote.ok,
        size: 13,
        fill: armed ? 0x8a6a1e : COLOURS.confirm,
        tapWhenDisabled: () => {
          this.notice = { text: LICENSE_FAILURE_TR[quote.reason ?? 'insufficient-funds'], good: false };
          this.dirty = true;
        },
      });
    } else {
      const label = check?.ok ? `Gönder · ${formatDuration(check.durationMs)}` : 'Gönder';
      this.button(L.send, label, () => this.send(), { enabled: check?.ok === true, size: 15, fill: COLOURS.confirm });
    }

    const region = SEA_REGIONS[this.regionId];
    const fish = [...region.table]
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 4)
      .map((e) => speciesOf(e.speciesId).nameTr)
      .join(', ');
    const parts = [`${region.short} ${region.nameTr}: ${fish}…`];
    if (boat && check && check.durationMs > 0) {
      const type = BOAT_TYPES[boat.typeId];
      parts.push(`${boat.name}: ${formatDuration(check.durationMs)}, ${type.capacityUnits} birim, yakıt ${coins(type.fuelPerTrip)}`);
    }
    this.text(L.regionInfo.x, L.regionInfo.y, parts.join(' · '), 11, COLOURS.dim).setWordWrapWidth(L.regionInfo.w);
  }

  /** Why a zone is closed, from the GDD conditions (GDD 18.4, 7.3). */
  private lockText(id: RegionId): string {
    const region = SEA_REGIONS[id];
    if (!region.inMvp) {
      return `Faz 2 · Sv.${region.unlockHarborLevel} + lisans`;
    }
    if (this.trips.regionStatus(id).reason === 'license-required') {
      return `Lisans ${region.licensePrice !== null ? coins(region.licensePrice) : ''}`;
    }
    const license = region.needsLicense ? ` + ${region.licensePrice !== null ? coins(region.licensePrice) : ''} lisans` : '';
    return `Liman Sv.${region.unlockHarborLevel}${license}`;
  }

  // ── Shop tab ───────────────────────────────────────────────────────────────

  private drawShop(L: FleetLayout): void {
    BOAT_ORDER.forEach((typeId, i) => this.drawShopCard(L.cards[i], L.buyButtons[i], typeId, L.compact, L.narrow));
  }

  private drawShopCard(r: Rect, buy: Rect, typeId: BoatTypeId, compact: boolean, narrow = false): void {
    const type = BOAT_TYPES[typeId];
    const quote = this.boats.quotePurchase(typeId, this.economy.balance);
    const locked = quote.reason === 'boat-locked';
    this.box(r, locked ? COLOURS.cardLocked : COLOURS.card, COLOURS.edge, 1);

    const scale = typeId === 'trawler' ? (compact ? 0.7 : 0.9) : typeId === 'motorSkiff' ? (compact ? 1 : 1.3) : compact ? 1.3 : 1.6;
    this.keep(
      this.scene.add
        .image(r.x + r.w - 8, r.y + 6, TEXTURE_KEYS.boat(typeId, false))
        .setOrigin(1, 0)
        .setScale(scale)
        .setDepth(DEPTH_BASE + 3)
        .setAlpha(locked ? 0.5 : 1),
    );
    const x = r.x + 8;
    let y = r.y + 6;
    const count = this.boats.count(typeId);
    // The title stops before the boat picture (play test: "Trol Teknesi 🔒" ran into it).
    const pic = this.objects[this.objects.length - 1] as Phaser.GameObjects.Image;
    const titleW = r.w - 16 - pic.displayWidth;
    const title = this.text(x, y, locked ? `${type.nameTr} 🔒` : type.nameTr, 14, locked ? COLOURS.dim : COLOURS.text);
    if (title.width > titleW) title.setFontSize(12);
    y += 18;
    this.text(x, y, coins(type.price), 14, locked ? COLOURS.dim : COLOURS.gold);
    y += compact ? 18 : 22;
    const lines = [
      `Kapasite: ${type.capacityUnits} birim`,
      `Sefer: ${boatTripTimes(typeId)}`,
      `Yakıt ${coins(type.fuelPerTrip)} · Bakım ${coins(type.upkeepPerDay)}/gün`,
      locked ? `Liman Sv.${type.unlockHarborLevel}'te açılır` : `Mürettebat: ${type.crew}${count > 0 ? ` · Sahip: ${count}` : ''}`,
    ];
    const step = compact ? 13 : 15;
    // A narrow (full-width) card keeps its stats left of the buy button (P13.8).
    const textW = narrow ? buy.x - x - 8 : r.w - 14;
    // Each line moves the next one down by its real height: a wrapped line ("Bakım 15 ₵/gün")
    // overlapped the next one at 512 px wide.
    for (const line of lines) {
      const tl = this.text(x, y, line, 11, COLOURS.soft).setWordWrapWidth(textW);
      y += Math.max(step, tl.height + 1);
    }

    const armed = this.armed?.quote.typeId === typeId;
    const label = armed ? `Onayla · ${coins(type.price)}` : quote.ok ? `Satın Al · ${coins(type.price)}` : this.shortReason(quote);
    // A refused purchase still answers the tap with its reason in the result line.
    this.button(buy, label, () => this.buyTap(typeId), {
      enabled: quote.ok,
      size: armed ? 14 : 13,
      fill: armed ? 0x8a6a1e : COLOURS.confirm,
      tapWhenDisabled: () => {
        this.notice = { text: PURCHASE_FAILURE_TR[quote.reason ?? 'unknown-boat'], good: false };
        this.dirty = true;
      },
    });
  }

  private shortReason(quote: PurchaseQuote): string {
    switch (quote.reason) {
      case 'boat-locked':
        return 'Kilitli';
      case 'no-berth':
        return 'İskele dolu';
      case 'insufficient-funds':
        return `${coins(quote.price - this.economy.balance)} eksik`;
      default:
        return 'Satın Al';
    }
  }

  private drawStatus(L: FleetLayout): void {
    const { x, y, w } = L.status;
    if (this.notice) {
      this.text(x, y, this.notice.text, 12, this.notice.good ? COLOURS.good : COLOURS.bad).setOrigin(0, 1).setWordWrapWidth(w);
      return;
    }
    if (this.tab === 'fleet' && this.boatId) {
      const check = this.trips.checkDispatch(this.boatId, this.regionId);
      if (!check.ok && check.reason && check.reason !== 'boat-busy') {
        this.text(x, y, DISPATCH_FAILURE_TR[check.reason], 12, COLOURS.bad).setOrigin(0, 1).setWordWrapWidth(w);
      }
      return;
    }
    if (this.tab === 'shop') {
      this.text(x, y, `Boş yanaşma yeri: ${this.boats.freeBerths}/${this.boats.berths} · Tekne başına bir yer.`, 11, COLOURS.dim).setOrigin(0, 1);
    }
  }

  // ── Drawing helpers ────────────────────────────────────────────────────────

  private box(r: Rect, fill: number, stroke: number, strokeW: number): Phaser.GameObjects.Rectangle {
    return this.keep(
      this.scene.add
        .rectangle(r.x, r.y, r.w, r.h, fill, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(strokeW, stroke)
        .setDepth(DEPTH_BASE + 2),
    );
  }

  private button(
    r: Rect,
    label: string,
    onTap: () => void,
    opts: { enabled?: boolean; size?: number; fill?: number; tapWhenDisabled?: () => void } = {},
  ): void {
    const enabled = opts.enabled ?? true;
    const kind = buttonKind(enabled, opts.fill);
    for (const o of addPlankButton(this.scene, r, DEPTH_BASE + 2, kind, onTap, opts.tapWhenDisabled)) this.keep(o);
    this.text(r.x + r.w / 2, r.y + r.h / 2 - 1, label, opts.size ?? 14, buttonText(kind)).setOrigin(0.5, 0.5);
  }

  private text(x: number, y: number, value: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.keep(this.scene.add.text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, color }).setDepth(DEPTH_BASE + 3));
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
