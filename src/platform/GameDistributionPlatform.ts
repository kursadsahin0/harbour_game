import { detectGdBridge, detectGdSdk, type GdEvent, type GdGlobals, type GdSdk } from './gamedistribution';
import type { AdKind, AdOutcome, PlatformAdapter, PlatformLog } from './PlatformAdapter';

/**
 * The GameDistribution adapter (P15, D-P15-12) of PlatformAdapter. Only this file calls the GD
 * SDK; it reads `gdsdk` from the given globals at call time (the SDK script loads asynchronously),
 * so tests pass mocks.
 *
 * Rules from the official docs (see gamedistribution.ts):
 * - pause AND mute on SDK_GAME_PAUSE, resume on SDK_GAME_START: turned into onPause/onResume,
 *   which main.ts binds to the shared PauseController ('platform' reason);
 * - a pre-roll is required: the adapter asks for one when the player starts the game (the first
 *   tap on the title screen, which is user input as the docs require). GD itself regulates how
 *   often an ad really plays;
 * - rewarded ads pay only when SDK_REWARDED_WATCH_COMPLETE arrived during that ad; a rejection or
 *   a resolve without that event pays nothing;
 * - GD has no loading or gameplay events, so reportLoading/loaded only keep the shared rules.
 */
export class GameDistributionPlatform implements PlatformAdapter {
  private initPromise: Promise<void> | null = null;
  private lastLoading = -1;
  private loadedPromise: Promise<void> | null = null;
  private loadedDone = false;
  private started = false;
  private paused = false;
  private sdkFailed = false;
  private adRunning: AdKind | null = null;
  private rewardWatched = false;
  private readonly pauseListeners = new Set<() => void>();
  private readonly resumeListeners = new Set<() => void>();

  constructor(
    private readonly global: GdGlobals | undefined,
    private readonly log: PlatformLog = () => {},
  ) {}

  /** The GD build page sets up the event bridge; without it (or after SDK_ERROR) there is no SDK. */
  get hasSdk(): boolean {
    return detectGdBridge(this.global) !== null && !this.sdkFailed;
  }

  get isLoaded(): boolean {
    return this.loadedDone;
  }

  get isGameStarted(): boolean {
    return this.started;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    const bridge = detectGdBridge(this.global);
    if (bridge) {
      bridge.l = (event) => this.onEvent(event);
      // Events that came before the adapter (a pre-roll pause, SDK_READY…), in order.
      for (const event of bridge.q.splice(0)) this.onEvent(event);
    }
    this.initPromise = Promise.resolve();
    return this.initPromise;
  }

  reportLoading(percentage: number): number | null {
    if (!Number.isFinite(percentage) || this.loadedPromise !== null) return null;
    const value = Math.max(0, Math.min(100, Math.floor(percentage)));
    if (value <= this.lastLoading) return null;
    this.lastLoading = value;
    return value;
  }

  loaded(): Promise<void> {
    if (this.loadedPromise) return this.loadedPromise;
    this.loadedPromise = this.init().then(() => {
      this.loadedDone = true;
    });
    return this.loadedPromise;
  }

  /** The player's first tap: the game starts, and GD gets its pre-roll request. */
  gameStart(): boolean {
    if (this.started) return false;
    this.started = true;
    void this.showInterstitial();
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
    const sdk: GdSdk | null = this.hasSdk ? detectGdSdk(this.global) : null;
    if (!sdk) return { ok: false, kind, reason: 'no-sdk' };
    if (this.adRunning !== null) return { ok: false, kind, reason: 'busy' };
    this.adRunning = kind;
    this.rewardWatched = false;
    try {
      await (kind === 'rewarded' ? sdk.showAd('rewarded') : sdk.showAd());
      if (kind === 'rewarded' && !this.rewardWatched) return { ok: false, kind, reason: 'not-completed' };
      return { ok: true, kind };
    } catch (error) {
      // No fill, ad blocker, interval not passed, rewarded flag off… never a reward.
      this.log(`GameDistribution ${kind} ad not shown`, error);
      return { ok: false, kind, reason: 'unfilled', message: error instanceof Error ? error.message : undefined };
    } finally {
      this.adRunning = null;
      this.rewardWatched = false;
      // An ad that paused the game and then failed must not leave it paused.
      this.setPaused(false);
    }
  }

  private onEvent(event: GdEvent | undefined): void {
    switch (event?.name) {
      case 'SDK_GAME_PAUSE':
        this.setPaused(true);
        break;
      case 'SDK_GAME_START':
        this.setPaused(false);
        break;
      case 'SDK_REWARDED_WATCH_COMPLETE':
        if (this.adRunning === 'rewarded') this.rewardWatched = true;
        break;
      case 'SDK_ERROR':
        this.sdkFailed = true;
        this.log(`GameDistribution SDK error${event.message ? `: ${event.message}` : ''}`);
        this.setPaused(false);
        break;
      default:
        break;
    }
  }

  private setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    for (const listener of [...(paused ? this.pauseListeners : this.resumeListeners)]) {
      try {
        listener();
      } catch (error) {
        this.log(`GameDistribution ${paused ? 'pause' : 'resume'} handler failed`, error);
      }
    }
  }
}
