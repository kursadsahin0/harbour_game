import type { AdKind, AdOutcome, PlatformAdapter } from './PlatformAdapter';

/**
 * Local development mode (P12.1): no platform SDK at all. Lifecycle calls only record state, there
 * is no platform pause, and every ad answers `no-sdk`, so no ad button is shown. The game, saving
 * and the hidden-tab pause work as on any platform.
 */
export class LocalPlatform implements PlatformAdapter {
  private lastLoading = -1;
  private loadedPromise: Promise<void> | null = null;
  private loadedDone = false;
  private started = false;

  readonly hasSdk = false;

  get isLoaded(): boolean {
    return this.loadedDone;
  }

  get isGameStarted(): boolean {
    return this.started;
  }

  init(): Promise<void> {
    return Promise.resolve();
  }

  reportLoading(percentage: number): number | null {
    if (!Number.isFinite(percentage) || this.loadedPromise !== null) return null;
    const value = Math.max(0, Math.min(100, Math.floor(percentage)));
    if (value <= this.lastLoading) return null;
    this.lastLoading = value;
    return value;
  }

  loaded(): Promise<void> {
    this.loadedPromise ??= Promise.resolve().then(() => {
      this.loadedDone = true;
    });
    return this.loadedPromise;
  }

  gameStart(): boolean {
    if (this.started) return false;
    this.started = true;
    return true;
  }

  onPause(): () => void {
    return () => {};
  }

  onResume(): () => void {
    return () => {};
  }

  showRewarded(): Promise<AdOutcome> {
    return Promise.resolve(noSdk('rewarded'));
  }

  showInterstitial(): Promise<AdOutcome> {
    return Promise.resolve(noSdk('interstitial'));
  }
}

function noSdk(kind: AdKind): AdOutcome {
  return { ok: false, kind, reason: 'no-sdk' };
}
