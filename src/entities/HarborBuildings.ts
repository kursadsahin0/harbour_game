import Phaser from 'phaser';
import { originOf, TEXTURE_KEYS } from '../assets/textures';
import { BUILDINGS, plotById, plotTiles, PLOTS, type BuildingId, type PlotDef } from '../data/buildings';
import { LEVEL_DECOR, PIER_EXTENSION_RECTS } from '../data/harborLayout';
import { toScreen, type TilePoint } from '../render/iso';
import { contactShadowCentre, DEPTH } from '../render/lighting';
import type { Point } from '../types';
import { solidTilesFrom } from '../systems/CollisionSystem';
import type { CollisionSystem } from '../systems/CollisionSystem';
import type { ConstructionSystem } from '../systems/ConstructionSystem';
import type { PlacementSession } from '../systems/placementSession';
import { placeDecor } from './Decor';
import type { Pier } from './Pier';

const COLOURS = {
  valid: 0x6aa572,
  invalid: 0xd9603f,
  selected: 0xf2c94c,
  barBack: 0x05242c,
  bar: 0xf2c94c,
} as const;

/**
 * Draws the harbor's buildings from ConstructionSystem's state; it never changes that state.
 * Empty plots show stakes, ruins show their ruined sprite until restored, a construction site
 * shows a scaffold and a progress bar, and a finished building appears with a sparkle (GDD 9.2,
 * 9.3). It also keeps the collision in step (buildings are solid, pier extensions walkable),
 * adds the level decor, and draws the placement preview while a plot is being chosen.
 */
export class HarborBuildings {
  private drawnVersion = -1;
  private readonly sprites = new Map<string, Phaser.GameObjects.Image>();
  private readonly shadows = new Map<string, Phaser.GameObjects.Image>();
  private siteSprite: Phaser.GameObjects.Image | null = null;
  private readonly siteBar: Phaser.GameObjects.Graphics;
  private readonly preview: Phaser.GameObjects.Graphics;
  private ghost: Phaser.GameObjects.Image | null = null;
  private previewVersion = -1;
  private decorLevel = 1;
  private decorSolid = new Set<string>();
  private lastDust = 0;
  private readonly lastLevels: Record<BuildingId, number>;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly construction: ConstructionSystem,
    private readonly pier: Pier,
    private readonly collision: CollisionSystem,
    private readonly stall: Phaser.GameObjects.Image | null,
  ) {
    this.siteBar = scene.add.graphics().setDepth(DEPTH.flyingAbove - 4);
    this.preview = scene.add.graphics().setDepth(DEPTH.flat + 5);
    this.lastLevels = { ...construction.buildingLevels };
  }

  /** Called every frame. Redraws on a state change; animates the site. */
  update(timeMs: number, session: PlacementSession | null): void {
    if (this.construction.version !== this.drawnVersion) {
      this.sync();
    }
    this.drawSite(timeMs);
    this.drawPreview(session);
  }

  /** Adds the decor of every level up to `level` (GDD 17.5). Never removes any. */
  setLevel(level: number): void {
    const added = [];
    while (this.decorLevel < level) {
      this.decorLevel++;
      for (const item of LEVEL_DECOR[this.decorLevel] ?? []) {
        const sprite = placeDecor(this.scene, item);
        this.scene.tweens.add({ targets: sprite, alpha: { from: 0, to: 1 }, duration: 600 });
        added.push(item);
      }
    }
    if (added.length > 0) {
      this.decorSolid = new Set([...this.decorSolid, ...solidTilesFrom(added)]);
      this.applyCollision();
    }
  }

  /** Screen point where a plot's building stands. */
  static plotBase(plot: PlotDef): Point {
    return toScreen(plot.anchor.tx + plot.w / 2, plot.anchor.ty + plot.h / 2);
  }

  private sync(): void {
    this.drawnVersion = this.construction.version;
    const levels = this.construction.buildingLevels;
    const occupied = this.construction.occupiedPlots();
    const site = this.construction.site;

    for (const plot of PLOTS) {
      const id = occupied.get(plot.id);
      if (id === 'stall') {
        continue; // The stall is drawn by the decor; only its texture changes.
      }
      // A new building under construction shows its stakes under the scaffold; a ruin stays a ruin.
      const fresh = id !== undefined && site?.buildingId === id && levels[id] === 0 && !BUILDINGS[id].ruinedAtStart;
      const building = id && !fresh ? id : null;
      const key = building ? this.textureFor(building, levels[building]) : TEXTURE_KEYS.plotStakes;
      this.placeSprite(plot, key, building !== null);
    }

    if (this.stall) {
      const level = Math.max(1, Math.min(3, levels.stall)) as 1 | 2 | 3;
      this.stall.setTexture(TEXTURE_KEYS.stallLevel(level));
    }

    const added = this.pier.setExtensions(levels.pier);
    this.applyCollision();
    if (added.length > 0) {
      const mid = added[Math.floor(added.length / 2)];
      this.sparkle(toScreen(mid.tx + 0.5, mid.ty + 0.5));
    }

    // Sparkle on buildings that just went up a level.
    for (const id of Object.keys(levels) as BuildingId[]) {
      if (levels[id] > this.lastLevels[id] && id !== 'pier') {
        const plot = plotById(this.construction.plotOf(id) ?? '');
        if (plot) {
          this.sparkle(HarborBuildings.plotBase(plot));
        }
      }
      this.lastLevels[id] = levels[id];
    }

    this.siteSprite?.destroy();
    this.siteSprite = null;
    if (site) {
      const at = this.sitePoint(site.buildingId, site.plotId);
      const small = site.buildingId === 'pier' || site.buildingId === 'stall' || site.buildingId === 'noticeBoard';
      const key = TEXTURE_KEYS.scaffold(small);
      const origin = originOf(key);
      this.siteSprite = this.scene.add
        .image(at.x, at.y, key)
        .setOrigin(origin.x, origin.y)
        .setDepth(at.y + 2);
    }
  }

  /** The lamp room of the restored lighthouse (for its night beam), or null while it is a ruin. */
  lighthouseLamp(): Point | null {
    if (this.construction.levelOf('lighthouse') < 1) return null;
    const plotId = this.construction.plotOf('lighthouse');
    const sprite = plotId ? this.sprites.get(plotId) : undefined;
    if (!sprite) return null;
    return { x: sprite.x, y: sprite.y - sprite.displayHeight * sprite.originY + 7 };
  }

  private textureFor(id: BuildingId, level: number): string {
    switch (id) {
      case 'warehouse':
        return TEXTURE_KEYS.warehouse(Math.max(1, Math.min(3, level)) as 1 | 2 | 3);
      case 'netWorkshop':
        return TEXTURE_KEYS.netWorkshop;
      case 'noticeBoard':
        return TEXTURE_KEYS.noticeBoard(level >= 1);
      case 'lighthouse':
        return TEXTURE_KEYS.lighthouse(level >= 1);
      case 'shack':
      case 'harborOffice':
      case 'craftWorkshop':
      case 'processingPlant':
      case 'tradeHouse':
        return TEXTURE_KEYS.village(id);
      default:
        return TEXTURE_KEYS.plotStakes;
    }
  }

  private placeSprite(plot: PlotDef, key: string, standing: boolean): void {
    const base = HarborBuildings.plotBase(plot);
    const origin = originOf(key);
    let sprite = this.sprites.get(plot.id);
    if (!sprite) {
      sprite = this.scene.add.image(base.x, base.y, key);
      this.sprites.set(plot.id, sprite);
    }
    sprite
      .setTexture(key)
      .setOrigin(origin.x, origin.y)
      .setPosition(base.x, base.y)
      // Stakes lie on the ground; buildings stand and sort by their base line.
      .setDepth(standing ? base.y + 1 : DEPTH.flat + 2);

    const shadowKey = TEXTURE_KEYS.shadowLarge;
    let shadow = this.shadows.get(plot.id);
    if (standing && plot.w > 1) {
      if (!shadow) {
        const s = contactShadowCentre(base);
        shadow = this.scene.add.image(s.x, s.y, shadowKey).setScale(1.6, 1.4).setDepth(DEPTH.flat + 1);
        this.shadows.set(plot.id, shadow);
      }
      shadow.setVisible(true);
    } else {
      shadow?.setVisible(false);
    }
  }

  /** Where a site's scaffold stands: its plot, the next pier extension, or the stall. */
  private sitePoint(id: BuildingId, plotId: string | null): Point {
    if (id === 'pier') {
      const rect = PIER_EXTENSION_RECTS[Math.min(PIER_EXTENSION_RECTS.length - 1, this.construction.levelOf('pier'))];
      return toScreen((rect.tx0 + rect.tx1 + 1) / 2, (rect.ty0 + rect.ty1 + 1) / 2);
    }
    const plot = plotById(plotId ?? this.construction.plotOf(id) ?? '');
    if (!plot) {
      return { x: 0, y: 0 };
    }
    const base = HarborBuildings.plotBase(plot);
    // In-place upgrades put the scaffold just in front of the building.
    return BUILDINGS[id].startLevel > 0 || this.construction.levelOf(id) > 0 ? { x: base.x + 18, y: base.y + 12 } : base;
  }

  private drawSite(timeMs: number): void {
    const site = this.construction.site;
    const progress = this.construction.progress();
    this.siteBar.clear();
    if (!site || !progress || !this.siteSprite) {
      return;
    }
    const x = this.siteSprite.x - 20;
    const y = this.siteSprite.y - this.siteSprite.displayHeight * this.siteSprite.originY - 8;
    this.siteBar.fillStyle(COLOURS.barBack, 0.85).fillRect(x - 1, y - 1, 42, 6);
    this.siteBar.fillStyle(COLOURS.bar, 1).fillRect(x, y, Math.round(40 * progress.fraction), 4);
    // A puff of dust now and then, like hammering.
    if (timeMs - this.lastDust > 700) {
      this.lastDust = timeMs;
      const puff = this.scene.add
        .image(this.siteSprite.x + Phaser.Math.Between(-14, 14), this.siteSprite.y - Phaser.Math.Between(4, 20), TEXTURE_KEYS.shadowSmall)
        .setDepth(this.siteSprite.depth + 1)
        .setTint(0xe8d7a8)
        .setAlpha(0.7);
      this.scene.tweens.add({ targets: puff, y: puff.y - 10, alpha: 0, scale: 1.8, duration: 650, onComplete: () => puff.destroy() });
    }
  }

  private sparkle(at: Point): void {
    for (let i = 0; i < 7; i++) {
      const s = this.scene.add
        .image(at.x, at.y - 20, TEXTURE_KEYS.sparkle)
        .setDepth(DEPTH.flyingAbove - 3)
        .setScale(1.5);
      const angle = (i / 7) * Math.PI * 2;
      this.scene.tweens.add({
        targets: s,
        x: at.x + Math.cos(angle) * 30,
        y: at.y - 20 + Math.sin(angle) * 18 - 10,
        alpha: { from: 1, to: 0 },
        scale: { from: 1.8, to: 0.6 },
        duration: 900,
        ease: 'Cubic.easeOut',
        onComplete: () => s.destroy(),
      });
    }
  }

  private applyCollision(): void {
    this.collision.setPierExtensions(this.construction.levelOf('pier'));
    this.collision.setBuildingTiles(new Set([...this.construction.buildingTiles(), ...this.decorSolid]));
  }

  /** Green and red plot outlines, the selected one highlighted, and a ghost of the building. */
  private drawPreview(session: PlacementSession | null): void {
    if (!session) {
      if (this.previewVersion !== -1) {
        this.preview.clear();
        this.ghost?.destroy();
        this.ghost = null;
        this.previewVersion = -1;
      }
      return;
    }
    if (session.version === this.previewVersion && this.ghost) {
      // Pulse the selection without redrawing.
      this.ghost.setAlpha(0.5 + 0.2 * Math.sin(this.scene.time.now / 220));
      return;
    }
    this.previewVersion = session.version;
    this.preview.clear();
    const current = session.current;
    for (const option of session.options) {
      const ok = option.failure === null;
      const chosen = current?.plot.id === option.plot.id;
      for (const t of plotTiles(option.plot)) {
        this.diamond(t, ok ? COLOURS.valid : COLOURS.invalid, chosen ? 0.55 : 0.3);
      }
      this.outline(option.plot, chosen ? COLOURS.selected : ok ? COLOURS.valid : COLOURS.invalid, chosen ? 3 : 1);
    }
    this.ghost?.destroy();
    this.ghost = null;
    if (current) {
      const key = this.textureFor(session.buildingId, 1);
      const base = HarborBuildings.plotBase(current.plot);
      const origin = originOf(key);
      this.ghost = this.scene.add
        .image(base.x, base.y, key)
        .setOrigin(origin.x, origin.y)
        .setDepth(DEPTH.flyingAbove - 6)
        .setAlpha(0.6);
      if (current.failure) {
        this.ghost.setTint(0xff7060);
      }
    }
  }

  private diamond(t: TilePoint, colour: number, alpha: number): void {
    const a = toScreen(t.tx, t.ty);
    const b = toScreen(t.tx + 1, t.ty);
    const c = toScreen(t.tx + 1, t.ty + 1);
    const d = toScreen(t.tx, t.ty + 1);
    this.preview.fillStyle(colour, alpha).fillPoints(asVectors([a, b, c, d]), true);
  }

  private outline(plot: PlotDef, colour: number, width: number): void {
    const { tx, ty } = plot.anchor;
    const pts = [toScreen(tx, ty), toScreen(tx + plot.w, ty), toScreen(tx + plot.w, ty + plot.h), toScreen(tx, ty + plot.h)];
    this.preview.lineStyle(width, colour, 1).strokePoints(asVectors(pts), true);
  }
}

/** Graphics accepts any {x, y}; Phaser's typings ask for Vector2. */
function asVectors(points: readonly Point[]): Phaser.Math.Vector2[] {
  return points.map((p) => new Phaser.Math.Vector2(p.x, p.y));
}
