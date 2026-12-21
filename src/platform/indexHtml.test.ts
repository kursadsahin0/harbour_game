import html from '../../index.html?raw';
import { describe, expect, it } from 'vitest';
import { isGdGameId, PLATFORM_SDK_MARKER, platformSdkTags, SDK_URLS } from './targets/sdkTags';

/**
 * The page shell (index.html) and the SDK tags each build puts into it (P11, P11.1, P12.1).
 * index.html itself carries no SDK: the build replaces the marker with its platform's tags.
 * The built pages are checked in builds.test.ts.
 */

function externalScripts(page: string): string[] {
  return [...page.matchAll(/<script[^>]*src="(https?:[^"]+)"/g)].map((m) => m[1]!);
}

describe('index.html', () => {
  it('has the platform SDK marker before the game bundle and no SDK of its own', () => {
    const marker = html.indexOf(PLATFORM_SDK_MARKER);
    const game = html.indexOf('src="/src/main.ts"');
    expect(marker).toBeGreaterThan(-1);
    expect(game).toBeGreaterThan(marker);
    expect(externalScripts(html)).toEqual([]);
    expect(html).not.toContain('GamePixConfig');
  });

  // D-P15-18 replaced D-P11.1-03 outside GamePix: the rotate card exists but starts hidden, and
  // only core/orientationGate.ts shows it (never on the GamePix build, see orientationGate.test.ts).
  it('has a rotate card hidden by default and no orientation lock', () => {
    expect(html).toContain('id="rotate-hint"');
    expect(html).toMatch(/#rotate-hint\s*\{[^}]*display:\s*none/);
    expect(html).not.toMatch(/orientation\s*:\s*(portrait|landscape)/i);
  });
});

describe('platformSdkTags', () => {
  it('local: no SDK at all', () => {
    const tags = platformSdkTags('local');
    expect(externalScripts(tags)).toEqual([]);
    expect(tags).not.toMatch(/<script/);
  });

  it('gamepix: manual-lifecycle config before the GamePix SDK, nothing else', () => {
    const tags = platformSdkTags('gamepix');
    const config = tags.indexOf("window.GamePixConfig = { lifecycle: 'manual' }");
    expect(config).toBeGreaterThan(-1);
    expect(tags.indexOf(SDK_URLS.gamepix)).toBeGreaterThan(config);
    expect(externalScripts(tags)).toEqual([SDK_URLS.gamepix]);
  });

  it('crazygames: only the CrazyGames SDK v3 script', () => {
    const tags = platformSdkTags('crazygames');
    expect(externalScripts(tags)).toEqual(['https://sdk.crazygames.com/crazygames-sdk-v3.js']);
    expect(tags).not.toContain('GamePix');
  });

  it('gamedistribution: queue, GD_OPTIONS with a valid id only, then the official loader', () => {
    const id = '0123456789abcdef0123456789abcdef';
    const tags = platformSdkTags('gamedistribution', { gdGameId: id });
    expect(tags).toContain(`"gameId": "${id}"`);
    const options = tags.indexOf('window["GD_OPTIONS"]');
    expect(tags.indexOf('window.__lastHarborGd')).toBeLessThan(options);
    expect(options).toBeLessThan(tags.indexOf(SDK_URLS.gamedistribution));
    // An id that is not a GD hash never reaches the page (it could break out of the string).
    expect(platformSdkTags('gamedistribution', { gdGameId: '"; alert(1); "' })).toContain('"gameId": ""');
    expect(isGdGameId(id)).toBe(true);
    expect(isGdGameId('abc')).toBe(false);
  });

  it('poki: only the Poki SDK v2 script', () => {
    expect(externalScripts(platformSdkTags('poki'))).toEqual([SDK_URLS.poki]);
  });
});
