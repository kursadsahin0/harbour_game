import { hasWebApp } from '../platform/webApp';
import type { PlatformTarget } from '../platform/targets/types';

/**
 * Fullscreen (user request: "the game can go fullscreen on mobile"). On a phone or tablet the tap
 * that starts the game from the title also asks for fullscreen, once per session; a small button
 * on the title and in the HUD (under the journal) goes in and out of it at any time.
 *
 * - The whole page goes fullscreen (not the canvas), so the "turn your device" card and the error
 *   overlay still show on top. core/uiScale.ts sees the new size through its ResizeObserver.
 * - Browsers allow it only from a user gesture (a tap, a click, a key): the callers run inside
 *   Phaser's pointer-up and key handlers, which fire in the DOM event.
 * - Not on CrazyGames: its rules forbid an in-game fullscreen button; the portal has its own
 *   (P14.1 report, CrazyGames row "Tam ekran"). In any other portal iframe without
 *   `allow="fullscreen"` the browser reports it as unavailable and the button stays hidden.
 * - iPhone Safari has no fullscreen for a page (iPad and Android do). In the local (Netlify) build
 *   the button stays there and explains "Add to Home Screen" instead (`homeScreenTip`): opened
 *   from its icon the game runs as a fullscreen-like web app (platform/webApp.ts). Inside that
 *   app (`navigator.standalone`) there is nothing left to offer, so the button is hidden.
 * - In fullscreen a landscape-only build (D-P15-18) also asks to lock the screen to landscape;
 *   browsers allow that only in fullscreen, and a refusal is ignored (the card still guards).
 */

/** Whether this build may offer fullscreen itself. */
export function fullscreenAllowed(target: PlatformTarget): boolean {
  return target !== 'crazygames';
}

/** The parts of `document` used here, with the older WebKit names (iPad Safari before 16.4). */
export interface FullscreenDocument {
  readonly fullscreenEnabled?: boolean;
  readonly webkitFullscreenEnabled?: boolean;
  readonly fullscreenElement?: Element | null;
  readonly webkitFullscreenElement?: Element | null;
  readonly documentElement: {
    requestFullscreen?: (options?: FullscreenOptions) => Promise<void>;
    webkitRequestFullscreen?: () => void;
  };
  exitFullscreen?: () => Promise<void>;
  webkitExitFullscreen?: () => void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

/** The screen orientation lock (not in every browser; missing from TypeScript's DOM types). */
export interface OrientationLock {
  lock?: (orientation: 'landscape') => Promise<void>;
  unlock?: () => void;
}

export interface FullscreenEnv {
  readonly doc: FullscreenDocument;
  readonly target: PlatformTarget;
  /** True on a touch-first device (phone, tablet): only those enter fullscreen by themselves. */
  readonly coarsePointer: () => boolean;
  /** Lock to landscape in fullscreen (D-P15-18 builds). */
  readonly landscape: boolean;
  readonly orientation?: OrientationLock;
  /** iOS Safari's `navigator.standalone`: false in the browser, true in a home-screen app, else undefined. */
  readonly standalone?: boolean;
  readonly log?: (message: string, error?: unknown) => void;
}

export class Fullscreen {
  private autoTried = false;

  constructor(private readonly env: FullscreenEnv) {}

  /** Whether fullscreen can be offered here (build allows it and the browser supports it). */
  get available(): boolean {
    if (!fullscreenAllowed(this.env.target)) return false;
    const d = this.env.doc;
    const el = d.documentElement;
    const can = d.fullscreenEnabled ?? d.webkitFullscreenEnabled ?? false;
    return can && (typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function');
  }

  /**
   * True when the browser cannot go fullscreen but adding the game to the home screen can: iPhone
   * Safari (it alone has `navigator.standalone`, false outside a home-screen app) in a build that
   * ships the web app.
   */
  get homeScreenTip(): boolean {
    return !this.available && this.env.standalone === false && hasWebApp(this.env.target);
  }

  /** Whether a fullscreen button has anything to do here (fullscreen itself, or the tip). */
  get offered(): boolean {
    return this.available || this.homeScreenTip;
  }

  get active(): boolean {
    const d = this.env.doc;
    return Boolean(d.fullscreenElement ?? d.webkitFullscreenElement);
  }

  /** Call from a user gesture. Does nothing when unavailable or already fullscreen. */
  enter(): void {
    if (!this.available || this.active) return;
    const el = this.env.doc.documentElement;
    try {
      if (typeof el.requestFullscreen === 'function') {
        el.requestFullscreen({ navigationUI: 'hide' }).then(
          () => this.lockLandscape(),
          (error: unknown) => this.env.log?.('fullscreen refused', error),
        );
      } else {
        el.webkitRequestFullscreen?.();
      }
    } catch (error) {
      this.env.log?.('fullscreen refused', error);
    }
  }

  exit(): void {
    if (!this.active) return;
    const d = this.env.doc;
    try {
      this.env.orientation?.unlock?.();
      if (typeof d.exitFullscreen === 'function') d.exitFullscreen().catch((error: unknown) => this.env.log?.('fullscreen exit failed', error));
      else d.webkitExitFullscreen?.();
    } catch (error) {
      this.env.log?.('fullscreen exit failed', error);
    }
  }

  toggle(): void {
    if (this.active) this.exit();
    else this.enter();
  }

  /**
   * The title's start tap: a phone or tablet goes fullscreen, the first time only, so a player who
   * left fullscreen is not pulled back in. Desktop stays windowed (the button is there).
   */
  enterOnStart(): void {
    if (this.autoTried) return;
    this.autoTried = true;
    if (this.env.coarsePointer()) this.enter();
  }

  /** Calls back when fullscreen starts or ends (also by the browser's own exit); returns an off. */
  onChange(callback: () => void): () => void {
    const d = this.env.doc;
    d.addEventListener('fullscreenchange', callback);
    d.addEventListener('webkitfullscreenchange', callback);
    return () => {
      d.removeEventListener('fullscreenchange', callback);
      d.removeEventListener('webkitfullscreenchange', callback);
    };
  }

  private lockLandscape(): void {
    const lock = this.env.orientation?.lock;
    if (!this.env.landscape || typeof lock !== 'function') return;
    // Refused on desktops and some phones; the "turn your device" card still covers portrait.
    lock.call(this.env.orientation, 'landscape').catch(() => {});
  }
}
