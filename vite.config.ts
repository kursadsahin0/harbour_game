import { defineConfig, loadEnv, type Plugin } from 'vite';
import { isGdGameId, PLATFORM_SDK_MARKER, platformSdkTags, type SdkTagOptions } from './src/platform/targets/sdkTags.ts';
import { isPlatformTarget, type PlatformTarget } from './src/platform/targets/types.ts';
import { deflateSync } from 'node:zlib';
import { renderAppIcon } from './src/platform/appIcon.ts';
import { encodePng } from './src/platform/png.ts';
import { hasWebApp, WEB_APP_FILES, WEB_APP_ICONS, WEB_APP_MARKER, webAppManifest, webAppTags } from './src/platform/webApp.ts';

/**
 * One build per platform (P12.1, P15): `vite build --mode localdev|gamepix|crazygames|gamedistribution|poki`
 * (npm run build:<platform>). The GameDistribution game id comes from env GD_GAME_ID (an .env file
 * or the shell); without it the GD build still works but GD will not serve ads until it is set.
 * - `@platform-target` resolves to src/platform/targets/<target>.ts, so a build bundles only its
 *   own adapter (the others are never imported);
 * - index.html gets only that platform's SDK script (none for local);
 * - output goes to dist/<target>/ so builds never overwrite each other.
 * `vite` (dev) and Vitest run the local target unless a platform mode is given
 * (`npm run dev:gamepix`, `npm run dev:crazygames`).
 *
 * Relative base so the build works from a sub-path or inside a portal iframe (CrazyGames requires
 * relative paths). Phaser is bundled from npm (no CDN at run time).
 */
function targetOf(mode: string, command: 'build' | 'serve'): PlatformTarget {
  // Vite reserves the mode name "local" (.env.local files), so the local build uses "localdev".
  if (mode === 'localdev') return 'local';
  if (isPlatformTarget(mode)) return mode;
  if (command === 'build' && mode === 'production') {
    throw new Error('Choose a platform: npm run build:local | build:gamepix | build:crazygames | build:gamedistribution | build:poki');
  }
  return 'local';
}

function platformSdkHtml(target: PlatformTarget, options: SdkTagOptions): Plugin {
  return {
    name: 'last-harbor:platform-sdk',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes(PLATFORM_SDK_MARKER)) throw new Error(`index.html has no ${PLATFORM_SDK_MARKER} marker`);
        return html.replace(PLATFORM_SDK_MARKER, platformSdkTags(target, options));
      },
    },
  };
}

/**
 * Home-screen web app (src/platform/webApp.ts), local build only: the index.html tags, and the
 * manifest and icons, painted from the game's own lighthouse sprite. Emitted into the build and
 * served by the dev server, so nothing binary is kept in the repository.
 */
function webAppHtml(target: PlatformTarget): Plugin {
  let files: Map<string, Uint8Array | string> | null = null;
  const all = (): Map<string, Uint8Array | string> => {
    if (!files) {
      files = new Map<string, Uint8Array | string>([[WEB_APP_FILES.manifest, JSON.stringify(webAppManifest(), null, 2)]]);
      for (const [file, px] of WEB_APP_ICONS) files.set(file, encodePng(px, px, renderAppIcon(px), (raw) => deflateSync(raw)));
    }
    return files;
  };
  return {
    name: 'last-harbor:web-app',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes(WEB_APP_MARKER)) throw new Error(`index.html has no ${WEB_APP_MARKER} marker`);
        return html.replace(WEB_APP_MARKER, webAppTags(target));
      },
    },
    configureServer(server) {
      if (!hasWebApp(target)) return;
      server.middlewares.use((req, res, next) => {
        const path = ((req as { url?: string }).url ?? '').split('?')[0].replace(/^\//, '');
        const body = all().get(path);
        if (body === undefined) return next();
        res.setHeader('Content-Type', path.endsWith('.png') ? 'image/png' : 'application/manifest+json');
        res.end(body);
      });
    },
    generateBundle() {
      if (!hasWebApp(target)) return;
      for (const [fileName, source] of all()) this.emitFile({ type: 'asset', fileName, source });
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const target = targetOf(mode, command);
  // loadEnv with an empty prefix also returns the shell's variables (GD_GAME_ID=… npm run …).
  const gdGameId = (loadEnv(mode, '.', '').GD_GAME_ID ?? '').trim();
  if (target === 'gamedistribution' && command === 'build') {
    if (!gdGameId) console.warn('[last-harbor] GD_GAME_ID is not set: the GameDistribution build has an empty gameId.');
    else if (!isGdGameId(gdGameId)) throw new Error('GD_GAME_ID must be the 32-character hex game id from the GameDistribution panel');
  }
  return {
    base: './',
    plugins: [platformSdkHtml(target, { gdGameId }), webAppHtml(target)],
    resolve: {
      alias: {
        '@platform-target': decodeURIComponent(new URL(`./src/platform/targets/${target}.ts`, import.meta.url).pathname),
      },
    },
    server: {
      host: true, // reachable from a phone on the same network for touch testing
      port: 5173,
    },
    build: {
      target: 'es2020',
      outDir: `dist/${target}`,
      emptyOutDir: true,
      chunkSizeWarningLimit: 2000, // Phaser is a single large vendor chunk
    },
  };
});
