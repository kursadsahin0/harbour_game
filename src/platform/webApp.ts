import type { PlatformTarget } from './targets/types';

/**
 * Home-screen web app for the local (Netlify) build only. iPhone Safari never lets a web page go
 * fullscreen (core/fullscreen.ts hides the button there); the one way to play without Safari's
 * bars is "Add to Home Screen": opened from its icon the game runs as a standalone app. These tags
 * make that app fullscreen-like (status bar over the game, the canvas kept in the safe area by
 * index.html) and give it a name and an icon; Android browsers read the same manifest.
 *
 * Portal builds get none of it: they run in the portal's iframe, where a manifest does nothing.
 */

export const WEB_APP_MARKER = '<!-- web-app -->';
export const WEB_APP_FILES = {
  manifest: 'manifest.webmanifest',
  appleIcon: 'icons/apple-touch-icon.png',
  icon192: 'icons/icon-192.png',
  icon512: 'icons/icon-512.png',
} as const;
/** Icon file → its side in pixels. */
export const WEB_APP_ICONS: ReadonlyArray<readonly [string, number]> = [
  [WEB_APP_FILES.appleIcon, 180],
  [WEB_APP_FILES.icon192, 192],
  [WEB_APP_FILES.icon512, 512],
];
const THEME = '#141a33';

export function hasWebApp(target: PlatformTarget): boolean {
  return target === 'local';
}

/** The tags put in place of WEB_APP_MARKER in index.html (none for portal builds). */
export function webAppTags(target: PlatformTarget): string {
  if (!hasWebApp(target)) return '';
  return [
    '<!-- Home-screen web app (src/platform/webApp.ts): fullscreen-like on iPhone when opened from its icon. -->',
    `<link rel="manifest" href="./${WEB_APP_FILES.manifest}" />`,
    '<meta name="mobile-web-app-capable" content="yes" />',
    '<meta name="apple-mobile-web-app-capable" content="yes" />',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
    '<meta name="apple-mobile-web-app-title" content="LAST HARBOR" />',
    `<meta name="theme-color" content="${THEME}" />`,
    `<link rel="apple-touch-icon" href="./${WEB_APP_FILES.appleIcon}" />`,
  ].join('\n    ');
}

/** The web app manifest (relative paths, so the build works from any folder). */
export function webAppManifest(): Record<string, unknown> {
  return {
    name: 'LAST HARBOR',
    short_name: 'LAST HARBOR',
    description: 'A harbor management and fishing tycoon.',
    start_url: './',
    scope: './',
    display: 'fullscreen',
    display_override: ['fullscreen', 'standalone'],
    orientation: 'landscape',
    background_color: '#080812',
    theme_color: THEME,
    icons: WEB_APP_ICONS.filter(([file]) => file !== WEB_APP_FILES.appleIcon).map(([file, px]) => ({ src: `./${file}`, sizes: `${px}x${px}`, type: 'image/png', purpose: 'any' })),
  };
}
