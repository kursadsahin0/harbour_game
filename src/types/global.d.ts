/// <reference types="vite/client" />
import type Phaser from 'phaser';

declare global {
  interface Window {
    /** The running Phaser game; set in main.ts for debugging and smoke tests. */
    game?: Phaser.Game;
    /** GamePix SDK v3 global (GamePix build only). Read only through platform/gamepix.ts. */
    GamePix?: unknown;
    /** GamePix SDK configuration, set before the SDK script (`{ lifecycle: 'manual' }`). */
    GamePixConfig?: { lifecycle?: 'manual' };
    /** CrazyGames SDK v3 global (CrazyGames build only). Read only through platform/crazygames.ts. */
    CrazyGames?: unknown;
    /** Dev-only time and weather controls (HarborScene.installDevTime); absent in production. */
    harborDev?: Record<string, unknown>;
  }
}

export {};
