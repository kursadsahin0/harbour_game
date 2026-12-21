import { detectPoki, preventPageJump } from '../poki';
import { PokiPlatform } from '../PokiPlatform';
import type { PlatformAdapter, PlatformLog } from '../PlatformAdapter';
import type { PlatformGlobals, PlatformTarget } from './types';

/** Poki build: Poki HTML5 SDK v2 adapter (P15). Bound to `@platform-target` by vite.config.ts. */
export const PLATFORM_TARGET: PlatformTarget = 'poki';

export function createPlatform(global: PlatformGlobals, log: PlatformLog): PlatformAdapter {
  preventPageJump(global as { addEventListener: EventTarget['addEventListener'] });
  return new PokiPlatform(detectPoki(global), log);
}
