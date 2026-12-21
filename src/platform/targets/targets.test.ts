import { describe, expect, it, vi } from 'vitest';
import { CrazyGamesPlatform } from '../CrazyGamesPlatform';
import { GamePixPlatform } from '../GamePixPlatform';
import { LocalPlatform } from '../LocalPlatform';
import * as crazygames from './crazygames';
import * as gamedistribution from './gamedistribution';
import * as poki from './poki';
import { GameDistributionPlatform } from '../GameDistributionPlatform';
import { PokiPlatform } from '../PokiPlatform';
import * as gamepix from './gamepix';
import * as local from './local';
import { isPlatformTarget, PLATFORM_TARGETS, type PlatformTargetModule } from './types';
import * as bound from '@platform-target';

/** Build-time adapter selection (P12.1): each target module makes its own adapter and reads only its own SDK. */

const modules: Record<string, PlatformTargetModule> = { local, gamepix, crazygames, gamedistribution, poki };

describe('platform targets', () => {
  it('there are exactly five targets, each with a module (P15 added GameDistribution and Poki)', () => {
    expect([...PLATFORM_TARGETS]).toEqual(['local', 'gamepix', 'crazygames', 'gamedistribution', 'poki']);
    for (const t of PLATFORM_TARGETS) expect(modules[t]!.PLATFORM_TARGET).toBe(t);
    expect(isPlatformTarget('yandex')).toBe(false);
    expect(isPlatformTarget('production')).toBe(false);
  });

  it('gamedistribution makes the GD adapter and reads no other SDK global', () => {
    const trap = new Proxy({}, { get() { throw new Error('read another SDK'); } });
    const p = gamedistribution.createPlatform({ GamePix: trap, CrazyGames: trap, PokiSDK: trap }, vi.fn());
    expect(p).toBeInstanceOf(GameDistributionPlatform);
    expect(p.hasSdk).toBe(false);
  });

  it('poki makes the Poki adapter and reads no other SDK global', () => {
    const trap = new Proxy({}, { get() { throw new Error('read another SDK'); } });
    const p = poki.createPlatform({ GamePix: trap, CrazyGames: trap, gdsdk: trap }, vi.fn());
    expect(p).toBeInstanceOf(PokiPlatform);
    expect(p.hasSdk).toBe(false);
  });

  it('local makes the LocalPlatform and ignores any SDK on the page', () => {
    const p = local.createPlatform({ GamePix: {}, CrazyGames: {} }, vi.fn());
    expect(p).toBeInstanceOf(LocalPlatform);
    expect(p.hasSdk).toBe(false);
  });

  it('gamepix makes the GamePix adapter and does not read the CrazyGames global', () => {
    const crazy = { get SDK() { throw new Error('read CrazyGames'); } };
    const p = gamepix.createPlatform({ CrazyGames: crazy }, vi.fn());
    expect(p).toBeInstanceOf(GamePixPlatform);
    expect(p.hasSdk).toBe(false);
  });

  it('crazygames makes the CrazyGames adapter and does not read the GamePix global', () => {
    const gp = new Proxy({}, { get() { throw new Error('read GamePix'); } });
    const p = crazygames.createPlatform({ GamePix: gp }, vi.fn());
    expect(p).toBeInstanceOf(CrazyGamesPlatform);
    expect(p.hasSdk).toBe(false);
  });

  it('tests and dev without a mode use the local target', () => {
    expect(bound.PLATFORM_TARGET).toBe('local');
  });
});
