import type { GamePixAdResult, GamePixSdk } from './gamepix';
import type { AdKind, AdOutcome, PlatformAdapter, PlatformLog } from './PlatformAdapter';

export type { AdFailure, AdKind, AdOutcome, PlatformLog } from './PlatformAdapter';

/**
 * The GamePix adapter (P11) of PlatformAdapter. Game code never touches the global `GamePix`
 * object: it gets this adapter, which works the same with or without the SDK. Pure TypeScript:
 * the SDK object is handed in (see detectGamePix), so tests pass a mock.
 *
 * Rules taken from the SDK v3 guide:
 * - manual lifecycle: loading(0–100, whole numbers, only rising) → await loaded() once →
 *   gameStart() once, when real play begins (not when a menu opens);
 * - ads need loaded() to have completed; the SDK itself calls the game's pause/resume handlers
 *   around every ad, so the adapter adds no pause of its own;
 * - one ad at a time: a second request would cancel the first, so it is refused here instead;
 * - a reward is granted only for `success === true`.
 *
 * Without the SDK (offline dev, a blocked script) every call is a safe no-op and every ad
 * resolves as not shown, so the game is fully playable and no progress depends on an ad.
 */
export class GamePixPlatform implements PlatformAdapter {
  private lastLoading = -1;
  private loadedPromise: Promise<void> | null = null;
  private loadedDone = false;
  private started = false;
  private startRequested = false;
  private adRunning: AdKind | null = null;

  constructor(
    private readonly sdk: GamePixSdk | null,
    private readonly log: PlatformLog = () => {},
  ) {}

  /** True when the GamePix SDK is on the page. */
  get hasSdk(): boolean {
    return this.sdk !== null;
  }

  get isLoaded(): boolean {
    return this.loadedDone;
  }

  get isGameStarted(): boolean {
    return this.started;
  }

  /** The ad running now, or null. */
  get runningAd(): AdKind | null {
    return this.adRunning;
  }

  /** GamePix SDK v3 has no init step: the script is ready once loaded (manual lifecycle). */
  init(): Promise<void> {
    return Promise.resolve();
  }

  /**
   * Loading progress, 0–100. Rounded down to a whole number and clamped; values not above the last
   * one sent, and calls after loaded(), are dropped (the SDK would ignore them too). Returns the
   * value sent, or null.
   */
  reportLoading(percentage: number): number | null {
    if (!Number.isFinite(percentage) || this.loadedPromise !== null) return null;
    const value = Math.max(0, Math.min(100, Math.floor(percentage)));
    if (value <= this.lastLoading) return null;
    this.lastLoading = value;
    this.call('lifecycle.loading', () => this.sdk?.lifecycle.loading(value));
    return value;
  }

  /** The last loading value sent, or -1. */
  get loadingReported(): number {
    return this.lastLoading;
  }

  /**
   * Tells the Player the game can be shown. Called any number of times, it signals once and every
   * call gets the same promise. Never rejects and never blocks the game: a missing SDK, a throw or
   * a rejection all count as done.
   */
  loaded(): Promise<void> {
    if (this.loadedPromise) return this.loadedPromise;
    if (this.lastLoading < 100) this.reportLoading(100);
    this.loadedPromise = (async () => {
      if (this.sdk) {
        try {
          await this.sdk.lifecycle.loaded();
        } catch (error) {
          this.log('GamePix lifecycle.loaded failed', error);
        }
      }
      this.loadedDone = true;
      if (this.startRequested) this.sendGameStart();
    })();
    return this.loadedPromise;
  }

  /**
   * Real gameplay has started. Signals once; a call before loaded() completed is sent right after
   * it. Returns true the first time it is accepted.
   */
  gameStart(): boolean {
    if (this.startRequested) return false;
    this.startRequested = true;
    if (this.loadedDone) this.sendGameStart();
    return true;
  }

  /** Registers the Player's pause handler (required by GamePix). Returns an unsubscribe. */
  onPause(callback: () => void): () => void {
    return this.subscribe('pause', callback);
  }

  /** Registers the Player's resume handler (required by GamePix). Returns an unsubscribe. */
  onResume(callback: () => void): () => void {
    return this.subscribe('resume', callback);
  }

  /** A rewarded ad. `ok` only when the SDK answered `success === true`. */
  showRewarded(): Promise<AdOutcome> {
    return this.showAd('rewarded');
  }

  /** An interstitial ad at a natural break. */
  showInterstitial(): Promise<AdOutcome> {
    return this.showAd('interstitial');
  }

  private async showAd(kind: AdKind): Promise<AdOutcome> {
    if (!this.sdk) return { ok: false, kind, reason: 'no-sdk' };
    if (!this.loadedDone) return { ok: false, kind, reason: 'not-loaded' };
    if (this.adRunning !== null) return { ok: false, kind, reason: 'busy' };
    this.adRunning = kind;
    try {
      const result: GamePixAdResult | undefined = await (kind === 'rewarded' ? this.sdk.ads.reward() : this.sdk.ads.interstitial());
      if (result && result.success === true) return { ok: true, kind };
      return { ok: false, kind, reason: 'not-completed', message: typeof result?.message === 'string' ? result.message : undefined };
    } catch (error) {
      this.log(`GamePix ${kind} ad failed`, error);
      return { ok: false, kind, reason: 'error' };
    } finally {
      this.adRunning = null;
    }
  }

  private sendGameStart(): void {
    if (this.started) return;
    this.started = true;
    this.call('lifecycle.gameStart', () => this.sdk?.lifecycle.gameStart());
  }

  private subscribe(event: 'pause' | 'resume', callback: () => void): () => void {
    const sdk = this.sdk;
    if (!sdk) return () => {};
    const handler = (): void => {
      try {
        callback();
      } catch (error) {
        this.log(`GamePix ${event} handler failed`, error);
      }
    };
    this.call(`events.on(${event})`, () => sdk.events.on(event, handler));
    return () => this.call(`events.off(${event})`, () => sdk.events.off(event, handler));
  }

  private call(name: string, fn: () => unknown): void {
    try {
      fn();
    } catch (error) {
      this.log(`GamePix ${name} failed`, error);
    }
  }
}
