import { detectGamePix } from '../gamepix';
import { GamePixPlatform } from '../GamePixPlatform';
import type { PlatformAdapter, PlatformLog } from '../PlatformAdapter';
import type { PlatformGlobals, PlatformTarget } from './types';

/** GamePix build: GamePix SDK v3 adapter (P11). Bound to `@platform-target` by vite.config.ts. */
export const PLATFORM_TARGET: PlatformTarget = 'gamepix';

export function createPlatform(global: PlatformGlobals, log: PlatformLog): PlatformAdapter {
  return new GamePixPlatform(detectGamePix(global), log);
}
