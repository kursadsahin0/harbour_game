/**
 * The part of the GameDistribution HTML5 SDK that LAST HARBOR uses, typed from the official docs
 * (https://github.com/GameDistribution/GD-HTML5/wiki/SDK-Implementation and /wiki/Rewarded-Ads,
 * checked 2026-12-21). Only members the docs show are listed.
 *
 * - The page sets `window.GD_OPTIONS = { gameId, onEvent }` and then loads
 *   `https://html5.api.gamedistribution.com/main.min.js` once (script id `gamedistribution-jssdk`).
 *   This happens only in the GameDistribution build (src/platform/targets/sdkTags.ts).
 * - `onEvent` gets `{ name }`: SDK_GAME_PAUSE (pause and mute), SDK_GAME_START (resume),
 *   SDK_REWARDED_WATCH_COMPLETE (the only moment a reward may be given), SDK_READY, SDK_ERROR…
 * - `gdsdk.showAd()` shows an interstitial (pre-roll / mid-roll); `gdsdk.showAd('rewarded')` a
 *   rewarded ad. Both return a promise; a rejection never pays a reward.
 * - The docs ask to check that `gdsdk` and `showAd` exist before calling (ad blockers).
 *
 * `onEvent` must exist before the SDK script, so the page keeps a tiny queue (GdBridge) that the
 * adapter drains when it starts (P14.1 R5).
 */

export interface GdEvent {
  readonly name: string;
  readonly message?: string;
}

export interface GdSdk {
  showAd(type?: 'rewarded'): Promise<unknown>;
  preloadAd?(type: 'rewarded'): Promise<unknown>;
}

/** Set by the inline script of the GD build: events that came before the adapter, and its listener. */
export interface GdBridge {
  q: GdEvent[];
  l: ((event: GdEvent) => void) | null;
}

export const GD_BRIDGE_GLOBAL = '__lastHarborGd';

export interface GdGlobals {
  readonly gdsdk?: unknown;
  readonly [GD_BRIDGE_GLOBAL]?: unknown;
}

/** The SDK object when it is on the page and has showAd, else null (read at call time). */
export function detectGdSdk(global: GdGlobals | undefined): GdSdk | null {
  const sdk = global?.gdsdk as Partial<GdSdk> | undefined;
  return sdk && typeof sdk === 'object' && typeof sdk.showAd === 'function' ? (sdk as GdSdk) : null;
}

export function detectGdBridge(global: GdGlobals | undefined): GdBridge | null {
  const bridge = global?.[GD_BRIDGE_GLOBAL] as Partial<GdBridge> | undefined;
  return bridge && typeof bridge === 'object' && Array.isArray(bridge.q) ? (bridge as GdBridge) : null;
}
