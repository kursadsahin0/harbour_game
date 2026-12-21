import Phaser from 'phaser';
import { originOf, TEXTURE_KEYS } from '../assets/textures';
import { deckTiles, isDeckTileWith, PIER_EXTENSION_RECTS, rectTiles } from '../data/harborLayout';
import { tileCentre, type TilePoint } from '../render/iso';
import { placeFlatTile } from './place';

/** Pilings hang below the front edge of the deck, standing in the water. */
const PILE_DROP = 18;
const EDGE_INSET = 8;

/**
 * Wooden pier: plank deck tiles plus pilings on the exposed front edges. The deck tiles come
 * from the layout; this class only draws them. Pier extensions (GDD 19.1) are added as they
 * are built, and the end of the old deck loses its pilings where the new deck joins it.
 */
export class Pier {
  private extensions = 0;
  private readonly piles = new Map<string, Phaser.GameObjects.Image>();

  constructor(private readonly scene: Phaser.Scene) {
    for (const tile of deckTiles()) {
      this.addTile(tile);
    }
  }

  get extensionCount(): number {
    return this.extensions;
  }

  /** Draws extensions up to `count` (they are never removed). Returns the newly added tiles. */
  setExtensions(count: number): TilePoint[] {
    const added: TilePoint[] = [];
    while (this.extensions < Math.min(count, PIER_EXTENSION_RECTS.length)) {
      const rect = PIER_EXTENSION_RECTS[this.extensions];
      this.extensions++;
      for (const tile of rectTiles(rect)) {
        this.addTile(tile);
        added.push(tile);
      }
      // Pilings on edges that are no longer exposed go away.
      for (const [key, pile] of this.piles) {
        const [tx, ty, side] = key.split(',');
        const x = Number(tx);
        const y = Number(ty);
        const covered = side === 'L' ? this.isDeck(x, y + 1) : this.isDeck(x + 1, y);
        if (covered) {
          pile.destroy();
          this.piles.delete(key);
        }
      }
    }
    return added;
  }

  private isDeck(tx: number, ty: number): boolean {
    return isDeckTileWith(this.extensions, tx, ty);
  }

  private addTile(tile: TilePoint): void {
    // Sorted by its top corner, so the player's feet never sink under the next plank.
    placeFlatTile(this.scene, TEXTURE_KEYS.deck, tile);
    const c = tileCentre(tile.tx, tile.ty);
    const exposedLeft = !this.isDeck(tile.tx, tile.ty + 1);
    const exposedRight = !this.isDeck(tile.tx + 1, tile.ty);
    // Every other tile gets a piling per exposed edge, so the pier is not overcrowded.
    if (exposedLeft && (tile.tx + tile.ty) % 2 === 0) {
      this.piles.set(`${tile.tx},${tile.ty},L`, addPile(this.scene, c.x - EDGE_INSET, c.y + PILE_DROP));
    }
    if (exposedRight && (tile.tx + tile.ty) % 2 === 1) {
      this.piles.set(`${tile.tx},${tile.ty},R`, addPile(this.scene, c.x + EDGE_INSET, c.y + PILE_DROP));
    }
  }
}

function addPile(scene: Phaser.Scene, x: number, baseY: number): Phaser.GameObjects.Image {
  const origin = originOf(TEXTURE_KEYS.pile);
  return scene.add.image(x, baseY, TEXTURE_KEYS.pile).setOrigin(origin.x, origin.y).setDepth(baseY);
}
