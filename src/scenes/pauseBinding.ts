import Phaser from 'phaser';
import type { PauseController } from '../platform/PauseController';
import { bindScenePause } from '../platform/scenePause';

/**
 * Applies the platform pause (GamePix pause/resume, P11) to Phaser 4.2.1 through bindScenePause.
 * Phaser only resumes a scene whose status is PAUSED here, so a sleeping or stopped scene is never
 * woken; `SceneManager.pause/resume` act at once (not queued). Game time stops as well: the harbor
 * scene holds WorldTime's 'platform' reason while paused.
 */
export function bindPlatformPause(game: Phaser.Game, pause: PauseController): () => void {
  return bindScenePause(
    {
      runningScenes: () => game.scene.getScenes(true).map((s) => s.sys.settings.key),
      pauseScene: (key) => game.scene.pause(key),
      resumeScene: (key) => game.scene.resume(key),
      isScenePaused: (key) => game.scene.getScene(key)?.sys.settings.status === Phaser.Scenes.PAUSED,
      get muted() {
        return game.sound.mute;
      },
      set muted(value: boolean) {
        game.sound.mute = value;
      },
      onStep: (fn) => {
        game.events.on(Phaser.Core.Events.PRE_STEP, fn);
        return () => game.events.off(Phaser.Core.Events.PRE_STEP, fn);
      },
    },
    pause,
  );
}
