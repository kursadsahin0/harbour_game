import Phaser from 'phaser';
import { REGISTRY_KEYS } from '../scenes/keys';
import { INK } from './uiTheme';

const FONT = '"Trebuchet MS", system-ui, sans-serif';
const SHOW_MS = 2500;

/**
 * Short message at the bottom of the screen. Lives in the UI scene, which is not
 * zoomed, so text stays at its intended pixel size on every window.
 */
export class MessageBanner {
  private readonly text: Phaser.GameObjects.Text;
  private hideTimer?: Phaser.Time.TimerEvent;

  constructor(private readonly scene: Phaser.Scene) {
    this.text = scene.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '16px',
        color: INK.onWood,
        backgroundColor: '#4a2c17ee',
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5, 1)
      .setVisible(false)
      .setDepth(100);
    this.layout(scene.scale.width, scene.scale.height);
    scene.scale.on(Phaser.Scale.Events.RESIZE, (size: Phaser.Structs.Size) => this.layout(size.width, size.height));
  }

  show(message: string): void {
    this.hideTimer?.remove(false);
    this.layout(this.scene.scale.width, this.scene.scale.height);
    this.text.setText(message).setVisible(true);
    this.hideTimer = this.scene.time.delayedCall(SHOW_MS, () => this.text.setVisible(false));
  }

  /** Bottom centre, or just above the tutorial hint when it shows there (it would hide the message). */
  private layout(width: number, height: number): void {
    const hintTop = this.scene.registry.get(REGISTRY_KEYS.hintTop) as number | null | undefined;
    const y = typeof hintTop === 'number' && hintTop < height - 16 && hintTop > height / 2 ? hintTop - 6 : height - 16;
    this.text.setPosition(width / 2, y);
  }
}
