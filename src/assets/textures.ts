import Phaser from 'phaser';
import { spriteEntries, TEXTURE_KEYS } from './sprites/registry';
import { buildPlayerSheet, PLAYER_FRAME_NAMES, PLAYER_H, PLAYER_W } from './sprites/player';
import { buildSeaBase, GROUND_BLOCK } from './sprites/ground';
import { PALETTE } from './pixel/palette';
import { AMBIENT_FRAMES } from './sprites/ambient';

/** Where each sprite stands, as a fraction of its size. Used as the Phaser origin. */
const origins = new Map<string, { x: number; y: number }>();

export function originOf(key: string): { x: number; y: number } {
  return origins.get(key) ?? { x: 0.5, y: 0.5 };
}

/**
 * Turns the pixel art into Phaser canvas textures. Called once from SplashScene (the first scene).
 * Everything is generated in code (no image files), so swapping in hand-painted
 * PNGs later only changes this module.
 */
export function createHarborTextures(scene: Phaser.Scene, onProgress: (done: number) => void = () => {}): void {
  // Progress as a fraction of the textures made (P11: real loading progress for the platform).
  const sprites = spriteEntries();
  const total = 2 + 1 + sprites.length;
  let made = 0;
  const step = (): void => onProgress(++made / total);
  // The repeating sea (P13.2): one still texture since P13.3, its moving crests are stamped on
  // top by the ground layer. The land overlays are built per chunk in the harbor scene.
  step();
  const seaKey = TEXTURE_KEYS.sea(0);
  if (!scene.textures.exists(seaKey)) {
    const sea = buildSeaBase();
    const canvas = scene.textures.createCanvas(seaKey, sea.width, sea.height);
    if (!canvas) {
      throw new Error(`could not create texture '${seaKey}'`);
    }
    const ctx = canvas.getContext();
    const image = ctx.createImageData(sea.width, sea.height);
    image.data.set(sea.pixels);
    ctx.putImageData(image, 0, 0);
    canvas.refresh();
  }
  step();
  if (!scene.textures.exists(TEXTURE_KEYS.seaCrest)) {
    const canvas = scene.textures.createCanvas(TEXTURE_KEYS.seaCrest, GROUND_BLOCK, GROUND_BLOCK);
    if (!canvas) {
      throw new Error(`could not create texture '${TEXTURE_KEYS.seaCrest}'`);
    }
    const ctx = canvas.getContext();
    ctx.fillStyle = PALETTE.crest;
    ctx.fillRect(0, 0, GROUND_BLOCK, GROUND_BLOCK);
    canvas.refresh();
  }

  createPlayerTexture(scene);
  createAmbientAtlas(scene);
  step();

  for (const [key, build] of sprites) {
    step();
    const grid = build();
    origins.set(key, { x: grid.anchorX / grid.width, y: grid.anchorY / grid.height });
    if (scene.textures.exists(key)) {
      continue;
    }
    const canvas = scene.textures.createCanvas(key, grid.width, grid.height);
    if (!canvas) {
      throw new Error(`could not create texture '${key}'`);
    }
    grid.paint(canvas.getContext());
    canvas.refresh();
  }
}

export { TEXTURE_KEYS } from './sprites/registry';

/**
 * Packs the player frames into one texture and names each frame, so animations can
 * refer to frames by name ('down-0', 'side-1', ...). Pixel art stays crisp because
 * the game uses pixelArt rendering and integer zoom.
 */
export function createPlayerTexture(scene: Phaser.Scene): void {
  const key = TEXTURE_KEYS.player;
  if (scene.textures.exists(key)) {
    return;
  }
  const sheet = buildPlayerSheet();
  const canvas = scene.textures.createCanvas(key, sheet.width, sheet.height);
  if (!canvas) {
    throw new Error(`could not create texture '${key}'`);
  }
  sheet.paint(canvas.getContext());
  canvas.refresh();
  const texture = scene.textures.get(key);
  PLAYER_FRAME_NAMES.forEach((f, i) => {
    texture.add(f.name, 0, i * PLAYER_W, 0, PLAYER_W, PLAYER_H);
  });
}

/** Anchor (in texels) of each ambience atlas frame: where a frame's ground point lies. */
const ambientAnchors = new Map<string, { x: number; y: number }>();

export function ambientAnchor(frame: string): { x: number; y: number } {
  return ambientAnchors.get(frame) ?? { x: 0, y: 0 };
}

/**
 * Packs every ambience frame (P13.7) into one texture, side by side with a 1 px gap, and names
 * each frame, so the Blitters that stamp glints, rain, wakes, birds and ground details all draw
 * from a single texture.
 */
export function createAmbientAtlas(scene: Phaser.Scene): void {
  const key = TEXTURE_KEYS.ambient;
  const grids = AMBIENT_FRAMES.map((f) => ({ name: f.name, grid: f.build(), scale: f.scale ?? 2 }));
  for (const { name, grid, scale } of grids) ambientAnchors.set(name, { x: grid.anchorX * scale, y: grid.anchorY * scale });
  if (scene.textures.exists(key)) return;
  const width = grids.reduce((w, g) => w + g.grid.width * g.scale + 1, 0);
  const height = Math.max(...grids.map((g) => g.grid.height * g.scale));
  const canvas = scene.textures.createCanvas(key, width, height);
  if (!canvas) throw new Error(`could not create texture '${key}'`);
  const ctx = canvas.getContext();
  let x = 0;
  const placed: Array<{ name: string; x: number; w: number; h: number }> = [];
  for (const { name, grid, scale } of grids) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(scale, scale); // whole-pixel rectangles stay crisp at an integer scale
    grid.paint(ctx);
    ctx.restore();
    placed.push({ name, x, w: grid.width * scale, h: grid.height * scale });
    x += grid.width * scale + 1;
  }
  canvas.refresh();
  const texture = scene.textures.get(key);
  for (const p of placed) texture.add(p.name, 0, p.x, 0, p.w, p.h);
}
