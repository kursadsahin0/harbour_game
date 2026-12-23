import type { Fullscreen } from './fullscreen';
import type { PlatformAdapter } from '../platform/PlatformAdapter';
import type { PauseController } from '../platform/PauseController';
import type { LoadOutcome, SaveManager } from '../save/SaveManager';

/**
 * Game-wide services created once in main.ts, before Phaser starts, and shared with the scenes
 * through the game registry (REGISTRY_KEYS.services). Scenes never reach a platform SDK global or
 * localStorage themselves.
 */
export interface GameServices {
  readonly platform: PlatformAdapter;
  readonly pause: PauseController;
  readonly saves: SaveManager;
  /** What the save manager found at startup. Read once by the harbor scene. */
  readonly loaded: LoadOutcome;
  /** Fullscreen on request and on the title's start tap (core/fullscreen.ts). */
  readonly fullscreen?: Fullscreen;
}
