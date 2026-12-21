import { build, type Rollup } from 'vite';
import { describe, expect, it } from 'vitest';
import { SDK_URLS } from './sdkTags';

/**
 * Builds each platform target with the real vite.config.ts (in memory, nothing written) and checks
 * what lands in it (P12.1): the local build has no SDK, each platform build has only its own SDK
 * script and its own adapter. Adapter code is recognised by strings that survive minification
 * (the SDK globals and log messages each adapter uses).
 */

type Mode = 'localdev' | 'gamepix' | 'crazygames' | 'gamedistribution' | 'poki';

async function buildPage(mode: Mode): Promise<{ html: string; js: string }> {
  const result = (await build({
    configFile: 'vite.config.ts',
    mode,
    logLevel: 'silent',
    build: { write: false },
  })) as Rollup.RollupOutput | Rollup.RollupOutput[];
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output);
  const html = outputs.find((o) => o.fileName === 'index.html');
  const js = outputs.filter((o): o is Rollup.OutputChunk => o.type === 'chunk').map((c) => c.code).join('\n');
  if (!html || html.type !== 'asset') throw new Error('no index.html in the build');
  return { html: String(html.source), js };
}

function externalScripts(page: string): string[] {
  return [...page.matchAll(/<script[^>]*src="(https?:[^"]+)"/g)].map((m) => m[1]!);
}

// Each adapter reads its own SDK global; the strings below are in its bundle only.
const GAMEPIX_CODE = /GamePix/;
const CRAZYGAMES_CODE = /CrazyGames/;
const GD_CODE = /GameDistribution|__lastHarborGd/;
const POKI_CODE = /PokiSDK|Poki SDK/;

describe('platform builds', { timeout: 60_000 }, () => {
  it('local: no SDK script and no SDK adapter', async () => {
    const { html, js } = await buildPage('localdev');
    expect(externalScripts(html)).toEqual([]);
    expect(html).not.toMatch(/GamePixConfig|sdk\.crazygames|gamepix\.sdk/);
    expect(js).not.toMatch(GAMEPIX_CODE);
    expect(js).not.toMatch(CRAZYGAMES_CODE);
    expect(js).not.toMatch(GD_CODE);
    expect(js).not.toMatch(POKI_CODE);
  });

  it('gamepix: only the GamePix SDK (config first) and the GamePix adapter', async () => {
    const { html, js } = await buildPage('gamepix');
    expect(externalScripts(html)).toEqual([SDK_URLS.gamepix]);
    const config = html.indexOf("window.GamePixConfig = { lifecycle: 'manual' }");
    const sdk = html.indexOf(SDK_URLS.gamepix);
    const game = html.search(/<script type="module"[^>]*src="\.\/assets\//);
    expect(config).toBeGreaterThan(-1);
    expect(sdk).toBeGreaterThan(config);
    expect(game).toBeGreaterThan(sdk);
    expect(html).not.toContain('crazygames');
    expect(js).toMatch(GAMEPIX_CODE);
    expect(js).not.toMatch(CRAZYGAMES_CODE);
    expect(js).not.toMatch(GD_CODE);
    expect(js).not.toMatch(POKI_CODE);
  });

  it('crazygames: only the CrazyGames SDK v3 and the CrazyGames adapter', async () => {
    const { html, js } = await buildPage('crazygames');
    expect(externalScripts(html)).toEqual([SDK_URLS.crazygames]);
    const sdk = html.indexOf(SDK_URLS.crazygames);
    const game = html.search(/<script type="module"[^>]*src="\.\/assets\//);
    expect(game).toBeGreaterThan(sdk);
    expect(html).not.toMatch(/GamePix|gamepix/);
    expect(js).toMatch(CRAZYGAMES_CODE);
    expect(js).not.toMatch(GAMEPIX_CODE);
    expect(js).not.toMatch(GD_CODE);
    expect(js).not.toMatch(POKI_CODE);
  });

  it('gamedistribution: GD_OPTIONS with the event queue, the official loader, only the GD adapter', async () => {
    const { html, js } = await buildPage('gamedistribution');
    expect(externalScripts(html)).toEqual([]); // the loader adds main.min.js itself
    expect(html).toContain(SDK_URLS.gamedistribution);
    expect(html).toContain("'gamedistribution-jssdk'");
    const options = html.indexOf('window["GD_OPTIONS"]');
    const queue = html.indexOf('window.__lastHarborGd');
    const game = html.search(/<script type="module"[^>]*src="\.\/assets\//);
    expect(queue).toBeGreaterThan(-1);
    expect(options).toBeGreaterThan(queue);
    expect(game).toBeGreaterThan(options);
    expect(html).not.toMatch(/GamePix|crazygames|poki/i);
    expect(js).toMatch(GD_CODE);
    expect(js).not.toMatch(GAMEPIX_CODE);
    expect(js).not.toMatch(CRAZYGAMES_CODE);
    expect(js).not.toMatch(POKI_CODE);
  });

  it('poki: only the Poki SDK v2 and the Poki adapter', async () => {
    const { html, js } = await buildPage('poki');
    expect(externalScripts(html)).toEqual([SDK_URLS.poki]);
    const sdk = html.indexOf(SDK_URLS.poki);
    const game = html.search(/<script type="module"[^>]*src="\.\/assets\//);
    expect(game).toBeGreaterThan(sdk);
    expect(html).not.toMatch(/GamePix|crazygames|gamedistribution/i);
    expect(js).toMatch(POKI_CODE);
    expect(js).not.toMatch(GAMEPIX_CODE);
    expect(js).not.toMatch(CRAZYGAMES_CODE);
    expect(js).not.toMatch(GD_CODE);
  });

  it('every build uses relative asset paths', async () => {
    for (const mode of ['localdev', 'gamepix', 'crazygames', 'gamedistribution', 'poki'] as const) {
      const { html } = await buildPage(mode);
      expect(html).toMatch(/src="\.\/assets\//);
      expect(html).not.toMatch(/(src|href)="\/(?!\/)/);
    }
  });
});
