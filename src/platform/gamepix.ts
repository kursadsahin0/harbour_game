/**
 * The part of the GamePix SDK v3 that LAST HARBOR uses, typed from the official guide
 * (https://partners.gamepix.com/sdk/doc/javascript, SDK v3, checked 2026-12-15). Only methods the
 * guide documents are listed; nothing here is guessed. The SDK is a `<script>` in index.html
 * (`https://integration.gamepix.com/sdk/v3/gamepix.sdk.js`) loaded before the game bundle, with
 * `window.GamePixConfig = { lifecycle: 'manual' }` set before it.
 *
 * Not used in P11 (by decision): `user.*` (login, Xsolla), `multiplayer.*`, `happyMoment`,
 * `sadMoment`, `lang`, and the legacy flat aliases.
 */
export interface GamePixAdResult {
  readonly success: boolean;
  readonly message?: string;
}

export interface GamePixSdk {
  readonly lifecycle: {
    /** Integer 0–100. Lower values than the last accepted one are not sent. */
    loading(percentage: number): unknown;
    /** Resolves when the Player got the signal, or by fallback (no Player / no answer). Sent once. */
    loaded(): Promise<unknown>;
    /** Real gameplay started. True the first time, false later. */
    gameStart(): boolean;
  };
  readonly events: {
    /** 'pause' | 'resume' (required), 'authChanged'. Returns an unsubscribe function. */
    on(eventName: 'pause' | 'resume', callback: () => void): (() => void) | unknown;
    off(eventName: 'pause' | 'resume', callback: () => void): void;
  };
  readonly ads: {
    interstitial(): Promise<GamePixAdResult>;
    reward(): Promise<GamePixAdResult>;
  };
}

/**
 * The SDK object if the script loaded and has the v3 shape, else null (offline local dev, a
 * blocked script, an unexpected version). Reads only the given global object.
 */
export function detectGamePix(global: { GamePix?: unknown } | undefined): GamePixSdk | null {
  const sdk = global?.GamePix as Partial<GamePixSdk> | undefined;
  if (!sdk || typeof sdk !== 'object') return null;
  const ok =
    typeof sdk.lifecycle?.loading === 'function' &&
    typeof sdk.lifecycle?.loaded === 'function' &&
    typeof sdk.lifecycle?.gameStart === 'function' &&
    typeof sdk.events?.on === 'function' &&
    typeof sdk.ads?.interstitial === 'function' &&
    typeof sdk.ads?.reward === 'function';
  return ok ? (sdk as GamePixSdk) : null;
}
