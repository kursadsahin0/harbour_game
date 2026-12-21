import { describe, expect, it, vi } from 'vitest';
import { GameDistributionPlatform } from './GameDistributionPlatform';
import type { GdBridge, GdEvent } from './gamedistribution';

function page(showAd?: (type?: string) => Promise<unknown>, queued: GdEvent[] = []) {
  const bridge: GdBridge = { q: [...queued], l: null };
  const sdk = showAd ? { showAd: vi.fn(showAd) } : undefined;
  return { bridge, sdk, global: { __lastHarborGd: bridge, gdsdk: sdk } };
}
const send = (b: GdBridge, name: string) => b.l?.({ name });

describe('GameDistributionPlatform', () => {
  it('without the GD page bridge there is no SDK and no ad call', async () => {
    const p = new GameDistributionPlatform({}, vi.fn());
    await p.init();
    expect(p.hasSdk).toBe(false);
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'no-sdk' });
  });

  it('replays events that came before the adapter, then listens live (pause and mute, resume)', async () => {
    const { bridge, global } = page(undefined, [{ name: 'SDK_READY' }, { name: 'SDK_GAME_PAUSE' }]);
    const p = new GameDistributionPlatform(global, vi.fn());
    const paused = vi.fn();
    const resumed = vi.fn();
    p.onPause(paused);
    p.onResume(resumed);
    await p.init();
    expect(bridge.q).toEqual([]);
    expect(paused).toHaveBeenCalledTimes(1);
    send(bridge, 'SDK_GAME_PAUSE'); // already paused: not twice
    send(bridge, 'SDK_GAME_START');
    send(bridge, 'SDK_GAME_START');
    expect(paused).toHaveBeenCalledTimes(1);
    expect(resumed).toHaveBeenCalledTimes(1);
  });

  it('a rewarded ad pays only after SDK_REWARDED_WATCH_COMPLETE', async () => {
    let bridgeRef: GdBridge | null = null;
    const { bridge, global } = page(async () => {
      send(bridgeRef!, 'SDK_GAME_PAUSE');
      send(bridgeRef!, 'SDK_REWARDED_WATCH_COMPLETE');
      send(bridgeRef!, 'SDK_GAME_START');
    });
    bridgeRef = bridge;
    const p = new GameDistributionPlatform(global, vi.fn());
    await p.init();
    expect(await p.showRewarded()).toEqual({ ok: true, kind: 'rewarded' });
    expect(global.gdsdk!.showAd).toHaveBeenCalledWith('rewarded');
  });

  it('a rewarded ad that resolves without the watch-complete event pays nothing; a rejection pays nothing', async () => {
    const ok = page(async () => undefined);
    const p = new GameDistributionPlatform(ok.global, vi.fn());
    await p.init();
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'not-completed' });
    const bad = page(() => Promise.reject(new Error('no fill')));
    const q = new GameDistributionPlatform(bad.global, vi.fn());
    await q.init();
    expect(await q.showRewarded()).toMatchObject({ ok: false, reason: 'unfilled' });
  });

  it('a watch-complete event outside a rewarded ad is ignored', async () => {
    let bridgeRef: GdBridge | null = null;
    const { bridge, global } = page(async () => undefined);
    bridgeRef = bridge;
    const p = new GameDistributionPlatform(global, vi.fn());
    await p.init();
    send(bridgeRef, 'SDK_REWARDED_WATCH_COMPLETE');
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'not-completed' });
  });

  it('a failed ad never leaves the game paused, and one ad runs at a time', async () => {
    let bridgeRef: GdBridge | null = null;
    let reject: (e: unknown) => void = () => {};
    const { bridge, global } = page(() => {
      send(bridgeRef!, 'SDK_GAME_PAUSE');
      return new Promise((_, r) => (reject = r));
    });
    bridgeRef = bridge;
    const p = new GameDistributionPlatform(global, vi.fn());
    await p.init();
    const first = p.showInterstitial();
    expect(p.isPaused).toBe(true);
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'busy' });
    reject(new Error('closed'));
    expect(await first).toMatchObject({ ok: false });
    expect(p.isPaused).toBe(false);
  });

  it('the first tap starts the game once and asks for the pre-roll (showAd without a type)', async () => {
    const { global } = page(async () => undefined);
    const p = new GameDistributionPlatform(global, vi.fn());
    await p.loaded();
    expect(p.gameStart()).toBe(true);
    expect(p.gameStart()).toBe(false);
    expect(global.gdsdk!.showAd).toHaveBeenCalledTimes(1);
    expect(global.gdsdk!.showAd).toHaveBeenCalledWith();
  });

  it('SDK_ERROR turns the SDK off (no rewarded button that cannot work)', async () => {
    let bridgeRef: GdBridge | null = null;
    const { bridge, global } = page(async () => undefined);
    bridgeRef = bridge;
    const p = new GameDistributionPlatform(global, vi.fn());
    await p.init();
    expect(p.hasSdk).toBe(true);
    send(bridgeRef, 'SDK_ERROR');
    expect(p.hasSdk).toBe(false);
    expect(await p.showRewarded()).toMatchObject({ ok: false, reason: 'no-sdk' });
  });

  it('loading reports keep the shared rules (whole, rising, none after loaded)', async () => {
    const p = new GameDistributionPlatform(page().global, vi.fn());
    expect(p.reportLoading(10.7)).toBe(10);
    expect(p.reportLoading(5)).toBeNull();
    await p.loaded();
    expect(p.isLoaded).toBe(true);
    expect(p.reportLoading(90)).toBeNull();
  });
});
