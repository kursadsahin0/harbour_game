import { hasCrazyGamesModules, type CrazyGamesError, type CrazyGamesSdk } from './crazygames';
import type { AdFailure, AdKind, AdOutcome, PlatformAdapter, PlatformLog } from './PlatformAdapter';

/**
 * The CrazyGames adapter (P12.1) of PlatformAdapter. Only this file calls the CrazyGames SDK; the
 * SDK object is handed in (see detectCrazyGames), so tests pass a mock.
 *
 * Rules taken from the official HTML5 SDK v3 docs:
 * - `await SDK.init()` before anything else (the real SDK throws `sdkNotInitialized` if `game` or
 *   `ad` is even read earlier); after it the environment is `local` (localhost: demo
 *   ad overlays), `crazygames` (the site) or `disabled` (any other domain: every call throws, so
 *   the adapter then acts as if there were no SDK);
 * - `game.loadingStart()` / `game.loadingStop()` around loading (no percentages);
 * - `game.gameplayStart()` when the player can play (not in a menu); `gameplayStop()` on every
 *   break. The only break the game has is an ad, so the adapter stops and restarts gameplay
 *   around ads itself. Tab switches are not breaks (CrazyGames handles those);
 * - there is no platform pause event: the game must pause and mute when an ad *starts*
 *   (`adStarted`) and go on when it ends (`adFinished` / `adError`). The adapter turns these into
 *   its onPause/onResume events, which main.ts binds to the shared PauseController;
 * - a rewarded ad pays only on `adFinished`; `adError` (no fill, ad blocker, ads disabled,
 *   cooldown, other) pays nothing. adError is always passed, as the docs require.
 *
 * One ad at a time; a second request while one runs is refused here.
 */
export class CrazyGamesPlatform implements PlatformAdapter {
  private initPromise: Promise<void> | null = null;
  private initDone = false;
  private usable = false;
  private lastLoading = -1;
  private loadingStarted = false;
  private loadedPromise: Promise<void> | null = null;
  private loadedDone = false;
  private startRequested = false;
  private started = false;
  private adRunning: AdKind | null = null;
  private adsOff = false;
  private readonly pauseListeners = new Set<() => void>();
  private readonly resumeListeners = new Set<() => void>();

  constructor(
    private readonly sdk: CrazyGamesSdk | null,
    private readonly log: PlatformLog = () => {},
  ) {}

  /**
   * True when the SDK is on the page, not disabled (unknown until init() resolves) and ads have not
   * been reported off for this session. After `adsDisabled` (Basic Launch, Kids mode…) or `adblock`
   * the ad button is hidden: CrazyGames forbids rewarded buttons that cannot work.
   */
  get hasSdk(): boolean {
    return this.sdk !== null && (!this.initDone || this.usable) && !this.adsOff;
  }

  get isReady(): boolean {
    return this.initDone && this.usable;
  }

  get isLoaded(): boolean {
    return this.loadedDone;
  }

  get isGameStarted(): boolean {
    return this.started;
  }

  get runningAd(): AdKind | null {
    return this.adRunning;
  }

  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      const sdk = this.sdk;
      if (sdk) {
        try {
          await sdk.init();
          const env = sdk.environment;
          this.usable = (env === 'local' || env === 'crazygames') && hasCrazyGamesModules(sdk);
          if (!this.usable) this.log(`CrazyGames SDK environment is "${String(env)}": running without the SDK`);
        } catch (error) {
          this.log('CrazyGames SDK init failed', error);
          this.usable = false;
        }
      }
      this.initDone = true;
      // Loading began before init finished: tell the platform now.
      if (this.lastLoading >= 0 && this.loadedPromise === null) this.sendLoadingStart();
    })();
    return this.initPromise;
  }

  /**
   * Loading progress. CrazyGames takes no percentages: the first report sends loadingStart (once
   * the SDK is ready). Values follow the same rules as on other platforms (whole, rising, none
   * after loaded()), so callers do not depend on the platform.
   */
  reportLoading(percentage: number): number | null {
    if (!Number.isFinite(percentage) || this.loadedPromise !== null) return null;
    const value = Math.max(0, Math.min(100, Math.floor(percentage)));
    if (value <= this.lastLoading) return null;
    this.lastLoading = value;
    if (this.isReady) this.sendLoadingStart();
    else void this.init();
    return value;
  }

  get loadingReported(): number {
    return this.lastLoading;
  }

  /** Waits for init, sends loadingStop once, and lets a requested gameStart go out. Never rejects. */
  loaded(): Promise<void> {
    if (this.loadedPromise) return this.loadedPromise;
    this.loadedPromise = (async () => {
      await this.init();
      if (this.isReady && this.loadingStarted) this.call('game.loadingStop', (sdk) => sdk.game.loadingStop());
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

  /** CrazyGames `midgame`. Supported here; the game does not call it yet (GDD 15 §25.3, D01). */
  showInterstitial(): Promise<AdOutcome> {
    return this.showAd('interstitial');
  }

  private showAd(kind: AdKind): Promise<AdOutcome> {
    const sdk = this.sdk;
    if (!sdk || (this.initDone && !this.usable)) return Promise.resolve({ ok: false, kind, reason: 'no-sdk' });
    if (!this.isReady) return Promise.resolve({ ok: false, kind, reason: 'not-loaded' });
    if (this.adRunning !== null) return Promise.resolve({ ok: false, kind, reason: 'busy' });
    this.adRunning = kind;

    return new Promise<AdOutcome>((resolve) => {
      let settled = false;
      let playing = false;
      const finish = (outcome: AdOutcome): void => {
        if (settled) return;
        settled = true;
        this.adRunning = null;
        if (playing) {
          if (this.started) this.call('game.gameplayStart', (s) => s.game.gameplayStart());
          this.emit(this.resumeListeners, 'resume');
        }
        resolve(outcome);
      };
      try {
        const result = sdk.ad.requestAd(kind === 'rewarded' ? 'rewarded' : 'midgame', {
          adStarted: () => {
            if (settled || playing) return;
            playing = true;
            // Mute and pause only once the ad really plays (an unfilled request changes nothing).
            if (this.started) this.call('game.gameplayStop', (s) => s.game.gameplayStop());
            this.emit(this.pauseListeners, 'pause');
          },
          adFinished: () => finish({ ok: true, kind }),
          adError: (error) => {
            const outcome = failure(kind, error);
            if (!outcome.ok && outcome.reason === 'unavailable') this.adsOff = true;
            finish(outcome);
          },
        });
        // Should the SDK also return a promise, a rejection must not go unhandled.
        if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
          (result as Promise<unknown>).then(undefined, (error: unknown) => {
            this.log(`CrazyGames ${kind} ad request rejected`, error);
            finish({ ok: false, kind, reason: 'error' });
          });
        }
      } catch (error) {
        this.log(`CrazyGames ${kind} ad request failed`, error);
        finish({ ok: false, kind, reason: 'error' });
      }
    });
  }

  private sendLoadingStart(): void {
    if (this.loadingStarted) return;
    this.loadingStarted = true;
    this.call('game.loadingStart', (sdk) => sdk.game.loadingStart());
  }

  private sendGameStart(): void {
    if (this.started) return;
    this.started = true;
    if (this.isReady) this.call('game.gameplayStart', (sdk) => sdk.game.gameplayStart());
  }

  private emit(listeners: Set<() => void>, name: string): void {
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch (error) {
        this.log(`CrazyGames ${name} handler failed`, error);
      }
    }
  }

  private call(name: string, fn: (sdk: CrazyGamesSdk) => unknown): void {
    if (!this.sdk || !this.isReady) return;
    try {
      fn(this.sdk);
    } catch (error) {
      this.log(`CrazyGames ${name} failed`, error);
    }
  }
}

/** SDK error codes (docs, video ads): adsDisabled, unfilled, adblock, adCooldown, other. */
function failure(kind: AdKind, error: CrazyGamesError | undefined): AdOutcome {
  const code = typeof error?.code === 'string' ? error.code : 'other';
  const reason: AdFailure =
    code === 'unfilled' || code === 'adCooldown' ? 'unfilled' : code === 'adsDisabled' || code === 'adblock' ? 'unavailable' : 'error';
  return { ok: false, kind, reason, message: typeof error?.message === 'string' ? error.message : code };
}
