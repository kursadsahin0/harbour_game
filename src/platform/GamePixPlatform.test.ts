import { describe, expect, it, vi } from 'vitest';
import { detectGamePix, type GamePixAdResult, type GamePixSdk } from './gamepix';
import { GamePixPlatform } from './GamePixPlatform';

/**
 * Tests against a MOCK of the GamePix SDK v3 (shape from the official guide). They prove the
 * adapter's rules; they are not a test of the real GamePix Player or of real ads.
 */
function mockSdk() {
  const handlers = { pause: new Set<() => void>(), resume: new Set<() => void>() };
  let resolveLoaded: () => void = () => {};
  const sdk = {
    lifecycle: {
      loading: vi.fn(),
      loaded: vi.fn(() => new Promise<void>((r) => (resolveLoaded = r))),
      gameStart: vi.fn(() => true),
    },
    events: {
      on: vi.fn((e: 'pause' | 'resume', cb: () => void) => {
        handlers[e].add(cb);
        return () => handlers[e].delete(cb);
      }),
      off: vi.fn((e: 'pause' | 'resume', cb: () => void) => void handlers[e].delete(cb)),
    },
    ads: {
      reward: vi.fn<() => Promise<GamePixAdResult>>(async () => ({ success: true })),
      interstitial: vi.fn<() => Promise<GamePixAdResult>>(async () => ({ success: true })),
    },
  };
  return {
    sdk,
    finishLoading: () => resolveLoaded(),
    emit: (e: 'pause' | 'resume') => [...handlers[e]].forEach((h) => h()),
    handlers,
  };
}

async function loadedPlatform() {
  const m = mockSdk();
  const p = new GamePixPlatform(m.sdk as unknown as GamePixSdk);
  const done = p.loaded();
  m.finishLoading();
  await done;
  return { ...m, p };
}

describe('detectGamePix', () => {
  it('finds a v3-shaped SDK and refuses anything else', () => {
    expect(detectGamePix({ GamePix: mockSdk().sdk })).not.toBeNull();
    expect(detectGamePix(undefined)).toBeNull();
    expect(detectGamePix({})).toBeNull();
    expect(detectGamePix({ GamePix: { lifecycle: {} } })).toBeNull();
    expect(detectGamePix({ GamePix: 'sdk' })).toBeNull();
  });
});

describe('GamePixPlatform init (P12.1)', () => {
  it('needs no init step: init() resolves at once and calls nothing on the SDK', async () => {
    const m = mockSdk();
    const p = new GamePixPlatform(m.sdk as unknown as GamePixSdk);
    await expect(p.init()).resolves.toBeUndefined();
    expect(m.sdk.lifecycle.loading).not.toHaveBeenCalled();
    expect(m.sdk.lifecycle.loaded).not.toHaveBeenCalled();
    expect(m.sdk.lifecycle.gameStart).not.toHaveBeenCalled();
  });
});

describe('GamePixPlatform without the SDK', () => {
  it('runs the whole lifecycle as no-ops and refuses ads without calling anything', async () => {
    const p = new GamePixPlatform(null);
    expect(p.hasSdk).toBe(false);
    expect(p.reportLoading(30)).toBe(30);
    await p.loaded();
    expect(p.isLoaded).toBe(true);
    expect(p.gameStart()).toBe(true);
    expect(p.isGameStarted).toBe(true);
    expect(p.onPause(() => {})).toBeTypeOf('function');
    expect(await p.showRewarded()).toEqual({ ok: false, kind: 'rewarded', reason: 'no-sdk' });
    expect(await p.showInterstitial()).toEqual({ ok: false, kind: 'interstitial', reason: 'no-sdk' });
  });
});

describe('GamePixPlatform lifecycle (mock SDK)', () => {
  it('loading: whole numbers 0–100, only rising, nothing after loaded()', async () => {
    const m = mockSdk();
    const p = new GamePixPlatform(m.sdk as unknown as GamePixSdk);
    p.reportLoading(0);
    p.reportLoading(12.7);
    p.reportLoading(5);
    p.reportLoading(12.2);
    p.reportLoading(250);
    p.reportLoading(Number.NaN);
    expect(m.sdk.lifecycle.loading.mock.calls.map((c) => c[0])).toEqual([0, 12, 100]);
    const done = p.loaded();
    expect(p.reportLoading(100)).toBeNull();
    m.finishLoading();
    await done;
  });

  it('loaded(): sends 100 first, signals exactly once, same promise for every caller', async () => {
    const m = mockSdk();
    const p = new GamePixPlatform(m.sdk as unknown as GamePixSdk);
    p.reportLoading(40);
    const a = p.loaded();
    const b = p.loaded();
    expect(a).toBe(b);
    expect(m.sdk.lifecycle.loading.mock.calls.at(-1)?.[0]).toBe(100);
    expect(p.isLoaded).toBe(false);
    m.finishLoading();
    await a;
    await p.loaded();
    expect(m.sdk.lifecycle.loaded).toHaveBeenCalledTimes(1);
    expect(p.isLoaded).toBe(true);
  });

  it('a failing loaded() does not block the game', async () => {
    const m = mockSdk();
    m.sdk.lifecycle.loaded.mockImplementation(() => Promise.reject(new Error('player gone')));
    const log = vi.fn();
    const p = new GamePixPlatform(m.sdk as unknown as GamePixSdk, log);
    await expect(p.loaded()).resolves.toBeUndefined();
    expect(p.isLoaded).toBe(true);
    expect(log).toHaveBeenCalled();
  });

  it('a throwing loading() is logged, not thrown', () => {
    const m = mockSdk();
    m.sdk.lifecycle.loading.mockImplementation(() => {
      throw new Error('x');
    });
    const p = new GamePixPlatform(m.sdk as unknown as GamePixSdk, () => {});
    expect(() => p.reportLoading(10)).not.toThrow();
  });

  it('gameStart(): never before loaded() completed, and only once', async () => {
    const m = mockSdk();
    const p = new GamePixPlatform(m.sdk as unknown as GamePixSdk);
    expect(p.gameStart()).toBe(true);
    expect(m.sdk.lifecycle.gameStart).not.toHaveBeenCalled();
    const done = p.loaded();
    expect(m.sdk.lifecycle.gameStart).not.toHaveBeenCalled();
    m.finishLoading();
    await done;
    expect(m.sdk.lifecycle.gameStart).toHaveBeenCalledTimes(1);
    expect(p.gameStart()).toBe(false);
    expect(m.sdk.lifecycle.gameStart).toHaveBeenCalledTimes(1);
  });

  it('gameStart() after loaded() goes out at once', async () => {
    const { p, sdk } = await loadedPlatform();
    expect(sdk.lifecycle.gameStart).not.toHaveBeenCalled();
    p.gameStart();
    expect(sdk.lifecycle.gameStart).toHaveBeenCalledTimes(1);
  });
});

describe('GamePixPlatform pause/resume events (mock SDK)', () => {
  it('forwards pause and resume, survives a throwing handler, and unsubscribes', async () => {
    const m = mockSdk();
    const p = new GamePixPlatform(m.sdk as unknown as GamePixSdk, () => {});
    const seen: string[] = [];
    const offPause = p.onPause(() => seen.push('pause'));
    p.onResume(() => {
      seen.push('resume');
      throw new Error('handler bug');
    });
    m.emit('pause');
    m.emit('pause');
    expect(() => m.emit('resume')).not.toThrow();
    expect(seen).toEqual(['pause', 'pause', 'resume']);
    offPause();
    m.emit('pause');
    expect(seen).toEqual(['pause', 'pause', 'resume']);
    expect(m.sdk.events.off).toHaveBeenCalledTimes(1);
  });
});

describe('GamePixPlatform ads (mock SDK)', () => {
  it('refuses ads before loaded() completed', async () => {
    const m = mockSdk();
    const p = new GamePixPlatform(m.sdk as unknown as GamePixSdk);
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'not-loaded' });
    expect(m.sdk.ads.reward).not.toHaveBeenCalled();
  });

  it('rewarded: ok only for success === true', async () => {
    const { p, sdk } = await loadedPlatform();
    expect(await p.showRewarded()).toEqual({ ok: true, kind: 'rewarded' });
    sdk.ads.reward.mockResolvedValueOnce({ success: false, message: 'closed' });
    expect(await p.showRewarded()).toEqual({ ok: false, kind: 'rewarded', reason: 'not-completed', message: 'closed' });
    sdk.ads.reward.mockResolvedValueOnce({ success: 'true' } as unknown as GamePixAdResult);
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'not-completed' });
    sdk.ads.reward.mockResolvedValueOnce(undefined as unknown as GamePixAdResult);
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'not-completed' });
    sdk.ads.reward.mockRejectedValueOnce(new Error('network'));
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'error' });
  });

  it('interstitial failure is reported and the next ad can run', async () => {
    const { p, sdk } = await loadedPlatform();
    sdk.ads.interstitial.mockResolvedValueOnce({ success: false, message: 'nofill' });
    expect(await p.showInterstitial()).toMatchObject({ ok: false, reason: 'not-completed' });
    sdk.ads.interstitial.mockRejectedValueOnce(new Error('x'));
    expect(await p.showInterstitial()).toMatchObject({ ok: false, reason: 'error' });
    expect(p.runningAd).toBeNull();
    expect(await p.showInterstitial()).toMatchObject({ ok: true });
  });

  it('one ad at a time: a second request while one runs is refused, not sent', async () => {
    const { p, sdk } = await loadedPlatform();
    let finish: (r: GamePixAdResult) => void = () => {};
    sdk.ads.reward.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const first = p.showRewarded();
    expect(p.runningAd).toBe('rewarded');
    expect(await p.showInterstitial()).toMatchObject({ ok: false, reason: 'busy' });
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'busy' });
    expect(sdk.ads.interstitial).not.toHaveBeenCalled();
    expect(sdk.ads.reward).toHaveBeenCalledTimes(1);
    finish({ success: true });
    expect(await first).toMatchObject({ ok: true });
    expect(p.runningAd).toBeNull();
  });
});
