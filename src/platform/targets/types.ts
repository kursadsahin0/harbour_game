import type { PlatformAdapter, PlatformLog } from '../PlatformAdapter';

/**
 * Build targets (P12.1). The target is chosen at build time (`vite build --mode <target>`), never
 * detected at run time: each build bundles one adapter and loads one SDK script (or none).
 */
export const PLATFORM_TARGETS = ['local', 'gamepix', 'crazygames', 'gamedistribution', 'poki'] as const;
export type PlatformTarget = (typeof PLATFORM_TARGETS)[number];

export function isPlatformTarget(value: string): value is PlatformTarget {
  return (PLATFORM_TARGETS as readonly string[]).includes(value);
}

/** The page globals an adapter may read (only its own SDK's). */
export interface PlatformGlobals {
  readonly GamePix?: unknown;
  readonly CrazyGames?: unknown;
  /** GameDistribution: the SDK object and the page's event bridge (see gamedistribution.ts). */
  readonly gdsdk?: unknown;
  readonly __lastHarborGd?: unknown;
  readonly PokiSDK?: unknown;
}

/** What every target module (targets/<target>.ts) exports. */
export interface PlatformTargetModule {
  readonly PLATFORM_TARGET: PlatformTarget;
  createPlatform(global: PlatformGlobals, log: PlatformLog): PlatformAdapter;
}
