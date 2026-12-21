import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../assets/textures';
import { buildCloudShadow } from '../assets/sprites/ambient';
import type { WeatherDef } from '../data/weather';
import { dayLight } from '../render/dayLight';
import type { SceneRect } from '../render/iso';
import { sameRect } from '../world/viewArea';
import { DEPTH } from '../render/lighting';
import type { Point } from '../types';
import type { LampLight } from './Decor';

const CLOUD_KEY = (i: number): string => `p13-7-cloud-shadow-${i}`;
const CLOUD_SHAPES = 3;
const MARGIN = 2000;

/**
 * Day/night and weather look of the harbor (GDD 11 §21.1–21.2), drawn over the existing art:
 * - one world-sized multiply tint (white by day, so the art is untouched; hidden then),
 * - lamp glows above the tint, brighter at dusk and night,
 * - the restored lighthouse's beam at night,
 * - a few slow cloud shadows on cloudy and rainy days.
 * No sprite is changed and no shader is used. The tint is recomputed only when the game minute
 * or the weather changes.
 *
 * P13.2: the tint and the clouds work in `area()`, the effects area around the view
 * (world/viewArea.ts). While the camera is limited to the harbor that is the whole harbor, as
 * before; in a larger world they follow the view instead of covering the world.
 */
export class DayNightLayer {
  private readonly overlay: Phaser.GameObjects.Rectangle;
  private readonly beam: Phaser.GameObjects.Image;
  /** Cloud shadows and their unrounded world position (they drift slowly, on the 2 px grid). */
  private readonly clouds: Array<{ img: Phaser.GameObjects.Image; x: number; y: number }> = [];
  private lightKey = '';
  private lamp = 0;
  private beamPhase = 0;
  private overlayArea: SceneRect;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lamps: readonly LampLight[],
    private readonly lighthouse: () => Point | null,
    private readonly area: () => SceneRect,
  ) {
    const a = area();
    this.overlayArea = { ...a };
    this.overlay = scene.add
      .rectangle(a.x - MARGIN, a.y - MARGIN, a.width + 2 * MARGIN, a.height + 2 * MARGIN, 0xffffff)
      .setOrigin(0, 0)
      .setBlendMode(Phaser.BlendModes.MULTIPLY)
      .setDepth(DEPTH.nightOverlay)
      .setVisible(false);
    this.beam = scene.add.image(0, 0, TEXTURE_KEYS.glow).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.lights).setScale(3).setVisible(false);
    ensureCloudTexture(scene);
  }

  /** Current tint colour (for the dev checks). */
  get tint(): number {
    return this.overlay.visible ? this.overlay.fillColor : 0xffffff;
  }

  get lampLevel(): number {
    return this.lamp;
  }

  update(deltaMs: number, minuteOfDay: number, weather: WeatherDef, lowQuality: boolean): void {
    const area = this.area();
    if (!sameRect(area, this.overlayArea)) {
      this.overlayArea = { ...area };
      this.overlay.setPosition(area.x - MARGIN, area.y - MARGIN).setSize(area.width + 2 * MARGIN, area.height + 2 * MARGIN);
    }
    const key = `${Math.floor(minuteOfDay)}|${weather.id}`;
    if (key !== this.lightKey) {
      this.lightKey = key;
      const light = dayLight(minuteOfDay, weather.visual.tint);
      this.lamp = light.lamp;
      this.overlay.setFillStyle(light.tint).setVisible(light.tint !== 0xffffff);
      this.setClouds(lowQuality ? Math.ceil(weather.visual.cloudShadows / 2) : weather.visual.cloudShadows);
    }
    for (const l of this.lamps) l.glow.setAlpha(l.flicker.value * this.lamp);

    const top = this.lamp > 0.5 ? this.lighthouse() : null;
    if (top) {
      this.beamPhase += deltaMs / 1000;
      this.beam
        .setPosition(top.x, top.y)
        .setVisible(true)
        .setAlpha((this.lamp - 0.5) * 2 * (0.65 + 0.3 * Math.sin(this.beamPhase * 2.2)));
    } else {
      this.beam.setVisible(false);
    }

    // Clouds drift east, fixed to the world; one that leaves the effects area (well off screen)
    // comes back in on the other side, on either axis, so they stay with the view anywhere.
    for (const c of this.clouds) {
      c.x += (deltaMs / 1000) * 6;
      const w = c.img.displayWidth;
      const h = c.img.displayHeight;
      c.x = area.x - w / 2 + mod(c.x - (area.x - w / 2), area.width + w);
      c.y = area.y - h / 2 + mod(c.y - (area.y - h / 2), area.height + h);
      c.img.setPosition(Math.round(c.x / 2) * 2, Math.round(c.y / 2) * 2);
    }
  }

  private setClouds(count: number): void {
    while (this.clouds.length > count) this.clouds.pop()?.img.destroy();
    while (this.clouds.length < count) {
      const i = this.clouds.length;
      const area = this.area();
      const x = area.x + ((i * 0.37 + 0.1) % 1) * area.width;
      const y = area.y + ((i * 0.53 + 0.2) % 1) * area.height;
      // Scale 2: one art pixel per 2 x 2 px block, like the ground (nearest filtering keeps it crisp).
      const img = this.scene.add.image(x, y, CLOUD_KEY(i % CLOUD_SHAPES)).setScale(2).setAlpha(0.16).setDepth(DEPTH.nightOverlay - 1);
      this.clouds.push({ img, x, y });
    }
  }
}

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

/** The cloud shadow shapes (pixel art, P13.7), drawn once. */
function ensureCloudTexture(scene: Phaser.Scene): void {
  for (let i = 0; i < CLOUD_SHAPES; i++) {
    const key = CLOUD_KEY(i);
    if (scene.textures.exists(key)) continue;
    const grid = buildCloudShadow(i + 1);
    const canvas = scene.textures.createCanvas(key, grid.width, grid.height);
    if (!canvas) return;
    grid.paint(canvas.getContext());
    canvas.refresh();
  }
}
