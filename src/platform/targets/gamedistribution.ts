import { GameDistributionPlatform } from '../GameDistributionPlatform';
import type { PlatformAdapter, PlatformLog } from '../PlatformAdapter';
import type { PlatformGlobals, PlatformTarget } from './types';

/** GameDistribution build: GD HTML5 SDK adapter (P15). Bound to `@platform-target` by vite.config.ts. */
export const PLATFORM_TARGET: PlatformTarget = 'gamedistribution';

export function createPlatform(global: PlatformGlobals, log: PlatformLog): PlatformAdapter {
  return new GameDistributionPlatform(global, log);
}
