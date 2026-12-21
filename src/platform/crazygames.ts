/**
 * The part of the CrazyGames HTML5 SDK v3 that LAST HARBOR uses, typed from the official docs
 * (https://docs.crazygames.com/sdk/intro/, /sdk/game/, /sdk/video-ads/, checked 2026-12-15).
 * Only members the docs show are listed; nothing here is guessed. The SDK is a `<script>`
 * (`https://sdk.crazygames.com/crazygames-sdk-v3.js`) added to the CrazyGames build only
 * (src/platform/targets/sdkTags.ts), before the game bundle.
 *
 * Not used in P12.1 (by decision): `user`, `data` (cloud progress save, needs the "Progress Save"
 * submission option, see GDD 13), `banner`, in-game purchases, `happytime`,
 * `reportGameCompletedPercentage`, `settings`/`muteAudio` (the game has no audio yet).
 */

/** `uninitialized` before init() resolves; `disabled` on other domains, where every call throws. */
export type CrazyGamesEnvironment = 'uninitialized' | 'local' | 'crazygames' | 'disabled';

/** Error format of SDK v3: always a code and a message. */
export interface CrazyGamesError {
  readonly code: string;
  readonly message?: string;
}

export interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  /** Also called when no ad is filled. Without it the SDK calls adFinished instead, so always pass it. */
  adError?: (error: CrazyGamesError) => void;
}

export interface CrazyGamesSdk {
  init(): Promise<unknown>;
  readonly environment: string;
  readonly game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
  };
  readonly ad: {
    /** `midgame` is CrazyGames' interstitial. */
    requestAd(type: 'midgame' | 'rewarded', callbacks: CrazyGamesAdCallbacks): unknown;
  };
}

/**
 * The SDK object (`window.CrazyGames.SDK`) if the script loaded, else null. Reads only the given
 * global object and only `init`: the real SDK throws `sdkNotInitialized` when `game` or `ad` is
 * read before init() resolves, so the module shape is checked after init (hasCrazyGamesModules).
 */
export function detectCrazyGames(global: { CrazyGames?: unknown } | undefined): CrazyGamesSdk | null {
  const root = global?.CrazyGames as { SDK?: Partial<CrazyGamesSdk> } | undefined;
  const sdk = root && typeof root === 'object' ? root.SDK : undefined;
  if (!sdk || typeof sdk !== 'object' || typeof sdk.init !== 'function') return null;
  return sdk as CrazyGamesSdk;
}

/** After init: true when the game and ad modules have the v3 methods the adapter calls. */
export function hasCrazyGamesModules(sdk: CrazyGamesSdk): boolean {
  try {
    return (
      typeof sdk.game?.loadingStart === 'function' &&
      typeof sdk.game?.loadingStop === 'function' &&
      typeof sdk.game?.gameplayStart === 'function' &&
      typeof sdk.game?.gameplayStop === 'function' &&
      typeof sdk.ad?.requestAd === 'function'
    );
  } catch {
    return false;
  }
}
