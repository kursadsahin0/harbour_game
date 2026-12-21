import type { PokiSdk } from './poki';
import type { AdKind, AdOutcome, PlatformAdapter, PlatformLog } from './PlatformAdapter';

/**
 * The Poki adapter (P15, D-P15-12) of PlatformAdapter. Only this file calls the Poki SDK; the SDK
 * object is handed in (detectPoki), so tests pass a mock.
 *
 * Rules from the official HTML5 SDK v2 docs (see poki.ts):
 * - `init()` first; if it fails the game still loads (the adapter then acts without the SDK);
 * - `gameLoadingFinished()` once loading ends; `gameplayStart()` on the player's first tap;
 * - every ad is a break: `gameplayStop()` before, `gameplayStart()` after, and the game is paused
 *   and muted only if an ad really starts (the onStart callback);
 * - rewardedBreak pays only when it resolves `true`;
 * - Poki manages ad frequency, so `managesAdFrequency` tells AdService to drop its own timers
 *   (2 game days / 3 minutes) on this platform (D-P15-14).
 */
export class PokiPlatform implements PlatformAdapter {
  readonly managesAdFrequency = true;
  private initPromise: Promise<void> | null = null;
  private usable = false;
  private initDone = false;
  private lastLoading = -1;
  private loadedPromise: Promise<void> | null = null;
  private loadedDone = false;
  private startRequested = false;
  private started = false;
  private adRunning: AdKind | null = null;
  private readonly pauseListeners = new Set<() => void>();
  private readonly resumeListeners = new Set<() => void>();

  constructor(
    private readonly sdk: PokiSdk | null,
    private readonly log: PlatformLog = () => {},
  ) {}

  get hasSdk(): boolean {
    return this.sdk !== null && (!this.initDone || this.usable);
  }

  get isLoaded(): boolean {
    return this.loadedDone;
  }

  get isGameStarted(): boolean {
    return this.started;
  }

  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      if (this.sdk) {
        try {
          await this.sdk.init();
          this.usable = true;
        } catch (error) {
          // The docs: "something went wrong, load your game anyway".
          this.log('Poki SDK init failed; running without ads', error);
          this.usable = false;
        }
      }
      this.initDone = true;
    })();
    return this.initPromise;
  }

  reportLoading(percentage: number): number | null {
    if (!Number.isFinite(percentage) || this.loadedPromise !== null) return null;
    const value = Math.max(0, Math.min(100, Math.floor(percentage)));
    if (value <= this.lastLoading) return null;
    this.lastLoading = value;
    void this.init();
    return value;
  }

  loaded(): Promise<void> {
    if (this.loadedPromise) return this.loadedPromise;
    this.loadedPromise = (async () => {
      await this.init();
      this.call('gameLoadingFinished', (sdk) => sdk.gameLoadingFinished());
      this.loadedDone = true;
      if (this.startRequested) this.sendGameStart();
    })();
    return this.loadedPromise;
  }

  gameStart(): boolean {
    if (this.startRequested) return false;
    this.startRequested = true;
    if (this.loadedDone) this.sendGameStart();
    return true;
  }

  onPause(callback: () => void): () => void {
    this.pauseListeners.add(callback);
    return () => this.pauseListeners.delete(callback);
  }

  onResume(callback: () => void): () => void {
    this.resumeListeners.add(callback);
    return () => this.resumeListeners.delete(callback);
  }

  showRewarded(): Promise<AdOutcome> {
    return this.showAd('rewarded');
  }

  showInterstitial(): Promise<AdOutcome> {
    return this.showAd('interstitial');
  }

  private async showAd(kind: AdKind): Promise<AdOutcome> {
    const sdk = this.sdk;
    if (!sdk || (this.initDone && !this.usable)) return { ok: false, kind, reason: 'no-sdk' };
    if (!this.initDone) return { ok: false, kind, reason: 'not-loaded' };
    if (this.adRunning !== null) return { ok: false, kind, reason: 'busy' };
    this.adRunning = kind;
    let played = false;
    const onStart = (): void => {
      if (played) return;
      played = true;
      this.emit(this.pauseListeners, 'pause');
    };
    if (this.started) this.call('gameplayStop', (s) => s.gameplayStop());
    try {
      if (kind === 'rewarded') {
        const success = await sdk.rewardedBreak(onStart);
        return success === true ? { ok: true, kind } : { ok: false, kind, reason: played ? 'not-completed' : 'unfilled' };
      }
      await sdk.commercialBreak(onStart);
      return played ? { ok: true, kind } : { ok: false, kind, reason: 'unfilled' };
    } catch (error) {
      this.log(`Poki ${kind} break failed`, error);
      return { ok: false, kind, reason: 'error' };
    } finally {
      this.adRunning = null;
      if (played) this.emit(this.resumeListeners, 'resume');
      if (this.started) this.call('gameplayStart', (s) => s.gameplayStart());
    }
  }

  private sendGameStart(): void {
    if (this.started) return;
    this.started = true;
    this.call('gameplayStart', (sdk) => sdk.gameplayStart());
  }

  private emit(listeners: Set<() => void>, name: string): void {
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch (error) {
        this.log(`Poki ${name} handler failed`, error);
      }
    }
  }

  private call(name: string, fn: (sdk: PokiSdk) => unknown): void {
    if (!this.sdk || !this.usable) return;
    try {
      fn(this.sdk);
    } catch (error) {
      this.log(`Poki ${name} failed`, error);
    }
  }
}
