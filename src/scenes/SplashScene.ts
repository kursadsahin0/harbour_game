import Phaser from 'phaser';
import { createHarborTextures, originOf, TEXTURE_KEYS } from '../assets/textures';
import type { GameServices } from '../core/services';
import { t } from '../i18n';
import { REGISTRY_KEYS, SCENE_KEYS } from './keys';
import { addTaglineText, addTitleText, drawDuskBackdrop, LAND, NIGHT, TITLE_SEED, titleMetrics } from './titleBackdrop';

/**
 * Splash screen: the first scene on boot, before the title (BootScene). It makes the game's
 * textures (and reports that progress to the platform's loading bar), then shows the title's own
 * dusk harbor, dimmed and calm (titleBackdrop.ts, same seed, so the stars sit where the title
 * has them): the restored lighthouse alone on a rock in the middle, its beam sweeping, with
 * "LAST HARBOR" and a short line exactly where the title puts its title and tagline. It fades
 * in, holds and fades out in about two seconds; the title then fades in from the same colour,
 * so the scene seems to wake up. A tap, a click, Enter or Space skips it. Rebuilt on resize.
 */

const FADE_IN = 500;
const HOLD = 1000;
const FADE_OUT = 500;
const SKIP_FADE = 200;
/** How much darker than the title the splash's harbor is. */
const DIM = 0.38;

export class SplashScene extends Phaser.Scene {
  /** 1 = covered by the night colour, 0 = clear. Tweened, and kept across a resize rebuild. */
  private readonly fade = { a: 1 };
  private cover?: Phaser.GameObjects.Rectangle;
  private leaving = false;

  constructor() {
    super({ key: SCENE_KEYS.splash });
  }

  init(): void {
    this.leaving = false;
    this.fade.a = 1;
  }

  create(): void {
    // P11: the platform's loading bar follows the real texture work (10–95 %); main.ts sent 0 and 10.
    const services = this.registry.get(REGISTRY_KEYS.services) as GameServices | undefined;
    createHarborTextures(this, (done) => services?.platform.reportLoading(10 + done * 85));

    this.cameras.main.setBackgroundColor(NIGHT);
    this.build();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.build, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.build, this));

    // Fade in, hold, fade out, then the title.
    this.tweens.add({ targets: this.fade, a: 0, duration: FADE_IN, ease: 'Sine.easeOut', onUpdate: () => this.applyFade() });
    this.time.delayedCall(FADE_IN + HOLD, () => this.leave(FADE_OUT));

    // Mouse and touch both arrive as pointer events; the keyboard skips as well.
    this.input.once(Phaser.Input.Events.POINTER_UP, () => this.leave(SKIP_FADE));
    this.input.keyboard?.once('keydown-ENTER', () => this.leave(SKIP_FADE));
    this.input.keyboard?.once('keydown-SPACE', () => this.leave(SKIP_FADE));
  }

  private applyFade(): void {
    this.cover?.setAlpha(this.fade.a);
  }

  /** Fades to the night colour (from wherever the fade-in is) and starts the title. Runs once. */
  private leave(duration: number): void {
    if (this.leaving) return;
    this.leaving = true;
    this.tweens.killTweensOf(this.fade);
    this.tweens.add({
      targets: this.fade,
      a: 1,
      duration: Math.round(duration * (1 - this.fade.a)),
      ease: 'Sine.easeIn',
      onUpdate: () => this.applyFade(),
      onComplete: () => this.scene.start(SCENE_KEYS.boot),
    });
  }

  /** Draws the whole screen for the current size (first time and after every resize). */
  private build(): void {
    // The looping tweens belong to the old objects; the fade tween (on a plain object) is kept.
    for (const child of this.children.list) this.tweens.killTweensOf(child);
    this.children.removeAll(true);

    const W = this.scale.width;
    const H = this.scale.height;
    const cx = Math.round(W / 2);
    const rnd = new Phaser.Math.RandomDataGenerator([TITLE_SEED]);
    const { g, u, horizon } = drawDuskBackdrop(this, W, H, rnd);
    const { size: titleSize, y: titleY } = titleMetrics(W, horizon, u);
    const tagY = titleY + Math.round(titleSize * 0.85);

    // The lighthouse alone on a small rock in the middle, as tall as the sky under the text allows.
    const lhKey = TEXTURE_KEYS.lighthouse(true);
    const lo = originOf(lhKey);
    const lhH = this.textures.get(lhKey).getSourceImage().height;
    const room = horizon - (tagY + Math.round(titleSize * 0.5) + 6 * u);
    const lhScale = Math.max(1, Math.min(u, Math.floor(room / lhH)));
    // The rock sits on the horizon; on a small screen, where the tower cannot shrink below one
    // pixel per art pixel, it moves out onto the water so the lantern stays clear of the line.
    const clearTop = tagY + Math.round(titleSize * 0.3) + 4 * u;
    const above = Math.round(lhH * lo.y * lhScale) - 2 * lhScale;
    const rockTop = Math.max(horizon - 3 * lhScale, clearTop + above);
    const rockW = Math.round(56 * lhScale);
    g.fillStyle(LAND);
    g.fillRect(cx - rockW / 2, rockTop, rockW, Math.max(horizon - rockTop, 0) + 6 * lhScale);
    g.fillRect(cx - rockW / 2 + 6 * lhScale, rockTop - 2 * lhScale, rockW - 12 * lhScale, 2 * lhScale);
    const lhBase = rockTop + 2 * lhScale;
    const tower = this.add.image(cx, lhBase, lhKey).setOrigin(lo.x, lo.y).setScale(lhScale).setTint(0xc9b6c4);

    // Dim the harbor (the lighthouse included) so the splash is calmer than the title.
    this.add.rectangle(0, 0, W, H, NIGHT, DIM).setOrigin(0);

    // Its beam sweeping both ways and the lamp, bright over the dimmed scene.
    const lampY = Math.round(lhBase - tower.displayHeight * lo.y + 16 * lhScale);
    const beam = this.add.graphics({ x: cx, y: lampY });
    beam.fillStyle(0xfff0c2, 0.14).fillTriangle(0, 0, -W * 0.7, -34 * u, -W * 0.7, 26 * u);
    beam.fillStyle(0xfff0c2, 0.24).fillTriangle(0, 0, -W * 0.4, -10 * u, -W * 0.4, 8 * u);
    beam.setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: beam, scaleX: { from: 1, to: -1 }, duration: 2600, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    const lamp = this.add.circle(cx, lampY, 3 * lhScale, 0xfff0c2).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: lamp, scale: { from: 0.8, to: 1.6 }, alpha: { from: 1, to: 0.6 }, duration: 900, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });

    // Title and line where the title screen puts its own, so they stay put across the cut.
    addTitleText(this, cx, titleY, titleSize);
    addTaglineText(this, cx, tagY, titleSize, t('Bir liman hikâyesi'));

    this.cover = this.add.rectangle(0, 0, W, H, NIGHT).setOrigin(0).setDepth(1000);
    this.applyFade();
  }
}
