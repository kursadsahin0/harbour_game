import { detectCrazyGames } from '../crazygames';
import { CrazyGamesPlatform } from '../CrazyGamesPlatform';
import type { PlatformAdapter, PlatformLog } from '../PlatformAdapter';
import type { PlatformGlobals, PlatformTarget } from './types';

/** CrazyGames build: CrazyGames HTML5 SDK v3 adapter (P12.1). Bound to `@platform-target` by vite.config.ts. */
export const PLATFORM_TARGET: PlatformTarget = 'crazygames';

export function createPlatform(global: PlatformGlobals, log: PlatformLog): PlatformAdapter {
  return new CrazyGamesPlatform(detectCrazyGames(global), log);
}
