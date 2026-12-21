import Phaser from 'phaser';
import { originOf, TEXTURE_KEYS } from '../assets/textures';
import { NPC_ORDER, npcPositionAt, type NpcId } from '../data/ext/npcs';
import type { Expansion } from '../systems/ext/Expansion';
import { toScreen } from '../render/iso';
import { DEPTH } from '../render/lighting';

/**
 * The townsfolk of GDD 21 §21.5, walking their daily routines (data/ext/npcs.ts). Visual only:
 * where they are comes from the routine and the clock; the one being talked to stands still.
 * A "!" or "?" floats over someone with a quest to offer or to hand in.
 */
export class TownNpcs {
  private readonly sprites = new Map<NpcId, Phaser.GameObjects.Image>();
  private readonly marks = new Map<NpcId, Phaser.GameObjects.Image>();
  private readonly at = new Map<NpcId, { tx: number; ty: number }>();
  private readonly lastX = new Map<NpcId, number>();
  private frozen: NpcId | null = null;
  private frameMs = 0;
  private frame: 0 | 1 = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly ext: Expansion,
  ) {
    for (const id of NPC_ORDER) {
      if (id === 'tobias') continue;
      const key = TEXTURE_KEYS.villager(id, 0);
      const o = originOf(key);
      this.sprites.set(id, scene.add.image(0, 0, key).setOrigin(o.x, o.y));
      const m = originOf(TEXTURE_KEYS.questMark('offer'));
      this.marks.set(id, scene.add.image(0, 0, TEXTURE_KEYS.questMark('offer')).setOrigin(m.x, m.y).setDepth(DEPTH.flyingAbove - 2).setVisible(false));
    }
  }

  /** Where each townsperson stands now (tile space). */
  positions(): ReadonlyMap<NpcId, { tx: number; ty: number }> {
    return this.at;
  }

  /** Keeps one person still while the player talks to them (null releases). */
  freeze(id: NpcId | null): void {
    this.frozen = id;
  }

  update(minuteOfDay: number, dtMs: number): void {
    this.frameMs += dtMs;
    if (this.frameMs > 220) {
      this.frameMs = 0;
      this.frame = this.frame === 0 ? 1 : 0;
    }
    for (const [id, sprite] of this.sprites) {
      let p = this.at.get(id);
      let walking = false;
      if (this.frozen !== id || !p) {
        const r = npcPositionAt(id, minuteOfDay);
        p = { tx: r.tx, ty: r.ty };
        walking = r.walking;
        this.at.set(id, p);
      }
      const s = toScreen(p.tx, p.ty);
      const key = TEXTURE_KEYS.villager(id, this.frozen === id ? 2 : walking ? this.frame : 0);
      if (sprite.texture.key !== key) sprite.setTexture(key);
      // Face the way they walk (screen left or right); keep the last facing while standing.
      const prevX = this.lastX.get(id);
      if (prevX !== undefined && Math.abs(s.x - prevX) > 0.05) sprite.setFlipX(s.x < prevX);
      this.lastX.set(id, s.x);
      sprite.setPosition(Math.round(s.x), Math.round(s.y)).setDepth(s.y + 0.6);
      const step = this.ext.currentStepOf(id);
      const state = step ? this.ext.questState(step.id) : 'locked';
      const mark = this.marks.get(id);
      if (!mark) continue;
      const show = state === 'available' || state === 'ready' || !this.ext.hasFlag(`met:${id}`);
      if (show) {
        mark.setTexture(TEXTURE_KEYS.questMark(state === 'ready' ? 'done' : 'offer')).setPosition(Math.round(s.x), Math.round(s.y) - 30);
      }
      mark.setVisible(show);
    }
  }
}
