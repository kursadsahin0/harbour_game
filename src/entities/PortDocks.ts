import Phaser from 'phaser';
import { originOf, TEXTURE_KEYS } from '../assets/textures';
import { DOCKS, type DockPoint, type DockProp } from '../data/world/ports';
import { PORT_LOOKS } from '../data/world/portLooks';
import { rectTiles } from '../data/harborLayout';
import { tileCentre, type TilePoint } from '../render/iso';
import { addLampGlow, type LampLight } from './Decor';
import { placeFlatTile, placeOnTile, shadowOnTile } from './place';

const PILE_DROP = 18;
const EDGE_INSET = 8;

/**
 * The docks of the other ports (P13.5): plank jetties at Sandpiper and Crowhead, Saltmere's stone
 * quay, with pilings on the edges over the water and a few props. Drawn once; the deck cells are
 * Dock terrain (ports.ts), so walking and the ground under them come from the shared systems. The
 * Last Harbor dock is the harbor pier, drawn by Pier.
 *
 * P13.7: each port has its own look (portLooks.ts): bleached planks at Sandpiper, tarred ones and
 * a rock beacon at Crowhead, and Saltmere's lamps glow at night. `lamps` collects the glows for the
 * day/night layer, the same way as the harbor's own lamps.
 */
export class PortDocks {
  constructor(scene: Phaser.Scene, lamps?: LampLight[]) {
    for (const dock of DOCKS) {
      if (dock.deck.length === 0) continue;
      const cells = new Set<string>();
      for (const r of dock.deck) for (const t of rectTiles(r)) cells.add(`${t.tx},${t.ty}`);
      const isDeck = (tx: number, ty: number): boolean => cells.has(`${tx},${ty}`);
      for (const r of dock.deck) for (const t of rectTiles(r)) drawTile(scene, dock, t, isDeck);
      for (const p of dock.props) drawProp(scene, p, lamps);
      for (const b of PORT_LOOKS[dock.id].beacons) {
        placeOnTile(scene, TEXTURE_KEYS.beacon, b);
        const c = tileCentre(b.tx, b.ty);
        addLampGlow(scene, c.x, c.y - 24, lamps);
      }
    }
  }
}

function drawTile(scene: Phaser.Scene, dock: DockPoint, tile: TilePoint, isDeck: (tx: number, ty: number) => boolean): void {
  const wood = PORT_LOOKS[dock.id].wood;
  // Two board patterns of the port's wood, chequered, so a jetty does not repeat one tile.
  const deck = wood === 'plank' ? TEXTURE_KEYS.deck : TEXTURE_KEYS.deckWood(wood, ((tile.tx * 7 + tile.ty * 3) & 1) as 0 | 1);
  placeFlatTile(scene, dock.style === 'stone' ? TEXTURE_KEYS.quay : deck, tile);
  if (dock.style === 'stone') return; // a quay wall stands on the sea bed: no pilings
  const c = tileCentre(tile.tx, tile.ty);
  if (!isDeck(tile.tx, tile.ty + 1) && (tile.tx + tile.ty) % 2 === 0) addPile(scene, c.x - EDGE_INSET, c.y + PILE_DROP);
  if (!isDeck(tile.tx + 1, tile.ty) && (tile.tx + tile.ty) % 2 === 1) addPile(scene, c.x + EDGE_INSET, c.y + PILE_DROP);
}

function addPile(scene: Phaser.Scene, x: number, baseY: number): void {
  const origin = originOf(TEXTURE_KEYS.pile);
  scene.add.image(x, baseY, TEXTURE_KEYS.pile).setOrigin(origin.x, origin.y).setDepth(baseY);
}

function drawProp(scene: Phaser.Scene, p: DockProp, lamps?: LampLight[]): void {
  const at = { tx: p.tx, ty: p.ty };
  switch (p.kind) {
    case 'warehouse':
      shadowOnTile(scene, TEXTURE_KEYS.shadowLarge, at);
      placeOnTile(scene, TEXTURE_KEYS.warehouse(2), at);
      break;
    case 'flag':
      placeOnTile(scene, TEXTURE_KEYS.portFlag, at);
      break;
    case 'bollard':
      placeOnTile(scene, TEXTURE_KEYS.bollard, at);
      break;
    case 'lamp': {
      placeOnTile(scene, TEXTURE_KEYS.lamp, at);
      // The lantern 12 px above the post's base, as for the harbor's lamps (Decor).
      const c = tileCentre(at.tx, at.ty);
      addLampGlow(scene, c.x, c.y - 12, lamps);
      break;
    }
    default:
      shadowOnTile(scene, TEXTURE_KEYS.shadowSmall, at);
      placeOnTile(scene, TEXTURE_KEYS[p.kind], at);
  }
}
