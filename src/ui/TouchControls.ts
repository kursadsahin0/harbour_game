import Phaser from 'phaser';
import type { InputManager } from '../systems/InputManager';
import { interactButton, joystickBase } from './controlLayout';

const FONT = '"Trebuchet MS", system-ui, sans-serif';

/**
 * Draws the on-screen joystick and interact button. Only shown on touch devices. The
 * input itself lives in InputManager; this class just reflects its state.
 */
export class TouchControls {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly controls: InputManager,
  ) {
    this.g = scene.add.graphics().setDepth(150);
    this.label = scene.add
      .text(0, 0, 'E', { fontFamily: FONT, fontSize: '22px', color: '#fff7e6', fontStyle: 'bold' })
      .setOrigin(0.5, 0.5)
      .setDepth(151);
  }

  /** Redraws the joystick knob and the button for the current window size. */
  update(): void {
    const { width, height } = this.scene.scale;
    const base = joystickBase(width, height);
    const btn = interactButton(width, height);
    const g = this.g;
    g.clear();
    // Hidden while a full-screen view (the depot) has turned the controls off.
    this.label.setVisible(!this.controls.isSuspended);
    if (this.controls.isSuspended) {
      return;
    }

    // Joystick: base ring and a knob that follows the thumb.
    g.fillStyle(0x0b3d47, 0.35);
    g.fillCircle(base.x, base.y, base.radius);
    g.lineStyle(2, 0xd8f3f1, 0.45);
    g.strokeCircle(base.x, base.y, base.radius);
    const knobR = 22;
    const k = this.controls.joystick;
    const travel = base.radius - knobR;
    const active = this.controls.joystickActive;
    g.fillStyle(0xf2e3c6, active ? 0.9 : 0.55);
    g.fillCircle(base.x + k.x * travel, base.y + k.y * travel, knobR);

    // Interact button.
    g.fillStyle(0x0b3d47, 0.5);
    g.fillCircle(btn.x, btn.y, btn.radius);
    g.lineStyle(2, 0xf2b33d, 0.85);
    g.strokeCircle(btn.x, btn.y, btn.radius);
    this.label.setPosition(btn.x, btn.y);
  }
}
