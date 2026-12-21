import Phaser from 'phaser';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import { DOCKS } from '../data/world/ports';
import { ACCESS_AREAS, BOAT_CLASS_NAME_TR, REGION_INFO } from '../data/world/regionAccess';
import { accessAreaAt } from '../data/world/regionAccess';
import { REGIONS, regionById, type RegionId } from '../data/world/regions';
import { MAP_EVENTS } from '../systems/harborEvents';
import type { SeaMapModel, TravelCheck } from '../systems/mapTravel';
import { accessKey, canAccessArea, getRegionAccessRequirements, getRegionLockReasons } from '../systems/regionAccess';
import type { TerrainKind } from '../world/terrain';
import { WORLD_GRID } from '../world/worldGrid';
import type { Rect } from './depotLayout';
import { MAP_IMAGE, mapPoint, mapToTile, seaMapLayout } from './seaMapLayout';
import { KIT, ScreenKit } from './screenKit';
import { drawButton, INK } from './uiTheme';

const DEPTH_BASE = 125;
const TAP_COOLDOWN_MS = 300;
const TEXTURE_KEY = 'seaMap';

/** Terrain colours of the map image (RGB). */
const TERRAIN_RGB: Readonly<Record<TerrainKind, readonly [number, number, number]>> = {
  Unknown: [8, 22, 28],
  DeepWater: [18, 74, 104],
  ShallowWater: [52, 140, 160],
  Sand: [226, 200, 140],
  Grass: [104, 156, 82],
  Rock: [120, 118, 112],
  Dock: [150, 104, 64],
};
/** Undiscovered regions are under fog: their colours kept this much (P13.0 §8.3 "harita sisi"). */
const FOG_KEEP = 0.32;

/**
 * The sea map (P13.6): the whole world in the game's projection, the five regions with their
 * access and discovery shown separately, ports, the captain, lock reasons, and travel to a
 * region's port. It only shows what the central access system and the scene's travel check say
 * (SeaMapModel); it never decides access by itself. M, the HUD map button, Esc, ✕ or a tap
 * outside close it; while it is open the harbor scene holds the player and the boat still.
 */
export class SeaMapView {
  private shown = false;
  private dirty = true;
  private drawnKey = '';
  private imageVersion = -1;
  private lastTap = -Infinity;
  private selected: RegionId = 'A';
  private confirming = false;
  private marker: Phaser.GameObjects.Graphics | null = null;
  private readonly kit: ScreenKit;
  private readonly keys: { m: Phaser.Input.Keyboard.Key; esc: Phaser.Input.Keyboard.Key } | null;
  private readonly button: MapButton;
  /** Base colours of every image pixel, filled once (the terrain never changes at runtime). */
  private base: Uint8ClampedArray | null = null;
  private owner: Uint8Array | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly model: SeaMapModel,
  ) {
    this.kit = new ScreenKit(scene, DEPTH_BASE);
    const kb = scene.input.keyboard;
    this.keys = kb ? { m: kb.addKey(Phaser.Input.Keyboard.KeyCodes.M), esc: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC) } : null;
    this.button = new MapButton(scene, () => this.request());
    const events = scene.game.events;
    events.on(MAP_EVENTS.open, this.onOpen, this);
    events.on(MAP_EVENTS.close, this.onClose, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(MAP_EVENTS.open, this.onOpen, this);
      events.off(MAP_EVENTS.close, this.onClose, this);
    });
  }

  get isShown(): boolean {
    return this.shown;
  }

  /** Bottom edge of the HUD map button (for placing what comes under it). */
  get buttonBottom(): number {
    return this.button.bottom;
  }

  update(hudTop: number): void {
    this.button.update(hudTop, !this.shown);
    if (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.m)) this.scene.game.events.emit(MAP_EVENTS.request);
    if (!this.shown) return;
    if (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.esc)) {
      this.scene.game.events.emit(MAP_EVENTS.close);
      return;
    }
    const { width, height } = this.scene.scale;
    const key = `${width}|${height}|${this.model.exploration.version}|${accessKey(this.model.access())}|${this.checksKey()}|${this.model.travelTarget()}`;
    if (this.dirty || key !== this.drawnKey) this.draw(key);
    this.moveMarker();
  }

  private request(): void {
    if (this.takeTap()) this.scene.game.events.emit(MAP_EVENTS.request);
  }

  private onOpen(): void {
    this.shown = true;
    this.confirming = false;
    const c = this.model.captain();
    this.selected = accessAreaAt(c.tx, c.ty)?.regionId ?? 'A';
    this.dirty = true;
  }

  private onClose(): void {
    this.shown = false;
    this.confirming = false;
    this.marker = null;
    this.kit.clear();
  }

  private takeTap(): boolean {
    const now = this.scene.time.now;
    if (now - this.lastTap < TAP_COOLDOWN_MS) return false;
    this.lastTap = now;
    return true;
  }

  private checksKey(): string {
    return REGIONS.map((r) => (this.model.check(r.id).ok ? '1' : '0')).join('');
  }

  private select(id: RegionId): void {
    if (!this.takeTap()) return;
    this.selected = id;
    this.confirming = false;
    this.dirty = true;
  }

  private draw(key: string): void {
    const kit = this.kit;
    kit.clear();
    this.dirty = false;
    this.drawnKey = key;
    const { width, height } = this.scene.scale;
    const L = seaMapLayout(width, height, REGIONS.length);
    const close = (): void => {
      this.scene.game.events.emit(MAP_EVENTS.close);
    };
    kit.backdrop(close);
    kit.panel(L.panel);
    kit.text(L.title.x, L.title.y, 'Deniz Haritası', 18, KIT.gold);
    kit.text(L.title.x + 150, L.title.y + 4, L.wide ? 'M: kapat · bölgeye dokun: ayrıntı' : 'bölgeye dokun', 11, KIT.dim);
    kit.button(L.close, '✕', close, { size: 20 });

    this.drawMap(L.map, L.scale);
    REGIONS.forEach((r, i) => {
      const t = L.tabs[i];
      const open = canAccessArea(r.id, this.model.access());
      const known = this.model.exploration.isRegionDiscovered(r.id);
      const label = `${open ? '' : '🔒 '}${shortName(r.id)}${known ? '' : ' ?'}`;
      kit.button(t, label, () => this.select(r.id), { size: t.w < 90 ? 10 : 12, fill: r.id === this.selected ? KIT.armed : KIT.card });
    });
    this.drawDetails(L.details, L);
  }

  /** The map image, region outlines, ports, labels and the captain marker. */
  private drawMap(r: Rect, scale: number): void {
    const kit = this.kit;
    this.refreshTexture();
    const img = kit.keep(this.scene.add.image(r.x, r.y, TEXTURE_KEY).setOrigin(0, 0).setDisplaySize(r.w, r.h).setDepth(DEPTH_BASE + 2));
    img.setInteractive({ useHandCursor: true });
    img.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      const t = mapToTile((p.x - r.x) / scale, (p.y - r.y) / scale);
      const area = accessAreaAt(t.tx, t.ty);
      if (area) this.select(area.regionId);
    });
    kit.box({ x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + 2 }, 0x000000, KIT.edge).setFillStyle(0, 0).setDepth(DEPTH_BASE + 3);

    const at = (tx: number, ty: number): { x: number; y: number } => {
      const p = mapPoint(tx, ty);
      return { x: r.x + p.x * scale, y: r.y + p.y * scale };
    };
    const g = kit.keep(this.scene.add.graphics().setDepth(DEPTH_BASE + 3));
    const ctx = this.model.access();
    // Outlines: green open, red locked; the selected region thicker in gold. Z5 has its own lock.
    for (const a of [...ACCESS_AREAS].reverse()) {
      const open = canAccessArea(a.id, ctx);
      const sel = a.id === this.selected;
      const q = a.rect;
      const pts = [at(q.tx0, q.ty0), at(q.tx1 + 1, q.ty0), at(q.tx1 + 1, q.ty1 + 1), at(q.tx0, q.ty1 + 1)];
      g.lineStyle(sel ? 3 : 1.5, sel ? 0xf2c94c : open ? 0x8fe08a : 0xf09070, sel ? 1 : 0.85);
      g.strokePoints(pts.map((p) => new Phaser.Math.Vector2(p.x, p.y)), true);
    }
    // Ports: gold once discovered, grey "?" before; the map trip's target gets a sail.
    const target = this.model.travelTarget();
    for (const d of DOCKS) {
      if (!d.enabled) continue;
      const p = at(d.berth.tx, d.berth.ty);
      const known = this.model.exploration.isPortDiscovered(d.id);
      g.fillStyle(known ? 0xf2c94c : 0x7f9aa0, 1).fillCircle(p.x, p.y, 4);
      g.lineStyle(1, 0x05242c, 1).strokeCircle(p.x, p.y, 4);
      // On a small map (portrait phones) the names would cover the region labels: the dot stays,
      // the port's name is in the details panel.
      if (r.w < 480 && d.id !== target) continue;
      const label = `${d.id === target ? '⛵ ' : '⚓ '}${known ? d.name : '?'}`;
      kit.text(p.x + 6, p.y - 7, label, 10, known ? KIT.gold : KIT.dim).setDepth(DEPTH_BASE + 4);
    }
    // Region names at their real places.
    for (const info of REGION_INFO) {
      const p = at(info.label.tx, info.label.ty);
      const open = canAccessArea(info.id, ctx);
      const known = this.model.exploration.isRegionDiscovered(info.id);
      const name = `${open ? '' : '🔒 '}${shortName(info.id)}`;
      kit
        // Light ink on the dark tag (play test: the dark KIT.text made discovered names unreadable).
        .text(p.x, p.y, name, scale < 0.9 ? 10 : 12, known ? INK.onWood : INK.onWoodDim)
        .setOrigin(0.5, 0.5)
        .setBackgroundColor('#05242ccc')
        .setPadding(3, 1, 3, 1)
        .setDepth(DEPTH_BASE + 4);
    }
    this.marker = kit.keep(this.scene.add.graphics().setDepth(DEPTH_BASE + 5));
    this.markerAt = at;
  }

  private markerAt: ((tx: number, ty: number) => { x: number; y: number }) | null = null;

  /** The captain on the map, blinking; moves each frame without a redraw. */
  private moveMarker(): void {
    const m = this.marker;
    if (!m || !this.markerAt) return;
    const c = this.model.captain();
    const p = this.markerAt(c.tx, c.ty);
    const on = Math.floor(this.scene.time.now / 400) % 2 === 0;
    m.clear();
    m.fillStyle(0x05242c, 1).fillCircle(p.x, p.y, 6);
    m.fillStyle(on ? 0xffffff : 0xf2c94c, 1).fillCircle(p.x, p.y, 4);
  }

  private drawDetails(r: Rect, L: ReturnType<typeof seaMapLayout>): void {
    const kit = this.kit;
    const id = this.selected;
    const region = regionById(id);
    const info = REGION_INFO.find((x) => x.id === id);
    const ctx = this.model.access();
    const open = canAccessArea(id, ctx);
    const known = this.model.exploration.isRegionDiscovered(id);
    const req = getRegionAccessRequirements(id);
    const reasons = getRegionLockReasons(id, ctx);
    const check = this.model.check(id);
    kit.box(r, KIT.card, KIT.edge);
    const x = r.x + 8;
    const w = r.w - 16;
    let y = r.y + 6;
    const line = (text: string, size: number, color: string, gap = 4): void => {
      const t = kit.text(x, y, text, size, color).setWordWrapWidth(w);
      y += t.height + gap;
    };
    line(region.name, 15, KIT.gold, 2);
    line(`${open ? '✅ Erişim açık' : '🔒 Kilitli'}  ·  ${known ? '🧭 Keşfedildi' : '❔ Keşfedilmedi'}`, 12, open ? KIT.good : KIT.bad);
    if (info) line(info.descriptionTr, 11, KIT.soft, 6);
    line(`Gereken liman seviyesi: ${req.harborLevel === null ? 'yok' : `Sv.${req.harborLevel} (şu an Sv.${ctx.harborLevel})`}`, 11, KIT.text, 2);
    line(`Gereken tekne sınıfı: ${req.boatClass === null ? 'yok' : BOAT_CLASS_NAME_TR[req.boatClass]}`, 11, KIT.text, 6);
    if (id === 'C') line('Kuzey şeridi (Z5 buz suları): Liman Sv.11 · Gırgır', 10, KIT.dim, 6);
    if (reasons.length > 0) {
      line('Kilit nedenleri:', 11, KIT.bad, 2);
      for (const reason of reasons) line(`• ${reason}`, 11, KIT.bad, 2);
      y += 4;
    }
    const dock = info?.dock ? DOCKS.find((d) => d.id === info.dock) : null;
    line(`Liman: ${dock ? `${dock.name}${this.model.exploration.isPortDiscovered(dock.id) ? '' : ' (henüz yanaşılmadı)'}` : 'yok'}`, 11, KIT.dim, 4);
    this.drawTravel(check, dock?.name ?? region.name, L);
    if (!check.ok && open && y < L.travel.y - 16) {
      kit.text(x, L.travel.y - 18, check.reasons[0] ?? '', 10, KIT.dim).setWordWrapWidth(w);
    }
  }

  private drawTravel(check: TravelCheck, place: string, L: ReturnType<typeof seaMapLayout>): void {
    const kit = this.kit;
    if (!check.ok) {
      this.confirming = false;
      kit.button(L.travel, '⛔ Seyahat kapalı', () => undefined, { enabled: false, size: 12 });
      return;
    }
    if (!this.confirming) {
      kit.button(
        L.travel,
        `⛵ ${place} limanına seyahat`,
        () => {
          if (!this.takeTap()) return;
          this.confirming = true;
          this.dirty = true;
        },
        { fill: KIT.confirm, size: 12 },
      );
      return;
    }
    const id = this.selected;
    kit.button(
      L.confirm,
      `Onayla: ${place}`,
      () => {
        if (!this.takeTap()) return;
        this.confirming = false;
        this.scene.game.events.emit(MAP_EVENTS.travel, id);
      },
      { fill: KIT.confirm, size: 12 },
    );
    kit.button(
      L.cancel,
      'Vazgeç',
      () => {
        if (!this.takeTap()) return;
        this.confirming = false;
        this.dirty = true;
      },
      { size: 12 },
    );
  }

  /** The image is built once; only the fog is redrawn, and only when a region is discovered. */
  private refreshTexture(): void {
    const version = this.model.exploration.version;
    let tex = this.scene.textures.exists(TEXTURE_KEY) ? (this.scene.textures.get(TEXTURE_KEY) as Phaser.Textures.CanvasTexture) : null;
    if (tex && version === this.imageVersion) return;
    tex ??= this.scene.textures.createCanvas(TEXTURE_KEY, MAP_IMAGE.w, MAP_IMAGE.h);
    if (!tex) return;
    if (!this.base || !this.owner) this.buildBase();
    const base = this.base as Uint8ClampedArray;
    const owner = this.owner as Uint8Array;
    const ids = REGIONS.map((r) => r.id);
    const fogged = ids.map((rid) => !this.model.exploration.isRegionDiscovered(rid));
    const data = tex.getContext().createImageData(MAP_IMAGE.w, MAP_IMAGE.h);
    for (let i = 0; i < owner.length; i++) {
      const k = i * 4;
      const o = owner[i];
      const f = o > 0 && fogged[o - 1] ? FOG_KEEP : 1;
      data.data[k] = base[k] * f;
      data.data[k + 1] = base[k + 1] * f;
      data.data[k + 2] = base[k + 2] * f;
      data.data[k + 3] = base[k + 3];
    }
    tex.putData(data, 0, 0);
    tex.refresh();
    this.imageVersion = version;
  }

  /** Projects every world cell once: its colour and the region it belongs to (0 = open sea). */
  private buildBase(): void {
    const n = MAP_IMAGE.w * MAP_IMAGE.h;
    const base = new Uint8ClampedArray(n * 4);
    const owner = new Uint8Array(n);
    const ids = REGIONS.map((r) => r.id);
    for (let ty = WORLD_GRID.minTy; ty < WORLD_GRID.minTy + WORLD_GRID.rows; ty++) {
      for (let tx = WORLD_GRID.minTx; tx < WORLD_GRID.minTx + WORLD_GRID.cols; tx++) {
        const p = mapPoint(tx, ty);
        const px = Math.floor(p.x);
        const py = Math.floor(p.y);
        const rgb = TERRAIN_RGB[WORLD_TERRAIN.kindAt(tx, ty)];
        const area = accessAreaAt(tx, ty);
        const o = area ? ids.indexOf(area.regionId) + 1 : 0;
        for (const x of [px, px + 1]) {
          if (x < 0 || x >= MAP_IMAGE.w || py < 0 || py >= MAP_IMAGE.h) continue;
          const i = py * MAP_IMAGE.w + x;
          base[i * 4] = rgb[0];
          base[i * 4 + 1] = rgb[1];
          base[i * 4 + 2] = rgb[2];
          base[i * 4 + 3] = 255;
          owner[i] = o;
        }
      }
    }
    this.base = base;
    this.owner = owner;
  }
}

function shortName(id: RegionId): string {
  return { A: 'Last Harbor', B: 'Sandpiper', C: 'Grey Wind', D: 'Saltmere', E: 'Far Waters' }[id];
}

/** HUD map button, top right under the harbor badge and fleet line: a 44 px tap target (GDD 12). */
class MapButton {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly hit: Phaser.GameObjects.Zone;
  private readonly label: Phaser.GameObjects.Text;
  private drawnKey = '';
  private top = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    onTap: () => void,
  ) {
    this.bg = scene.add.graphics().setDepth(100);
    this.hit = scene.add.zone(0, 0, 96, 44).setOrigin(1, 0).setDepth(103);
    this.hit.setInteractive({ useHandCursor: true });
    this.hit.on(Phaser.Input.Events.POINTER_DOWN, onTap);
    this.label = scene.add.text(0, 0, '🗺 Harita', { fontFamily: KIT.font, fontSize: '13px', color: INK.onWood, fontStyle: 'bold' }).setOrigin(1, 0.5).setDepth(101);
  }

  get bottom(): number {
    return this.top + 44;
  }

  update(top: number, visible: boolean): void {
    const right = this.scene.scale.width - 12;
    const w = 96;
    this.top = top;
    const key = `${right}|${top}|${visible}`;
    if (key === this.drawnKey) return;
    this.drawnKey = key;
    this.bg.clear();
    if (visible) {
      // A plank button with a thin frame (P13.9 UI style): the map opens from wood, not parchment.
      drawButton(this.bg, { x: right - w, y: top, w, h: 44 }, 'wood');
    }
    this.hit.setPosition(right, top);
    if (this.hit.input) this.hit.input.enabled = visible;
    this.label.setPosition(right - 12, top + 22).setVisible(visible);
  }
}
