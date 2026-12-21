/**
 * The part of the Poki HTML5 SDK v2 that LAST HARBOR uses, typed from the official docs
 * (https://developers.poki.com/guide/sdk-html5, checked 2026-12-21). Only members the docs show
 * are listed.
 *
 * - `<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js">` in the head (Poki build only);
 * - `PokiSDK.init()` returns a promise; on failure the game loads anyway;
 * - `gameLoadingFinished()` once loading ends;
 * - `gameplayStart()` / `gameplayStop()` around real play;
 * - `commercialBreak(onStart?)` and `rewardedBreak(onStart?)` return promises; the callback runs
 *   only when an ad really starts ("might not always get called"); rewardedBreak resolves to
 *   `success` and a reward is given only when it is true;
 * - Poki decides ad frequency: the game must not add its own ad timer.
 */
export interface PokiSdk {
  init(): Promise<unknown>;
  gameLoadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  commercialBreak(onStart?: () => void): Promise<unknown>;
  rewardedBreak(onStart?: () => void): Promise<boolean>;
}

export function detectPoki(global: { PokiSDK?: unknown } | undefined): PokiSdk | null {
  const sdk = global?.PokiSDK as Partial<PokiSdk> | undefined;
  if (!sdk || typeof sdk !== 'object') return null;
  const fns: (keyof PokiSdk)[] = ['init', 'gameLoadingFinished', 'gameplayStart', 'gameplayStop', 'commercialBreak', 'rewardedBreak'];
  return fns.every((f) => typeof sdk[f] === 'function') ? (sdk as PokiSdk) : null;
}

/**
 * Poki's "prevent page jump" rule: arrows and space must not scroll the portal page, nor the
 * mouse wheel. Installed only by the Poki build.
 */
export function preventPageJump(target: { addEventListener: EventTarget['addEventListener'] } | undefined): boolean {
  if (!target || typeof target.addEventListener !== 'function') return false;
  target.addEventListener('keydown', (ev) => {
    const key = (ev as KeyboardEvent).key;
    if (key === 'ArrowDown' || key === 'ArrowUp' || key === ' ') ev.preventDefault();
  });
  target.addEventListener('wheel', (ev) => ev.preventDefault(), { passive: false });
  return true;
}
