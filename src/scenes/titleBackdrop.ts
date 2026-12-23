import Phaser from 'phaser';

/**
 * The dusk harbor drawn behind the title (BootScene) and the splash (SplashScene), so the splash
 * opens on the same sky, stars, sun and sea as the title that follows it. Pixel-art style:
 * stepped bands instead of gradients, everything at a whole pixel unit.
 */

/** Sky bands from the top down (dusk), then the sea bands from the horizon down. */
export const SKY = [0x141a33, 0x1c2242, 0x2a2a4f, 0x3f3157, 0x5c3a5a, 0x84475a, 0xb05a55, 0xd57a4f, 0xeca055] as const;
export const SEA = [0x2b4a5c, 0x234152, 0x1d3747, 0x172e3d, 0x112433] as const;
export const SUN = 0xffd27a;
export const SUN_CORE = 0xfff0c2;
export const GLITTER = [0xffd27a, 0xf3a85c, 0xfff0c2] as const;
export const LAND = 0x1a1424;
export const TITLE_FONT = '"Trebuchet MS", system-ui, sans-serif';
/** Both screens fade from and to this colour, so the cut between them is seamless. */
export const NIGHT = 0x080812;
/** Seed of the title's random details: the same seed puts the stars in the same places. */
export const TITLE_SEED = 'last-harbor-title';

export interface Backdrop {
  /** The graphics the bands and sun are drawn into (more can be drawn into it, under the rest). */
  readonly g: Phaser.GameObjects.Graphics;
  /** Screen pixels per art pixel (designed for about 320 x 200). */
  readonly u: number;
  readonly horizon: number;
  readonly sunX: number;
  readonly sunR: number;
}

/** The art pixel size and horizon for a screen of this size. */
export function backdropMetrics(W: number, H: number): { u: number; horizon: number } {
  return { u: Math.max(1, Math.floor(Math.min(W / 320, H / 200))), horizon: Math.round(H * (H > W ? 0.5 : 0.6)) };
}

/** Draws sky, twinkling stars, the setting sun, the sea and the sun's glitter on it. */
export function drawDuskBackdrop(scene: Phaser.Scene, W: number, H: number, rnd: Phaser.Math.RandomDataGenerator): Backdrop {
  const { u, horizon } = backdropMetrics(W, H);

  // Sky: stepped bands, the pixel-art way (no smooth gradient).
  const g = scene.add.graphics();
  const skyBand = Math.ceil(horizon / SKY.length);
  SKY.forEach((c, i) => g.fillStyle(c).fillRect(0, i * skyBand, W, skyBand + 1));

  // Stars in the upper sky, each twinkling at its own pace.
  const stars = Math.round((W * horizon) / 9000);
  for (let i = 0; i < stars; i++) {
    const y = rnd.between(0, Math.round(horizon * 0.45));
    const s = scene.add.rectangle(rnd.between(0, W), y, u, u, 0xf5e9cc).setOrigin(0).setAlpha(rnd.realInRange(0.3, 0.9));
    scene.tweens.add({ targets: s, alpha: 0.1, duration: rnd.between(900, 2600), yoyo: true, repeat: -1, delay: rnd.between(0, 2000) });
  }

  // The setting sun, half under the horizon, with dark bands across it.
  const sunX = Math.round(W * 0.34);
  const sunR = 18 * u;
  g.fillStyle(SUN).fillCircle(sunX, horizon, sunR);
  g.fillStyle(SUN_CORE).fillCircle(sunX, horizon, sunR - 4 * u);
  for (let k = 1; k <= 3; k++) g.fillStyle(SKY[SKY.length - 1 - k]).fillRect(sunX - sunR, horizon - k * 5 * u, sunR * 2, u);

  // Sea bands, darker towards the viewer.
  const seaBand = Math.ceil((H - horizon) / SEA.length);
  SEA.forEach((c, i) => g.fillStyle(c).fillRect(0, horizon + i * seaBand, W, seaBand + 1));
  g.fillStyle(0xf3a85c, 0.6).fillRect(0, horizon, W, u);

  // The sun's glitter on the water: short dashes that come and go under the sun.
  for (let i = 0; i < 26; i++) {
    const depth = rnd.realInRange(0, 1);
    const y = horizon + 2 * u + Math.round(depth * (H - horizon) * 0.7);
    const spread = sunR * (0.6 + depth * 1.6);
    const len = Math.round((3 + depth * 9) * u);
    const d = scene.add
      .rectangle(sunX + rnd.realInRange(-spread, spread), y, len, u, rnd.pick([...GLITTER]))
      .setOrigin(0.5, 0)
      .setAlpha(0);
    scene.tweens.add({ targets: d, alpha: rnd.realInRange(0.5, 0.95), duration: rnd.between(500, 1300), yoyo: true, repeat: -1, delay: rnd.between(0, 1800) });
  }

  return { g, u, horizon, sunX, sunR };
}

/** Font size and y of the "LAST HARBOR" title, the same on both screens. */
export function titleMetrics(W: number, horizon: number, u: number): { size: number; y: number } {
  return { size: Math.max(30, Math.min(26 * u, Math.round(W / 8.5))), y: Math.round(horizon * 0.36) };
}

/** Adds the "LAST HARBOR" title text (cream with a dark outline and a hard shadow). */
export function addTitleText(scene: Phaser.Scene, x: number, y: number, size: number): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, 'LAST HARBOR', {
      fontFamily: TITLE_FONT,
      fontSize: `${size}px`,
      fontStyle: 'bold',
      color: '#f6e8c6',
      stroke: '#24140a',
      strokeThickness: Math.max(4, Math.round(size / 9)),
      shadow: { offsetX: 0, offsetY: Math.max(3, Math.round(size / 12)), color: '#0b0a18', blur: 0, fill: true, stroke: true },
    })
    .setOrigin(0.5)
    .setLetterSpacing(Math.round(size / 10));
}

/** Adds the small line under the title (warm gold, outlined). */
export function addTaglineText(scene: Phaser.Scene, x: number, y: number, titleSize: number, text: string): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, text, {
      fontFamily: TITLE_FONT,
      fontSize: `${Math.max(13, Math.round(titleSize * 0.3))}px`,
      color: '#f3c98a',
      stroke: '#24140a',
      strokeThickness: 3,
    })
    .setOrigin(0.5);
}
