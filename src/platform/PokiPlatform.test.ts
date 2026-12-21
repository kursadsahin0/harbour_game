import { describe, expect, it, vi } from 'vitest';
import { AdService } from './AdService';
import { detectPoki, preventPageJump, type PokiSdk } from './poki';
import { PokiPlatform } from './PokiPlatform';

function mockSdk(over: Partial<PokiSdk> = {}): PokiSdk {
  return {
    init: vi.fn(async () => undefined),
    gameLoadingFinished: vi.fn(),
    gameplayStart: vi.fn(),
    gameplayStop: vi.fn(),
    commercialBreak: vi.fn(async (onStart?: () => void) => onStart?.()),
    rewardedBreak: vi.fn(async (onStart?: () => void) => {
      onStart?.();
      return true;
    }),
    ...over,
  } as never;
}

describe('PokiPlatform', () => {
  it('detects only a complete SDK object', () => {
    expect(detectPoki({})).toBeNull();
    expect(detectPoki({ PokiSDK: { init: () => 0 } })).toBeNull();
    expect(detectPoki({ PokiSDK: mockSdk() })).not.toBeNull();
  });

  it('init, loading finished, then gameplayStart on the first tap (once)', async () => {
    const sdk = mockSdk();
    const p = new PokiPlatform(sdk, vi.fn());
    expect(p.gameStart()).toBe(true);
    expect(sdk.gameplayStart).not.toHaveBeenCalled();
    await p.loaded();
    expect(sdk.init).toHaveBeenCalledTimes(1);
    expect(sdk.gameLoadingFinished).toHaveBeenCalledTimes(1);
    expect(sdk.gameplayStart).toHaveBeenCalledTimes(1);
    expect(p.gameStart()).toBe(false);
  });

  it('a failed init still loads the game, without ads', async () => {
    const sdk = mockSdk({ init: vi.fn(async () => Promise.reject(new Error('blocked'))) });
    const p = new PokiPlatform(sdk, vi.fn());
    await p.loaded();
    expect(p.isLoaded).toBe(true);
    expect(p.hasSdk).toBe(false);
    expect(sdk.gameLoadingFinished).not.toHaveBeenCalled();
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'no-sdk' });
  });

  it('a break stops gameplay, pauses only while an ad plays, and starts gameplay again', async () => {
    const sdk = mockSdk();
    const p = new PokiPlatform(sdk, vi.fn());
    const order: string[] = [];
    p.onPause(() => order.push('pause'));
    p.onResume(() => order.push('resume'));
    vi.mocked(sdk.gameplayStop).mockImplementation(() => order.push('stop'));
    vi.mocked(sdk.gameplayStart).mockImplementation(() => order.push('start'));
    p.gameStart();
    await p.loaded();
    order.length = 0;
    expect(await p.showInterstitial()).toEqual({ ok: true, kind: 'interstitial' });
    expect(order).toEqual(['stop', 'pause', 'resume', 'start']);
  });

  it('a commercial break with no ad is not counted as shown and does not pause', async () => {
    const sdk = mockSdk({ commercialBreak: vi.fn(async () => undefined) });
    const p = new PokiPlatform(sdk, vi.fn());
    const paused = vi.fn();
    p.onPause(paused);
    await p.loaded();
    expect(await p.showInterstitial()).toMatchObject({ ok: false, reason: 'unfilled' });
    expect(paused).not.toHaveBeenCalled();
  });

  it('a rewarded break pays only when it resolves true', async () => {
    const no = mockSdk({ rewardedBreak: vi.fn(async (s?: () => void) => (s?.(), false)) });
    const p = new PokiPlatform(no, vi.fn());
    await p.loaded();
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'not-completed' });
    const yes = new PokiPlatform(mockSdk(), vi.fn());
    await yes.loaded();
    expect(await yes.showRewarded()).toEqual({ ok: true, kind: 'rewarded' });
    const err = new PokiPlatform(mockSdk({ rewardedBreak: vi.fn(async () => Promise.reject(new Error('x'))) }), vi.fn());
    await err.loaded();
    expect(await err.showRewarded()).toMatchObject({ ok: false, reason: 'error' });
  });

  it('Poki manages ad frequency: AdService drops its own timers but keeps the tutorial rule', async () => {
    const p = new PokiPlatform(mockSdk(), vi.fn());
    await p.loaded();
    let now = 0;
    const ads = new AdService(p, () => (now += 1000));
    expect(await ads.playInterstitial({ day: 5, storyClaimed: 9, blocked: false })).toBe(true);
    // The next day again: the game's "2 days apart" timer would refuse; on Poki it is Poki's call.
    expect(ads.interstitialBlock({ day: 6, storyClaimed: 9, blocked: false })).toBeNull();
    expect(ads.interstitialBlock({ day: 6, storyClaimed: 0, blocked: false })).toBe('tutorial');
    expect(ads.interstitialBlock({ day: 6, storyClaimed: 9, blocked: true })).toBe('blocked');
  });

  it('prevents page jumps from arrows, space and the wheel', () => {
    const handlers: Record<string, (ev: Event) => void> = {};
    const target = { addEventListener: (type: string, fn: (ev: Event) => void) => (handlers[type] = fn) };
    expect(preventPageJump(target as never)).toBe(true);
    const key = (k: string) => {
      const ev = { key: k, preventDefault: vi.fn() };
      handlers.keydown!(ev as never);
      return ev.preventDefault.mock.calls.length;
    };
    expect(key('ArrowUp')).toBe(1);
    expect(key(' ')).toBe(1);
    expect(key('a')).toBe(0);
    const wheel = { preventDefault: vi.fn() };
    handlers.wheel!(wheel as never);
    expect(wheel.preventDefault).toHaveBeenCalled();
  });
});
