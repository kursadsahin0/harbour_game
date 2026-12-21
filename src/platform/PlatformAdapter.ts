/**
 * What the game needs from a publishing platform (P11.1, GDD 17 §29.6). Pure TypeScript.
 *
 * The game talks to its platform only through this interface. Each platform's SDK lives in its own
 * adapter (LocalPlatform, GamePixPlatform, CrazyGamesPlatform); the build picks one
 * (src/platform/targets, P12.1). Without an SDK the adapter runs as no-ops (local development
 * mode), so the game is fully playable and no progress depends on an ad.
 *
 * Saving is not here: the save goes through SaveManager on a KeyValueStorage (localStorage).
 * Whether a platform syncs that storage is the adapter's documented behaviour, not a game rule.
 */
export type AdKind = 'rewarded' | 'interstitial';

export type AdFailure =
  /** No platform SDK on the page. No ad call is made. */
  | 'no-sdk'
  /** The SDK is not ready for ads yet. */
  | 'not-loaded'
  /** Another ad is still running. */
  | 'busy'
  /** The SDK reported the ad as not completed (closed early, cancelled, or no reason given). */
  | 'not-completed'
  /** No ad to show now (no fill, or asked again too soon). */
  | 'unfilled'
  /** Ads are off for this player or session (ad blocker, ads disabled). */
  | 'unavailable'
  /** The SDK threw or rejected. */
  | 'error';

export type AdOutcome =
  | { readonly ok: true; readonly kind: AdKind }
  | { readonly ok: false; readonly kind: AdKind; readonly reason: AdFailure; readonly message?: string };

export type PlatformLog = (message: string, error?: unknown) => void;

export interface PlatformAdapter {
  /** True when a platform SDK is on the page and usable (ads may be offered). */
  readonly hasSdk: boolean;
  readonly isLoaded: boolean;
  readonly isGameStarted: boolean;
  /**
   * Starts the SDK (some platforms need an explicit, asynchronous init). Called once at startup;
   * every call gets the same promise, which never rejects. loaded() and ads wait for it.
   */
  init(): Promise<void>;
  /** Loading progress 0–100 while the game loads. Returns the value accepted, or null. */
  reportLoading(percentage: number): number | null;
  /** Loading finished; resolves once, never rejects. */
  loaded(): Promise<void>;
  /** Real gameplay started (after the player's first tap). Sent once. */
  gameStart(): boolean;
  /**
   * The platform asks the game to stop (its own pause event, or an ad that started playing) and to
   * go on again. Returns an unsubscribe.
   */
  onPause(callback: () => void): () => void;
  onResume(callback: () => void): () => void;
  /** A rewarded ad; `ok` only when the platform reports it completed. */
  showRewarded(): Promise<AdOutcome>;
  showInterstitial(): Promise<AdOutcome>;
}
