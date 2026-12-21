import { describe, expect, it, vi } from 'vitest';
import { AdService } from './AdService';
import { detectCrazyGames, type CrazyGamesAdCallbacks, type CrazyGamesSdk } from './crazygames';
import { CrazyGamesPlatform } from './CrazyGamesPlatform';
import { LocalPlatform } from './LocalPlatform';
import { PauseController } from './PauseController';

/**
 * Tests against a MOCK of the CrazyGames HTML5 SDK v3 (shape from the official docs). They prove
 * the adapter's rules; they are not a test of the real CrazyGames site, Preview tool or real ads.
 */
function mockSdk(env: string = 'local') {
  let resolveInit: () => void = () => {};
  let rejectInit: (e: unknown) => void = () => {};
  let lastCallbacks: CrazyGamesAdCallbacks = {};
  const sdk = {
    environment: 'uninitialized',
    init: vi.fn(
      () =>
        new Promise<void>((res, rej) => {
          resolveInit = () => {
            sdk.environment = env;
            res();
          };
          rejectInit = rej;
        }),
    ),
    game: {
      loadingStart: vi.fn(),
      loadingStop: vi.fn(),
      gameplayStart: vi.fn(),
      gameplayStop: vi.fn(),
    },
    ad: {
      requestAd: vi.fn((_type: 'midgame' | 'rewarded', callbacks: CrazyGamesAdCallbacks) => {
        lastCallbacks = callbacks;
      }),
    },
  };
  return {
    sdk,
    finishInit: () => resolveInit(),
    failInit: (e: unknown) => rejectInit(e),
    ad: () => lastCallbacks,
  };
}

async function readyPlatform(env = 'local') {
  const m = mockSdk(env);
  const log = vi.fn();
  const p = new CrazyGamesPlatform(m.sdk as unknown as CrazyGamesSdk, log);
  const init = p.init();
  m.finishInit();
  await init;
  return { ...m, p, log };
}

/** A platform that has loaded and started gameplay, as in main.ts + BootScene. */
async function playingPlatform() {
  const r = await readyPlatform();
  r.p.reportLoading(0);
  await r.p.loaded();
  r.p.gameStart();
  return r;
}

describe('detectCrazyGames', () => {
  it('finds the SDK by its init and refuses anything else', () => {
    expect(detectCrazyGames({ CrazyGames: { SDK: mockSdk().sdk } })).not.toBeNull();
    expect(detectCrazyGames(undefined)).toBeNull();
    expect(detectCrazyGames({})).toBeNull();
    expect(detectCrazyGames({ CrazyGames: {} })).toBeNull();
    expect(detectCrazyGames({ CrazyGames: { SDK: { game: {} } } })).toBeNull();
    expect(detectCrazyGames({ CrazyGames: 'sdk' })).toBeNull();
  });

  it('never reads game or ad before init (the real SDK throws sdkNotInitialized there)', async () => {
    const m = mockSdk();
    let initialised = false;
    const guarded = {
      get environment() {
        return m.sdk.environment;
      },
      init: async () => {
        const done = m.sdk.init();
        m.finishInit();
        await done;
        initialised = true;
      },
      get game() {
        if (!initialised) throw { code: 'sdkNotInitialized', message: 'not initialised' };
        return m.sdk.game;
      },
      get ad() {
        if (!initialised) throw { code: 'sdkNotInitialized', message: 'not initialised' };
        return m.sdk.ad;
      },
    };
    const sdk = detectCrazyGames({ CrazyGames: { SDK: guarded } });
    expect(sdk).not.toBeNull();
    const p = new CrazyGamesPlatform(sdk);
    expect(p.reportLoading(0)).toBe(0);
    await expect(p.showRewarded()).resolves.toMatchObject({ ok: false, reason: 'not-loaded' });
    await p.loaded();
    expect(p.isReady).toBe(true);
    expect(m.sdk.game.loadingStart).toHaveBeenCalledTimes(1);
    expect(m.sdk.game.loadingStop).toHaveBeenCalledTimes(1);
  });

  it('an SDK without the v3 modules after init is not used', async () => {
    const m = mockSdk();
    const broken = {
      init: m.sdk.init,
      get environment() {
        return m.sdk.environment; // 'local' once init resolves
      },
      game: {},
      ad: m.sdk.ad,
    };
    const p = new CrazyGamesPlatform(broken as unknown as CrazyGamesSdk, vi.fn());
    const init = p.init();
    m.finishInit();
    await init;
    expect(m.sdk.environment).toBe('local');
    expect(p.hasSdk).toBe(false);
  });
});

describe('CrazyGamesPlatform without the SDK (script blocked or failed)', () => {
  it('runs the lifecycle as no-ops and refuses ads', async () => {
    const p = new CrazyGamesPlatform(null);
    expect(p.hasSdk).toBe(false);
    await p.init();
    expect(p.reportLoading(0)).toBe(0);
    await p.loaded();
    expect(p.isLoaded).toBe(true);
    expect(p.gameStart()).toBe(true);
    expect(p.isGameStarted).toBe(true);
    await expect(p.showRewarded()).resolves.toEqual({ ok: false, kind: 'rewarded', reason: 'no-sdk' });
    await expect(p.showInterstitial()).resolves.toEqual({ ok: false, kind: 'interstitial', reason: 'no-sdk' });
  });

  it('a failing init does not crash and leaves the game without the SDK', async () => {
    const m = mockSdk();
    const log = vi.fn();
    const p = new CrazyGamesPlatform(m.sdk as unknown as CrazyGamesSdk, log);
    const init = p.init();
    m.failInit({ code: 'other', message: 'boom' });
    await expect(init).resolves.toBeUndefined();
    expect(p.hasSdk).toBe(false);
    expect(log).toHaveBeenCalled();
    await p.loaded();
    p.gameStart();
    expect(m.sdk.game.gameplayStart).not.toHaveBeenCalled();
    await expect(p.showRewarded()).resolves.toMatchObject({ ok: false, reason: 'no-sdk' });
  });

  it('the "disabled" environment (foreign domain) is treated as no SDK: no calls that would throw', async () => {
    const { p, sdk } = await readyPlatform('disabled');
    expect(p.hasSdk).toBe(false);
    p.reportLoading(0);
    await p.loaded();
    p.gameStart();
    expect(sdk.game.loadingStart).not.toHaveBeenCalled();
    expect(sdk.game.gameplayStart).not.toHaveBeenCalled();
    await expect(p.showRewarded()).resolves.toMatchObject({ ok: false, reason: 'no-sdk' });
    expect(sdk.ad.requestAd).not.toHaveBeenCalled();
  });
});

describe('CrazyGamesPlatform lifecycle', () => {
  it('init is called once and shared', async () => {
    const m = mockSdk();
    const p = new CrazyGamesPlatform(m.sdk as unknown as CrazyGamesSdk);
    const a = p.init();
    const b = p.init();
    expect(a).toBe(b);
    m.finishInit();
    await a;
    expect(m.sdk.init).toHaveBeenCalledTimes(1);
    expect(p.isReady).toBe(true);
  });

  it('nothing reaches the SDK before init resolves; loadingStart goes out once ready', async () => {
    const m = mockSdk();
    const p = new CrazyGamesPlatform(m.sdk as unknown as CrazyGamesSdk);
    expect(p.reportLoading(0)).toBe(0);
    expect(p.reportLoading(10)).toBe(10);
    expect(m.sdk.game.loadingStart).not.toHaveBeenCalled();
    m.finishInit();
    await p.init();
    expect(m.sdk.game.loadingStart).toHaveBeenCalledTimes(1);
  });

  it('no ad before the SDK is ready', async () => {
    const m = mockSdk();
    const p = new CrazyGamesPlatform(m.sdk as unknown as CrazyGamesSdk);
    await expect(p.showRewarded()).resolves.toEqual({ ok: false, kind: 'rewarded', reason: 'not-loaded' });
    expect(m.sdk.ad.requestAd).not.toHaveBeenCalled();
  });

  it('loaded() sends loadingStop once; gameStart sends gameplayStart once, after loading', async () => {
    const { p, sdk } = await readyPlatform();
    expect(p.gameStart()).toBe(true); // asked early (BootScene before loaded)
    expect(sdk.game.gameplayStart).not.toHaveBeenCalled();
    p.reportLoading(0);
    expect(sdk.game.loadingStart).toHaveBeenCalledTimes(1);
    await Promise.all([p.loaded(), p.loaded()]);
    expect(sdk.game.loadingStop).toHaveBeenCalledTimes(1);
    expect(sdk.game.gameplayStart).toHaveBeenCalledTimes(1);
    expect(p.gameStart()).toBe(false);
    expect(sdk.game.gameplayStart).toHaveBeenCalledTimes(1);
    expect(p.reportLoading(90)).toBeNull(); // nothing after loaded
  });

  it('a throwing SDK call is logged, never thrown into the game', async () => {
    const { p, sdk, log } = await readyPlatform();
    sdk.game.loadingStart.mockImplementation(() => {
      throw new Error('sdk');
    });
    expect(() => p.reportLoading(0)).not.toThrow();
    expect(log).toHaveBeenCalled();
  });
});

describe('CrazyGamesPlatform rewarded ads', () => {
  it('rewards only on adFinished, pausing gameplay and the game while the ad plays', async () => {
    const { p, sdk, ad } = await playingPlatform();
    const pause = new PauseController();
    p.onPause(() => pause.pause('platform'));
    p.onResume(() => pause.resume('platform'));

    const result = p.showRewarded();
    expect(sdk.ad.requestAd).toHaveBeenCalledWith('rewarded', expect.any(Object));
    expect(typeof ad().adError).toBe('function'); // always passed (docs)
    expect(pause.isPaused).toBe(false); // requesting is not playing: no pause yet
    ad().adStarted?.();
    expect(pause.isPaused).toBe(true);
    expect(sdk.game.gameplayStop).toHaveBeenCalledTimes(1);
    ad().adFinished?.();
    await expect(result).resolves.toEqual({ ok: true, kind: 'rewarded' });
    expect(pause.isPaused).toBe(false);
    expect(sdk.game.gameplayStart).toHaveBeenCalledTimes(2); // game start + after the ad
    expect(p.runningAd).toBeNull();
  });

  it.each([
    ['unfilled', 'unfilled'],
    ['adCooldown', 'unfilled'],
    ['adblock', 'unavailable'],
    ['adsDisabled', 'unavailable'],
    ['other', 'error'],
  ] as const)('adError %s pays nothing (reason %s)', async (code, reason) => {
    const { p, ad } = await playingPlatform();
    const result = p.showRewarded();
    ad().adError?.({ code, message: 'x' });
    await expect(result).resolves.toEqual({ ok: false, kind: 'rewarded', reason, message: 'x' });
  });

  it('after adsDisabled or adblock the ad offer is withdrawn for the session; unfilled keeps it', async () => {
    for (const code of ['adsDisabled', 'adblock']) {
      const { p, ad } = await playingPlatform();
      const r = p.showRewarded();
      ad().adError?.({ code });
      await r;
      expect(p.hasSdk).toBe(false);
      expect(new AdService(p, () => 0).canOffer('dailyChestX2', 1)).toBe(false);
    }
    const { p, ad } = await playingPlatform();
    const r = p.showRewarded();
    ad().adError?.({ code: 'unfilled' });
    await r;
    expect(p.hasSdk).toBe(true);
  });

  it('an ad that started and then errors (closed early) pays nothing and resumes the game', async () => {
    const { p, ad } = await playingPlatform();
    const pause = new PauseController();
    p.onPause(() => pause.pause('platform'));
    p.onResume(() => pause.resume('platform'));
    const result = p.showRewarded();
    ad().adStarted?.();
    ad().adError?.({ code: 'other', message: 'closed' });
    await expect(result).resolves.toMatchObject({ ok: false, reason: 'error' });
    expect(pause.isPaused).toBe(false);
  });

  it('an unfilled ad never paused the game', async () => {
    const { p, ad } = await playingPlatform();
    const onPause = vi.fn();
    const onResume = vi.fn();
    p.onPause(onPause);
    p.onResume(onResume);
    const result = p.showRewarded();
    ad().adError?.({ code: 'unfilled', message: 'No ad available' });
    await result;
    expect(onPause).not.toHaveBeenCalled();
    expect(onResume).not.toHaveBeenCalled();
  });

  it('late or repeated callbacks cannot change the answer or pay twice', async () => {
    const { p, ad } = await playingPlatform();
    const result = p.showRewarded();
    const cbs = ad();
    cbs.adError?.({ code: 'unfilled' });
    cbs.adFinished?.();
    cbs.adFinished?.();
    await expect(result).resolves.toMatchObject({ ok: false, reason: 'unfilled' });
  });

  it('a throwing requestAd is an error, not a crash, and frees the ad slot', async () => {
    const { p, sdk } = await playingPlatform();
    sdk.ad.requestAd.mockImplementationOnce(() => {
      throw new Error('sdk');
    });
    await expect(p.showRewarded()).resolves.toMatchObject({ ok: false, reason: 'error' });
    expect(p.runningAd).toBeNull();
  });

  it('refuses a second ad while one is running', async () => {
    const { p, sdk, ad } = await playingPlatform();
    const first = p.showRewarded();
    await expect(p.showRewarded()).resolves.toEqual({ ok: false, kind: 'rewarded', reason: 'busy' });
    await expect(p.showInterstitial()).resolves.toEqual({ ok: false, kind: 'interstitial', reason: 'busy' });
    expect(sdk.ad.requestAd).toHaveBeenCalledTimes(1);
    ad().adFinished?.();
    await first;
    const second = p.showRewarded();
    expect(sdk.ad.requestAd).toHaveBeenCalledTimes(2);
    ad().adFinished?.();
    await expect(second).resolves.toMatchObject({ ok: true });
  });
});

describe('CrazyGamesPlatform interstitial (supported, not wired into the game)', () => {
  it('maps to a midgame ad and reports completion', async () => {
    const { p, sdk, ad } = await playingPlatform();
    const result = p.showInterstitial();
    expect(sdk.ad.requestAd).toHaveBeenCalledWith('midgame', expect.any(Object));
    ad().adStarted?.();
    ad().adFinished?.();
    await expect(result).resolves.toEqual({ ok: true, kind: 'interstitial' });
  });
});

// The player's own mute across a platform pause is kept by bindScenePause (pause.test.ts).
describe('CrazyGamesPlatform pause events', () => {
  it('unsubscribe stops pause events', async () => {
    const { p, ad } = await playingPlatform();
    const onPause = vi.fn();
    const off = p.onPause(onPause);
    off();
    const result = p.showRewarded();
    ad().adStarted?.();
    ad().adFinished?.();
    await result;
    expect(onPause).not.toHaveBeenCalled();
  });

  it('a throwing pause handler does not break the ad', async () => {
    const { p, ad } = await playingPlatform();
    p.onPause(() => {
      throw new Error('handler');
    });
    const result = p.showRewarded();
    ad().adStarted?.();
    ad().adFinished?.();
    await expect(result).resolves.toMatchObject({ ok: true });
  });
});

describe('LocalPlatform', () => {
  it('has no SDK, never shows ads and keeps the lifecycle rules', async () => {
    const p = new LocalPlatform();
    expect(p.hasSdk).toBe(false);
    await p.init();
    expect(p.reportLoading(0)).toBe(0);
    expect(p.reportLoading(0)).toBeNull();
    await p.loaded();
    expect(p.isLoaded).toBe(true);
    expect(p.reportLoading(50)).toBeNull();
    expect(p.gameStart()).toBe(true);
    expect(p.gameStart()).toBe(false);
    await expect(p.showRewarded()).resolves.toEqual({ ok: false, kind: 'rewarded', reason: 'no-sdk' });
    await expect(p.showInterstitial()).resolves.toEqual({ ok: false, kind: 'interstitial', reason: 'no-sdk' });
  });
});

describe('AdService on the CrazyGames adapter (Daily Chest ×2)', () => {
  it('pays the chest only when the ad finished; an error keeps today\'s use', async () => {
    const { p, ad } = await playingPlatform();
    const ads = new AdService(p, () => 1000);
    const grant = vi.fn(() => true);
    expect(ads.canOffer('dailyChestX2', 2)).toBe(true);

    const failed = ads.playRewarded('dailyChestX2', 2, grant);
    ad().adError?.({ code: 'unfilled', message: 'No ad available' });
    await expect(failed).resolves.toMatchObject({ ok: false });
    expect(grant).not.toHaveBeenCalled();
    expect(ads.canOffer('dailyChestX2', 2)).toBe(true);

    const paid = ads.playRewarded('dailyChestX2', 2, grant);
    ad().adStarted?.();
    ad().adFinished?.();
    await expect(paid).resolves.toEqual({ ok: true });
    expect(grant).toHaveBeenCalledTimes(1);
    expect(ads.canOffer('dailyChestX2', 2)).toBe(false);
  });

  it('offers nothing before init and nothing in the disabled environment', async () => {
    const m = mockSdk();
    const early = new CrazyGamesPlatform(m.sdk as unknown as CrazyGamesSdk);
    const grant = vi.fn(() => true);
    const ads = new AdService(early, () => 0);
    await expect(ads.playRewarded('dailyChestX2', 1, grant)).resolves.toMatchObject({ ok: false });
    expect(grant).not.toHaveBeenCalled();

    const { p } = await readyPlatform('disabled');
    expect(new AdService(p, () => 0).canOffer('dailyChestX2', 1)).toBe(false);
  });
});
