import Phaser from 'phaser';
import { originOf } from '../assets/textures';
import { flatTileDepth, tileCentre, type TilePoint } from '../render/iso';
import { contactShadowCentre, DEPTH } from '../render/lighting';

/**
 * Puts a sprite on a tile. Its anchor sits on the tile centre (plus `dy`), and its
 * depth follows that base line, so objects further down the screen draw in front.
 */
export function placeOnTile(
  scene: Phaser.Scene,
  key: string,
  tile: TilePoint,
  dy = 0,
  depthBias = 1,
): Phaser.GameObjects.Image {
  const c = tileCentre(tile.tx, tile.ty);
  const origin = originOf(key);
  return scene.add
    .image(c.x, c.y + dy, key)
    .setOrigin(origin.x, origin.y)
    .setDepth(c.y + dy + depthBias);
}

/** A flat tile (deck) on its tile, sorted by its top corner (see flatTileDepth). */
export function placeFlatTile(scene: Phaser.Scene, key: string, tile: TilePoint): Phaser.GameObjects.Image {
  const c = tileCentre(tile.tx, tile.ty);
  const origin = originOf(key);
  return scene.add.image(c.x, c.y, key).setOrigin(origin.x, origin.y).setDepth(flatTileDepth(tile));
}

/** Soft contact shadow under an object on a tile, just above the ground it sits on. */
export function shadowOnTile(scene: Phaser.Scene, key: string, tile: TilePoint): void {
  const c = tileCentre(tile.tx, tile.ty);
  const s = contactShadowCentre(c);
  scene.add.image(s.x, s.y, key).setDepth(Math.max(c.y + 0.2, DEPTH.flat + 1));
}
