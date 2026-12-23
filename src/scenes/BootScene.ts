import Phaser from 'phaser';
import { originOf, TEXTURE_KEYS } from '../assets/textures';
import { reportError } from '../core/errors';
import type { GameServices } from '../core/services';
import { getLanguage, t } from '../i18n';
import { gameSettings } from '../settings/Settings';
import { FullscreenButton, FULLSCREEN_BUTTON_SIZE } from '../ui/FullscreenButton';
import { FILL, WOOD } from '../ui/uiTheme';
import { REGISTRY_KEYS, SCENE_KEYS } from './keys';
import { addTaglineText, addTitleText, drawDuskBackdrop, LAND, NIGHT, TITLE_FONT as FONT, TITLE_SEED, titleMetrics } from './titleBackdrop';

/**
 * Title screen (P15). Creates the game textures, then shows a dusk scene of the harbor built from
 * the game's own pixel art: banded sky, stars, a setting sun and its glitter on the sea, the
 * restored lighthouse with a sweeping beam, a rocking sailboat and passing gulls. A tap, a click,
 * Enter or Space starts the game (not on the TR / EN switch). Everything is drawn at a whole
 * pixel unit and rebuilt on resize, so it stays crisp in any window and in portrait.
 */

export class BootScene extends Phaser.Scene {
  private started = false;
  private faded = false;
  private ready = false;
  private hint?: Phaser.GameObjects.Text;
  private langButtons: Phaser.GameObjects.Container[] = [];
  private langPress = false;
  private fsButton?: FullscreenButton;
  private services?: GameServices;

  constructor() {
    super({ key: SCENE_KEYS.boot });
  }

  create(): void {
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      reportError(new Error(`failed to load ${file.key}`), 'asset loading');
    });

    // The textures were made by the splash (SplashScene), which reported the loading progress.
    const services = this.registry.get(REGISTRY_KEYS.services) as GameServices | undefined;
    this.services = services;

    this.build();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.build, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.build, this);
      this.fsButton?.destroy();
    });

    // Ready to be shown: loaded() goes out once (it resolves even without a Player, so the game is
    // never blocked). The title waits for it before it takes a tap; gameplay starts in the harbor.
    const ready = services ? services.platform.loaded() : Promise.resolve();
    void ready.then(() => {
      if (!this.sys.isActive() && this.sys.settings.status !== Phaser.Scenes.PAUSED) return;
      this.ready = true;
      this.hint?.setText(t('Başlamak için dokun ya da tıkla'));
      // A tap anywhere starts, except on the language switch.
      // The language buttons rebuild the screen on press, so the release of that same press
      // finds new objects under it: a flag set on press, not the objects, tells it apart.
      this.input.on(Phaser.Input.Events.POINTER_UP, () => {
        if (this.langPress) {
          this.langPress = false;
          return;
        }
        this.start();
      });
      this.input.keyboard?.once('keydown-ENTER', () => this.start());
      this.input.keyboard?.once('keydown-SPACE', () => this.start());
    });
  }

  /** Draws the whole screen for the current size (first time and after every resize). */
  private build(): void {
    this.tweens.killAll();
    this.time.removeAllEvents();
    this.fsButton?.destroy();
    this.children.removeAll(true);
    this.langButtons = [];

    const W = this.scale.width;
    const H = this.scale.height;
    // Sky, stars, sun and sea, shared with the splash (titleBackdrop.ts): the same seed puts the
    // stars where the splash had them.
    const rnd = new Phaser.Math.RandomDataGenerator([TITLE_SEED]);
    const { g, u, horizon } = drawDuskBackdrop(this, W, H, rnd);

    // A dark headland on the right with the restored lighthouse on it.
    const landW = Math.round(Math.max(W * 0.34, 110 * u));
    const landTop = horizon - 10 * u;
    g.fillStyle(LAND);
    g.fillRect(W - landW, landTop, landW, horizon - landTop + 3 * u);
    g.fillTriangle(W - landW - 26 * u, horizon + 3 * u, W - landW, landTop, W - landW, horizon + 3 * u);
    const lhKey = TEXTURE_KEYS.lighthouse(true);
    const lhX = W - Math.round(landW * 0.45);
    const lo = originOf(lhKey);
    // Whole-pixel scale that keeps the tower under about 45 % of the sky.
    const lhH = this.textures.get(lhKey).getSourceImage().height;
    const lhScale = Math.max(1, Math.min(u, Math.round((horizon * 0.5) / lhH)));
    const lhBase = landTop + 4 * lhScale;
    const tower = this.add.image(lhX, lhBase, lhKey).setOrigin(lo.x, lo.y).setScale(lhScale).setTint(0xc9b6c4);
    // Its beam: a soft wedge from the lantern (just under the tower's top) that sweeps and fades.
    const lampY = Math.round(lhBase - tower.displayHeight * lo.y + 16 * lhScale);
    const beam = this.add.graphics({ x: lhX, y: lampY });
    beam.fillStyle(0xfff0c2, 0.16).fillTriangle(0, 0, -W * 0.9, -40 * u, -W * 0.9, 30 * u);
    beam.fillStyle(0xfff0c2, 0.26).fillTriangle(0, 0, -W * 0.5, -12 * u, -W * 0.5, 10 * u);
    beam.setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: beam, scaleX: { from: 1, to: -1 }, duration: 5200, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    this.tweens.add({ targets: beam, alpha: { from: 0.4, to: 1 }, duration: 2600, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    this.add.circle(lhX, lampY, 3 * lhScale, 0xfff0c2).setBlendMode(Phaser.BlendModes.ADD);

    // A sailboat rocking on the swell, drifting very slowly.
    const boatKey = TEXTURE_KEYS.boatSailRed;
    const bo = originOf(boatKey);
    const boatY = horizon + Math.round((H - horizon) * 0.35);
    const boat = this.add.image(Math.round(W * 0.16), boatY, boatKey).setOrigin(bo.x, bo.y).setScale(u).setTint(0xd8c0b8);
    this.tweens.add({ targets: boat, y: boatY - u, angle: { from: -2, to: 2 }, duration: 1600, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    this.tweens.add({ targets: boat, x: Math.round(W * 0.22), duration: 30000, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });

    // Gulls crossing the sky now and then.
    this.time.addEvent({ delay: 2600, loop: true, startAt: 2000, callback: () => this.gull(W, horizon, u, rnd) });

    // Title, tagline and the start hint, centred in the upper part of the sky.
    const cx = Math.round(W / 2);
    const { size: titleSize, y: titleY } = titleMetrics(W, horizon, u);
    const title = addTitleText(this, cx, titleY, titleSize);
    this.tweens.add({ targets: title, y: titleY - 2, duration: 2400, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    addTaglineText(this, cx, titleY + Math.round(titleSize * 0.85), titleSize, t('Unutulmuş limanı yeniden canlandır'));

    // The start hint on a small wooden plaque that breathes.
    const hintY = Math.round(H - Math.max(56, (H - horizon) * 0.32));
    const hintSize = Math.max(15, Math.min(22, Math.round(titleSize * 0.36)));
    this.hint = this.add
      .text(0, 0, this.ready ? t('Başlamak için dokun ya da tıkla') : t('Yükleniyor…'), { fontFamily: FONT, fontSize: `${hintSize}px`, color: '#f6e8c6' })
      .setOrigin(0.5);
    const measure = this.add.text(0, 0, t('Başlamak için dokun ya da tıkla'), { fontFamily: FONT, fontSize: `${hintSize}px` });
    const plateW = Math.min(W - 24, Math.max(measure.width, this.hint.width) + 48);
    measure.destroy();
    const plateH = hintSize + 22;
    const plate = this.add.graphics();
    plate.fillStyle(WOOD.outline).fillRect(-plateW / 2 - 3, -plateH / 2 - 3, plateW + 6, plateH + 6);
    plate.fillStyle(WOOD.mid).fillRect(-plateW / 2, -plateH / 2, plateW, plateH);
    plate.fillStyle(WOOD.light).fillRect(-plateW / 2, -plateH / 2, plateW, 3);
    plate.fillStyle(WOOD.dark).fillRect(-plateW / 2, plateH / 2 - 3, plateW, 3);
    for (const x of [-plateW / 2 + 6, plateW / 2 - 10]) plate.fillStyle(WOOD.rivet).fillRect(x, -2, 4, 4);
    const sign = this.add.container(cx, hintY, [plate, this.hint]);
    this.tweens.add({ targets: sign, scale: 1.05, duration: 900, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });

    // Language switch (top right): TR / EN, kept in the settings like the journal's switch.
    const lang = getLanguage();
    const bw = 44;
    const bh = 30;
    (['tr', 'en'] as const).forEach((code, i) => {
      const x = W - 12 - bw / 2 - (1 - i) * (bw + 6);
      const y = 12 + bh / 2;
      const active = code === lang;
      const bg = this.add
        .rectangle(0, 0, bw, bh, active ? FILL.armed : WOOD.mid)
        .setStrokeStyle(2, WOOD.outline)
        .setInteractive({ useHandCursor: true });
      const label = this.add.text(0, 0, code.toUpperCase(), { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: active ? '#fff4d6' : '#d2bd92' }).setOrigin(0.5);
      const btn = this.add.container(x, y, [bg, label]);
      bg.on(Phaser.Input.Events.POINTER_DOWN, (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
        e.stopPropagation();
        this.langPress = true;
        if (getLanguage() === code) return;
        gameSettings().set({ lang: code });
        this.build();
      });
      this.langButtons.push(btn);
    });

    // Fullscreen on and off, left of the language switch (on iPhone: the home-screen tip; hidden
    // where neither is possible). Its press
    // sets the same flag as the language buttons, so the tap does not also start the game.
    const fullscreen = this.services?.fullscreen;
    if (fullscreen) {
      this.fsButton = new FullscreenButton(this, fullscreen, 10, () => {
        this.langPress = true;
      });
      this.fsButton.place(W - 12 - 2 * (bw + 6), 12 + bh / 2 - FULLSCREEN_BUTTON_SIZE / 2, true);
    }

    // Small print at the bottom.
    this.add
      .text(cx, H - 10, '© LAST HARBOR', { fontFamily: FONT, fontSize: '11px', color: '#8fa3b5' })
      .setOrigin(0.5, 1)
      .setAlpha(0.7);

    // Fade in from black once. A rectangle, not the camera fade: in Phaser 4.2 a finished
    // camera fadeIn kept dimming the scene (seen in the browser).
    if (!this.faded) {
      this.faded = true;
      const cover = this.add.rectangle(0, 0, W, H, NIGHT).setOrigin(0).setDepth(1000);
      this.tweens.add({ targets: cover, alpha: 0, duration: 500, onComplete: () => cover.destroy() });
    }
  }

  /** One gull flying across the sky, flapping. */
  private gull(W: number, horizon: number, u: number, rnd: Phaser.Math.RandomDataGenerator): void {
    const leftToRight = rnd.frac() < 0.5;
    const y = rnd.between(Math.round(horizon * 0.25), Math.round(horizon * 0.8));
    const key0 = TEXTURE_KEYS.gull(0);
    const o = originOf(key0);
    const bird = this.add.image(leftToRight ? -20 : W + 20, y, key0).setOrigin(o.x, o.y).setScale(u).setFlipX(!leftToRight).setTint(0x2a2236);
    let frame: 0 | 1 = 0;
    const flap = this.time.addEvent({ delay: 220, loop: true, callback: () => bird.setTexture(TEXTURE_KEYS.gull((frame = frame === 0 ? 1 : 0))) });
    this.tweens.add({
      targets: bird,
      x: leftToRight ? W + 20 : -20,
      y: y + rnd.between(-20, 20),
      duration: rnd.between(7000, 11000),
      onComplete: () => {
        flap.remove();
        bird.destroy();
      },
    });
  }

  private start(): void {
    if (this.started || !this.ready) return;
    this.started = true;
    // Phones and tablets go fullscreen with this tap, the first time (core/fullscreen.ts).
    this.services?.fullscreen?.enterOnStart();
    this.scale.off(Phaser.Scale.Events.RESIZE, this.build, this);
    const cover = this.add.rectangle(0, 0, this.scale.width, this.scale.height, NIGHT).setOrigin(0).setDepth(1000).setAlpha(0);
    this.tweens.add({ targets: cover, alpha: 1, duration: 300, onComplete: () => this.scene.start(SCENE_KEYS.harbor) });
  }
}
