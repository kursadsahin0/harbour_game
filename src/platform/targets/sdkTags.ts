import type { PlatformTarget } from './types';

/**
 * The SDK `<script>` tags of each build (P12.1), put in place of `<!-- platform-sdk -->` in
 * index.html by vite.config.ts. Each build gets only its own platform's tags; the local build gets
 * none. Classic (non-module) scripts, so they run before the deferred game bundle.
 *
 * - GamePix SDK v3 (https://partners.gamepix.com/sdk/doc/javascript): config with the manual
 *   lifecycle first, then the SDK.
 * - CrazyGames HTML5 SDK v3 (https://docs.crazygames.com/sdk/intro/): the SDK in the head,
 *   before the game code; it is initialised by the adapter (`await SDK.init()`).
 * - GameDistribution (https://github.com/GameDistribution/GD-HTML5/wiki/SDK-Implementation):
 *   `GD_OPTIONS` with the game id and `onEvent`, then the official loader snippet that adds
 *   main.min.js once (id `gamedistribution-jssdk`). `onEvent` writes to a small queue that the
 *   adapter drains, because the SDK may send events (a pre-roll pause) before the game exists.
 * - Poki HTML5 SDK v2 (https://developers.poki.com/guide/sdk-html5): the SDK in the head.
 */
export const SDK_URLS = {
  gamepix: 'https://integration.gamepix.com/sdk/v3/gamepix.sdk.js',
  crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  gamedistribution: 'https://html5.api.gamedistribution.com/main.min.js',
  poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
} as const;

export interface SdkTagOptions {
  /** GameDistribution game id (from the GD control panel; env GD_GAME_ID at build time). */
  readonly gdGameId?: string;
}

/** A GD game id is a 32-character hex hash; anything else is refused so it cannot break the script. */
export function isGdGameId(id: string): boolean {
  return /^[0-9a-f]{32}$/i.test(id);
}

export const PLATFORM_SDK_MARKER = '<!-- platform-sdk -->';

export function platformSdkTags(target: PlatformTarget, options: SdkTagOptions = {}): string {
  switch (target) {
    case 'gamepix':
      return [
        '<!-- GamePix SDK v3, manual lifecycle: config before the SDK, the SDK before the game bundle. -->',
        "<script>window.GamePixConfig = { lifecycle: 'manual' };</script>",
        `<script src="${SDK_URLS.gamepix}"></script>`,
      ].join('\n    ');
    case 'crazygames':
      return ['<!-- CrazyGames HTML5 SDK v3, loaded before the game code. -->', `<script src="${SDK_URLS.crazygames}"></script>`].join('\n    ');
    case 'gamedistribution': {
      const id = options.gdGameId && isGdGameId(options.gdGameId) ? options.gdGameId : '';
      return [
        '<!-- GameDistribution HTML5 SDK: GD_OPTIONS (events queued for the adapter), then the official loader. -->',
        '<script>',
        '      window.__lastHarborGd = { q: [], l: null };',
        `      window["GD_OPTIONS"] = { "gameId": "${id}", "onEvent": function (event) { var b = window.__lastHarborGd; if (b.l) b.l(event); else b.q.push(event); } };`,
        "      (function (d, s, id) { var js, fjs = d.getElementsByTagName(s)[0]; if (d.getElementById(id)) return; js = d.createElement(s); js.id = id;",
        `        js.src = '${SDK_URLS.gamedistribution}'; fjs.parentNode.insertBefore(js, fjs); }(document, 'script', 'gamedistribution-jssdk'));`,
        '    </script>',
      ].join('\n    ');
    }
    case 'poki':
      return ['<!-- Poki HTML5 SDK v2, in the head before the game code. -->', `<script src="${SDK_URLS.poki}"></script>`].join('\n    ');
    case 'local':
      return '<!-- Local development build: no platform SDK. -->';
  }
}
