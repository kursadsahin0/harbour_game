import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../assets/textures';
import type { DecorItem, DecorKind } from '../data/harborLayout';
import { tileCentre } from '../render/iso';
import { DEPTH } from '../render/lighting';
import { placeOnTile, shadowOnTile } from './place';

interface DecorSpec {
  readonly key: string;
  readonly shadow: string | null;
  readonly float?: boolean;
  readonly glow?: boolean;
}

const SPECS: Record<DecorKind, DecorSpec> = {
  shed: { key: TEXTURE_KEYS.shed, shadow: TEXTURE_KEYS.shadowLarge },
  stall: { key: TEXTURE_KEYS.stall, shadow: TEXTURE_KEYS.shadowMedium },
  barrel: { key: TEXTURE_KEYS.barrel, shadow: TEXTURE_KEYS.shadowSmall },
  crate: { key: TEXTURE_KEYS.crate, shadow: TEXTURE_KEYS.shadowSmall },
  fishCrate: { key: TEXTURE_KEYS.fishCrate, shadow: TEXTURE_KEYS.shadowSmall },
  net: { key: TEXTURE_KEYS.net, shadow: TEXTURE_KEYS.shadowSmall },
  coil: { key: TEXTURE_KEYS.coil, shadow: TEXTURE_KEYS.shadowSmall },
  lamp: { key: TEXTURE_KEYS.lamp, shadow: TEXTURE_KEYS.shadowSmall, glow: true },
  buoy: { key: TEXTURE_KEYS.buoy, shadow: null, float: true },
  rockLarge: { key: TEXTURE_KEYS.rockLarge, shadow: TEXTURE_KEYS.shadowLarge },
  rockSmall: { key: TEXTURE_KEYS.rockSmall, shadow: TEXTURE_KEYS.shadowSmall },
  dockBoard: { key: TEXTURE_KEYS.dockBoard, shadow: TEXTURE_KEYS.shadowSmall },
  boatSmallRed: { key: TEXTURE_KEYS.boatSmallRed, shadow: TEXTURE_KEYS.shadowMedium },
  boatSmallBlue: { key: TEXTURE_KEYS.boatSmallBlue, shadow: TEXTURE_KEYS.shadowMedium },
  boatSailRed: { key: TEXTURE_KEYS.boatSailRed, shadow: TEXTURE_KEYS.shadowLarge },
  boatSailGreen: { key: TEXTURE_KEYS.boatSailGreen, shadow: TEXTURE_KEYS.shadowLarge },
};

/**
 * Places a decorative prop on its tile, with a contact shadow where it stands on
 * the ground. Buoys bob; lamps get a warm additive glow that flickers.
 * Decor has no gameplay yet.
 */
/** A lamp's glow and its flicker (0.55–0.95); the day/night layer scales it by the light level. */
export interface LampLight {
  readonly glow: Phaser.GameObjects.Image;
  readonly flicker: { value: number };
}

export function placeDecor(scene: Phaser.Scene, item: DecorItem, lamps?: LampLight[]): Phaser.GameObjects.Image {
  const spec = SPECS[item.kind];
  const tile = { tx: item.tx, ty: item.ty };

  if (spec.shadow) {
    shadowOnTile(scene, spec.shadow, tile);
  }
  const sprite = placeOnTile(scene, spec.key, tile, 0, 1);

  if (spec.float) {
    scene.tweens.add({ targets: sprite, y: sprite.y + 1, duration: 1600, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
  }

  if (spec.glow) {
    // The lantern sits about 12 px above the lamp post's base.
    const c = tileCentre(item.tx, item.ty);
    addLampGlow(scene, c.x, c.y - 12, lamps, sprite.depth + 1);
  }
  return sprite;
}

/**
 * A lamp's warm additive glow at (x, y) with its flicker. With `lamps`, it sits above the day/night
 * tint (DEPTH.lights) and the day/night layer sets its strength by the light level; without, it
 * flickers on its own at `ownDepth`. Shared by the harbor's lamps and the ports' (P13.7).
 */
export function addLampGlow(scene: Phaser.Scene, x: number, y: number, lamps: LampLight[] | undefined, ownDepth: number = DEPTH.lights): void {
  const glow = scene.add
    .image(x, y, TEXTURE_KEYS.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setAlpha(0.8)
    .setDepth(lamps ? DEPTH.lights : ownDepth);
  const flicker = { value: 0.8 };
  scene.tweens.add({
    targets: flicker,
    value: { from: 0.55, to: 0.95 },
    duration: 900,
    ease: 'Sine.easeInOut',
    yoyo: true,
    repeat: -1,
    onUpdate: lamps ? undefined : () => glow.setAlpha(flicker.value),
  });
  lamps?.push({ glow, flicker });
}
