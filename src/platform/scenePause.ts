import type { PauseController } from './PauseController';

/**
 * What the platform pause needs from the engine (P11), as a small interface so the rules are
 * tested without Phaser (scenes/pauseBinding.ts adapts Phaser to it).
 */
export interface PausableEngine {
  /** Keys of the scenes that run now (update and input). */
  runningScenes(): string[];
  pauseScene(key: string): void;
  resumeScene(key: string): void;
  /** True when the scene is paused (not asleep, not stopped). */
  isScenePaused(key: string): boolean;
  muted: boolean;
  /** Calls `fn` before every engine step until `off` is called. */
  onStep(fn: () => void): () => void;
}

/**
 * While the PauseController holds a reason: every running scene is paused (no update, so no
 * movement, fishing mini-game, timers or tweens; no input, as the engine sends input only to
 * running scenes) and sound is muted. A scene that starts during the pause is paused on the next
 * step. On resume only the scenes paused here are resumed, and the mute setting returns to what it
 * was before the pause: a player who had muted the game stays muted.
 */
export function bindScenePause(engine: PausableEngine, pause: PauseController): () => void {
  const pausedByUs = new Set<string>();
  let mutedBefore = false;
  let offStep: (() => void) | null = null;

  const hold = (): void => {
    for (const key of engine.runningScenes()) {
      engine.pauseScene(key);
      pausedByUs.add(key);
    }
  };

  const apply = (paused: boolean): void => {
    if (paused) {
      mutedBefore = engine.muted;
      engine.muted = true;
      hold();
      offStep = engine.onStep(hold);
      return;
    }
    offStep?.();
    offStep = null;
    for (const key of pausedByUs) if (engine.isScenePaused(key)) engine.resumeScene(key);
    pausedByUs.clear();
    engine.muted = mutedBefore;
  };

  const off = pause.onChange(apply);
  if (pause.isPaused) apply(true);
  return () => {
    off();
    offStep?.();
  };
}
