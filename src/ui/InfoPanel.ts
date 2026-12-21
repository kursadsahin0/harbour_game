import Phaser from 'phaser';
import { INK, PARCHMENT, WOOD } from './uiTheme';
import { INTERACTION_EVENTS } from '../systems/InteractionSystem';

const FONT = '"Trebuchet MS", system-ui, sans-serif';
const PANEL_H = 84;

/**
 * Info panel for an interactable. Lives in the UI scene (not zoomed). Tap it, or press E
 * again, to close. It only displays text for now.
 */
export class InfoPanel {
  private readonly box: Phaser.GameObjects.Rectangle;
  private readonly text: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;

  constructor(private readonly scene: Phaser.Scene) {
    this.box = scene.add
      .rectangle(0, 0, 10, PANEL_H, PARCHMENT.base, 0.97)
      .setStrokeStyle(4, WOOD.mid)
      .setDepth(120)
      .setVisible(false);
    this.box.setInteractive();
    this.box.on(Phaser.Input.Events.POINTER_DOWN, () => scene.game.events.emit(INTERACTION_EVENTS.close));

    this.text = scene.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '16px', color: INK.text, align: 'center' })
      .setOrigin(0.5, 0.5)
      .setDepth(121)
      .setVisible(false);
    this.hint = scene.add
      .text(0, 0, 'E / tap to close', { fontFamily: FONT, fontSize: '11px', color: INK.dim })
      .setOrigin(0.5, 1)
      .setDepth(121)
      .setVisible(false);

    scene.game.events.on(INTERACTION_EVENTS.open, this.show, this);
    scene.game.events.on(INTERACTION_EVENTS.close, this.hide, this);
    scene.scale.on(Phaser.Scale.Events.RESIZE, (size: Phaser.Structs.Size) => this.layout(size.width, size.height));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.game.events.off(INTERACTION_EVENTS.open, this.show, this);
      scene.game.events.off(INTERACTION_EVENTS.close, this.hide, this);
    });
    this.layout(scene.scale.width, scene.scale.height);
  }

  show(message: string): void {
    this.text.setText(message);
    this.box.setVisible(true);
    this.text.setVisible(true);
    this.hint.setVisible(true);
    this.layout(this.scene.scale.width, this.scene.scale.height);
  }

  hide(): void {
    this.box.setVisible(false);
    this.text.setVisible(false);
    this.hint.setVisible(false);
  }

  /** Centred near the bottom, above the message banner's row. */
  private layout(width: number, height: number): void {
    const w = Math.min(440, width - 32);
    const cy = height - 150;
    this.box.setPosition(width / 2, cy).setSize(w, PANEL_H);
    this.text.setPosition(width / 2, cy - 8).setWordWrapWidth(w - 32);
    this.hint.setPosition(width / 2, cy + PANEL_H / 2 - 6);
  }
}
