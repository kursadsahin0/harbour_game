import { createGame } from './core/createGame';
import { installGlobalErrorHandlers, reportError, showFatalError } from './core/errors';
import type { GameServices } from './core/services';
import { createPlatform, PLATFORM_TARGET } from '@platform-target';
import { PauseController } from './platform/PauseController';
import { gameSettings } from './settings/Settings';
import { gameAudio } from './audio/AudioEngine';
import { installTextTranslation } from './i18n/phaserText';
import { browserLocalStorage } from './save/LocalSaveAdapter';
import { SaveManager } from './save/SaveManager';
import { bindPlatformPause } from './scenes/pauseBinding';
import { scenes } from './scenes';
import { REGISTRY_KEYS } from './scenes/keys';
import { createGameWorld } from './systems/GameWorld';
import { installOrientationGate, landscapeOnly } from './core/orientationGate';
import { Fullscreen, type OrientationLock } from './core/fullscreen';
import { t } from './i18n';

installGlobalErrorHandlers(window);

const warn = (message: string, error?: unknown): void => {
  console.warn(`[LAST HARBOR] ${message}`, error ?? '');
};

// The platform adapter of this build (P12.1): `@platform-target` is bound by vite.config.ts to
// src/platform/targets/<local|gamepix|crazygames>.ts, so a build contains only its own adapter and
// SDK script. The SDK <script> is in index.html before this module, so it has loaded by now (or
// failed: offline, blocked); without it the adapter is a safe no-op.
const platform = createPlatform(window, warn);
void platform.init();
platform.reportLoading(0);

// Pause/resume from the platform (GamePix pause events; CrazyGames ad start/end), registered
// before the game starts. The shared PauseController stops time, scenes, input and sound.
const pause = new PauseController();
// P15 (GDD 21 §21.18–21.19): settings (language, volumes) before any text is drawn, and the
// procedural sound, which starts on the first tap or key (browser autoplay rule).
const settings = gameSettings();
const audio = gameAudio(settings);
pause.onChange((paused) => audio.setPaused(paused));
document.addEventListener('visibilitychange', () => audio.setPaused(document.hidden || pause.isPaused));
const unlockAudio = (): void => audio.unlock();
window.addEventListener('pointerdown', unlockAudio, { passive: true });
window.addEventListener('keydown', unlockAudio);
platform.onPause(() => pause.pause('platform'));
// D-P15-18: phones and tablets play in landscape only; upright, a card asks to turn the device.
// Not on GamePix, whose rules ask for both orientations (D-P11.1-03 stays there).
const rotateTitle = document.getElementById('rotate-hint-title');
const rotateText = document.getElementById('rotate-hint-text');
const translateRotateCard = (): void => {
  if (rotateTitle) rotateTitle.textContent = t('Cihazını yan çevir');
  if (rotateText) rotateText.textContent = t('LAST HARBOR yalnızca yatay oynanır.');
};
translateRotateCard();
settings.onChange(translateRotateCard);
if (landscapeOnly(PLATFORM_TARGET)) installOrientationGate({ win: window, card: document.getElementById('rotate-hint') }, pause);
platform.onResume(() => pause.resume('platform'));

// The save is read only after the SDK script has loaded, so GamePix's localStorage sync is
// already in place. Every platform uses the same SaveManager on localStorage. A save is applied
// to a throwaway world first: data the game rules refuse never starts.
const saves = new SaveManager(browserLocalStorage(window), {
  verify: (data) => createGameWorld({ save: data }).dispose(),
  log: warn,
});
const loaded = saves.load();
platform.reportLoading(10);

try {
  const game = createGame('game', scenes);
  const coarse = window.matchMedia('(pointer: coarse)');
  const fullscreen = new Fullscreen({
    doc: document,
    target: PLATFORM_TARGET,
    coarsePointer: () => coarse.matches,
    landscape: landscapeOnly(PLATFORM_TARGET),
    orientation: screen.orientation as OrientationLock | undefined,
    standalone: (navigator as Navigator & { standalone?: boolean }).standalone,
    log: warn,
  });
  const services: GameServices = { platform, pause, saves, loaded, fullscreen };
  game.registry.set(REGISTRY_KEYS.services, services);
  installTextTranslation(game);
  bindPlatformPause(game, pause);
  // Exposed for debugging and the browser smoke check in dev only: portal builds stay clean (Poki).
  if (import.meta.env.DEV) window.game = game;
  document.documentElement.dataset.platform = PLATFORM_TARGET;
} catch (error) {
  reportError(error, 'startup');
  showFatalError(error);
}
