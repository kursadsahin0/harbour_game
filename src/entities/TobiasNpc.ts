import Phaser from 'phaser';
import { originOf, TEXTURE_KEYS } from '../assets/textures';
import type { QuestStatus } from '../data/quests';
import { toScreen, type TilePoint } from '../render/iso';
import { DEPTH } from '../render/lighting';

/**
 * Old Tobias on the pier. Visual only: the quest rules are in QuestSystem; this shows the
 * marker for the current story quest ("!" to take, "?" to hand in) and greets the player.
 */
export class TobiasNpc {
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly mark: Phaser.GameObjects.Image;
  private shownStatus: QuestStatus | null | undefined = undefined;
  private greeting = false;

  constructor(
    private readonly scene: Phaser.Scene,
    at: TilePoint,
  ) {
    const p = toScreen(at.tx, at.ty);
    const origin = originOf(TEXTURE_KEYS.tobias(0));
    this.sprite = scene.add
      .image(p.x, p.y, TEXTURE_KEYS.tobias(0))
      .setOrigin(origin.x, origin.y)
      .setDepth(p.y + 0.6);
    scene.tweens.add({ targets: this.sprite, y: p.y - 1, duration: 1100, ease: 'Stepped', yoyo: true, repeat: -1 });
    const m = originOf(TEXTURE_KEYS.questMark('offer'));
    this.mark = scene.add
      .image(p.x, p.y - 30, TEXTURE_KEYS.questMark('offer'))
      .setOrigin(m.x, m.y)
      .setDepth(DEPTH.flyingAbove - 2)
      .setVisible(false);
    scene.tweens.add({ targets: this.mark, y: p.y - 33, duration: 600, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    // Tobias keeps his spot on the pier (his tile is solid and his quests are tied to it), but he
    // is not a statue: every 7–13 s he turns to look the other way, and now and then he waves.
    this.scheduleIdle();
  }

  private scheduleIdle(): void {
    this.scene.time.delayedCall(Phaser.Math.Between(7000, 13000), () => {
      if (!this.sprite.active) return;
      if (Math.random() < 0.35) this.greet();
      else this.sprite.setFlipX(!this.sprite.flipX);
      this.scheduleIdle();
    });
  }

  /** Called every frame with the story quest's state (null when the chain is done). */
  update(status: QuestStatus | null): void {
    if (status === this.shownStatus) return;
    this.shownStatus = status;
    if (status === 'available') {
      this.mark.setTexture(TEXTURE_KEYS.questMark('offer')).setVisible(true);
      this.greet();
    } else if (status === 'completed') {
      this.mark.setTexture(TEXTURE_KEYS.questMark('done')).setVisible(true);
      this.greet();
    } else {
      this.mark.setVisible(false);
    }
  }

  /** A short wave. */
  greet(): void {
    if (this.greeting) return;
    this.greeting = true;
    this.sprite.setTexture(TEXTURE_KEYS.tobias(1));
    this.scene.time.delayedCall(900, () => {
      this.sprite.setTexture(TEXTURE_KEYS.tobias(0));
      this.greeting = false;
    });
  }
}
