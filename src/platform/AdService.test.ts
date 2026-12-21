import { describe, expect, it, vi } from 'vitest';
import { INTERSTITIAL_RULES } from '../data/ads';
import { AdService, rewardTxId, type AdPlatform } from './AdService';
import type { AdOutcome } from './PlatformAdapter';

/** Mock platform: these tests check the game's ad rules, not real ads. */
function platform(hasSdk = true) {
  const p = {
    hasSdk,
    showRewarded: vi.fn<() => Promise<AdOutcome>>(async () => ({ ok: true, kind: 'rewarded' })),
    showInterstitial: vi.fn<() => Promise<AdOutcome>>(async () => ({ ok: true, kind: 'interstitial' })),
  };
  return p satisfies AdPlatform;
}

const fail = (reason: 'not-completed' | 'error' | 'busy'): AdOutcome => ({ ok: false, kind: 'rewarded', reason });

describe('AdService rewarded', () => {
  it('grants once on success and uses up the daily limit', async () => {
    let now = 5000;
    const ads = new AdService(platform(), () => now);
    const grant = vi.fn(() => true);
    expect(ads.canOffer('dailyChestX2', 3)).toBe(true);
    expect(await ads.playRewarded('dailyChestX2', 3, grant)).toEqual({ ok: true });
    expect(grant).toHaveBeenCalledTimes(1);
    expect(ads.canOffer('dailyChestX2', 3)).toBe(false);
    expect(await ads.playRewarded('dailyChestX2', 3, grant)).toEqual({ ok: false, reason: 'limit' });
    expect(grant).toHaveBeenCalledTimes(1);
    expect(ads.snapshot()).toEqual({ day: 3, rewardedToday: { dailyChestX2: 1 }, lastInterstitialDay: null, lastRewardedClockMs: 5000 });
    now += 1;
  });

  it.each(['not-completed', 'error', 'busy'] as const)('no reward and no limit used when the ad answers %s', async (reason) => {
    const p = platform();
    p.showRewarded.mockResolvedValueOnce(fail(reason));
    const ads = new AdService(p, () => 0);
    const grant = vi.fn(() => true);
    expect(await ads.playRewarded('dailyChestX2', 1, grant)).toEqual({ ok: false, reason });
    expect(grant).not.toHaveBeenCalled();
    expect(ads.remaining('dailyChestX2', 1)).toBe(1);
  });

  it('a reward that cannot be paid keeps the limit', async () => {
    const ads = new AdService(platform(), () => 0);
    expect(await ads.playRewarded('dailyChestX2', 1, () => false)).toEqual({ ok: false, reason: 'grant-failed' });
    expect(ads.remaining('dailyChestX2', 1)).toBe(1);
  });

  it('no double reward from a double tap: the second request is refused while the first runs', async () => {
    const p = platform();
    let finish: (o: AdOutcome) => void = () => {};
    p.showRewarded.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const ads = new AdService(p, () => 0);
    const grant = vi.fn(() => true);
    const first = ads.playRewarded('dailyChestX2', 1, grant);
    expect(await ads.playRewarded('dailyChestX2', 1, grant)).toEqual({ ok: false, reason: 'busy' });
    finish({ ok: true, kind: 'rewarded' });
    expect(await first).toEqual({ ok: true });
    expect(grant).toHaveBeenCalledTimes(1);
    expect(p.showRewarded).toHaveBeenCalledTimes(1);
  });

  it('offers without a screen in the game are never played; no SDK means no button', async () => {
    const ads = new AdService(platform(), () => 0);
    expect(await ads.playRewarded('instantReturn', 1, () => true)).toEqual({ ok: false, reason: 'offer-unavailable' });
    expect(ads.canOffer('rushHour', 1)).toBe(false);
    expect(new AdService(platform(false), () => 0).canOffer('dailyChestX2', 1)).toBe(false);
  });

  it('limits reset with the day and survive save/restore', async () => {
    const ads = new AdService(platform(), () => 0);
    await ads.playRewarded('dailyChestX2', 4, () => true);
    const copy = new AdService(platform(), () => 0);
    copy.restore(JSON.parse(JSON.stringify(ads.snapshot())));
    expect(copy.remaining('dailyChestX2', 4)).toBe(0);
    expect(copy.remaining('dailyChestX2', 5)).toBe(1);
    expect(await copy.playRewarded('dailyChestX2', 5, () => true)).toEqual({ ok: true });
    expect(copy.snapshot().rewardedToday).toEqual({ dailyChestX2: 1 });
  });

  it('restore refuses bad data without changing anything', () => {
    const ads = new AdService(platform(), () => 0);
    const before = ads.snapshot();
    expect(() => ads.restore({ ...before, rewardedToday: { jackpot: 1 } as never })).toThrow();
    expect(() => ads.restore({ ...before, day: 0 })).toThrow();
    expect(() => ads.restore({ ...before, rewardedToday: { dailyChestX2: -1 } })).toThrow();
    expect(ads.snapshot()).toEqual(before);
  });

  it('the reward id is fixed per offer and day', () => {
    expect(rewardTxId('dailyChestX2', 7)).toBe('ad:dailyChestX2:7');
  });
});

describe('AdService interstitial rules (GDD 15 §25.3)', () => {
  const ok = { day: 10, storyClaimed: 6, blocked: false };

  it('follows the tutorial, spacing, rewarded-gap and blocked-moment rules', async () => {
    let now = 1_000_000;
    const p = platform();
    const ads = new AdService(p, () => now);
    expect(new AdService(platform(false), () => 0).interstitialBlock(ok)).toBe('no-sdk');
    expect(ads.interstitialBlock({ ...ok, storyClaimed: 5 })).toBe('tutorial');
    expect(ads.interstitialBlock({ ...ok, blocked: true })).toBe('blocked');
    expect(await ads.playInterstitial(ok)).toBe(true);
    expect(ads.interstitialBlock({ ...ok, day: 11 })).toBe('too-soon');
    expect(ads.interstitialBlock({ ...ok, day: 12 })).toBeNull();
    await ads.playRewarded('dailyChestX2', 12, () => true);
    expect(ads.interstitialBlock({ ...ok, day: 12 })).toBe('after-rewarded');
    now += INTERSTITIAL_RULES.minMsAfterRewarded;
    expect(ads.interstitialBlock({ ...ok, day: 12 })).toBeNull();
  });

  it('a failed interstitial does not count and never throws', async () => {
    const p = platform();
    p.showInterstitial.mockResolvedValueOnce({ ok: false, kind: 'interstitial', reason: 'not-completed' });
    const ads = new AdService(p, () => 0);
    expect(await ads.playInterstitial(ok)).toBe(false);
    expect(ads.snapshot().lastInterstitialDay).toBeNull();
    expect(ads.isBusy).toBe(false);
  });
});
