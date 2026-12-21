import { LocalPlatform } from '../LocalPlatform';
import type { PlatformAdapter, PlatformLog } from '../PlatformAdapter';
import type { PlatformGlobals, PlatformTarget } from './types';

/** Local development build: no platform SDK (P12.1). Bound to `@platform-target` by vite.config.ts. */
export const PLATFORM_TARGET: PlatformTarget = 'local';

export function createPlatform(_global: PlatformGlobals, _log: PlatformLog): PlatformAdapter {
  return new LocalPlatform();
}
