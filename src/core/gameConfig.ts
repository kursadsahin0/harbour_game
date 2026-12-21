import Phaser from 'phaser';
import { DISPLAY } from '../data/display';

/**
 * The one place that defines the Phaser game configuration.
 *
 * Pixel-perfect settings:
 * - `pixelArt` turns off antialiasing. In Phaser 4.2 it does not turn on
 *   `roundPixels` in every path, so `roundPixels` is set explicitly below.
 * - The canvas fills the window (responsive; core/uiScale.ts, NONE mode). The camera
 *   then zooms to fit DISPLAY.viewWidth x viewHeight (CameraController, D-P15-16).
 *
 * Input: mouse and touch both use Phaser pointer events, so one code path serves
 * desktop and mobile. Multi-touch is limited to two pointers (pinch later).
 */
export function buildGameConfig(parent: string, scenes: Phaser.Types.Scenes.SceneType[]): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    width: DISPLAY.baseWidth,
    height: DISPLAY.baseHeight,
    backgroundColor: DISPLAY.backgroundColor,
    pixelArt: true,
    roundPixels: true,
    scale: {
      // NONE, not RESIZE: core/uiScale.ts sizes the game to its parent itself, larger than the
      // parent on short screens (D-P15-19). RESIZE would always force the parent's exact size.
      mode: Phaser.Scale.NONE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    input: {
      mouse: true,
      touch: true,
      activePointers: 2,
    },
    disableContextMenu: true,
    banner: false,
    scene: scenes,
  };
}
