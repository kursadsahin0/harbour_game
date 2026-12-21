import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../assets/textures';
import { INTERACTABLES, type InteractableDef, type InteractableKind } from '../data/interactions';
import { PLAYER } from '../data/player';
import { toScreen, type TilePoint } from '../render/iso';
import { DEPTH } from '../render/lighting';
import { applyViewAction, isFullScreen, onInteract, onRangeCheck, type OpenView, type ViewAction } from './interactionState';
import { nearestInteractable } from './interactionMath';

/** Game-wide events for the info panel. The UI scene shows and hides it with these. */
export const INTERACTION_EVENTS = {
  open: 'interaction:open',
  close: 'interaction:close',
} as const;

/** Game-wide events for the depot screen. */
export const DEPOT_EVENTS = {
  open: 'depot:open',
  close: 'depot:close',
} as const;

/** Game-wide events for the fish market's sale screen. */
export const MARKET_EVENTS = {
  open: 'market:open',
  close: 'market:close',
} as const;

/** Game-wide events for the fleet screen (buy boats, send them out). */
export const FLEET_EVENTS = {
  open: 'fleet:open',
  close: 'fleet:close',
} as const;

/** Game-wide events for Tobias's quest dialogue (P09). */
export const TOBIAS_EVENTS = {
  open: 'tobias:open',
  close: 'tobias:close',
} as const;

/** Game-wide events for the order board screen at the notice board (P09). */
export const ORDER_BOARD_EVENTS = {
  open: 'orders:open',
  close: 'orders:close',
} as const;

/** Open and close events of each full screen. */
const SCREEN_EVENTS = {
  depot: DEPOT_EVENTS,
  market: MARKET_EVENTS,
  fleet: FLEET_EVENTS,
  tobias: TOBIAS_EVENTS,
  orders: ORDER_BOARD_EVENTS,
} as const;

const PROMPT_LIFT_PX = 34;

/**
 * Finds the interactable the player is near, shows the "E" marker above it, and opens its
 * view on interact: an info panel, the depot screen, or the market's sale screen. E or the touch
 * button toggles. The open/close rules live in interactionState.ts.
 */
export class InteractionSystem {
  private readonly prompt: Phaser.GameObjects.Image;
  private current: InteractableDef | null = null;
  private open: OpenView = null;
  private enabled = true;
  /** Views can also be closed from the UI (tap, ✕, Esc): one handler per view keeps the state in step. */
  private readonly closedHandlers: Array<[string, () => void]> = [
    [INTERACTION_EVENTS.close, (): void => this.closedFromUi('panel')],
    ...(Object.keys(SCREEN_EVENTS) as Array<keyof typeof SCREEN_EVENTS>).map(
      (kind) => [SCREEN_EVENTS[kind].close, (): void => this.closedFromUi(kind)] as [string, () => void],
    ),
  ];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly targets: readonly InteractableDef[] = INTERACTABLES,
  ) {
    this.prompt = scene.add
      .image(0, 0, TEXTURE_KEYS.prompt)
      .setDepth(DEPTH.flyingAbove)
      .setVisible(false);
    scene.tweens.add({ targets: this.prompt, y: '-=2', duration: 500, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });

    for (const [event, handler] of this.closedHandlers) scene.game.events.on(event, handler);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const [event, handler] of this.closedHandlers) scene.game.events.off(event, handler);
    });
  }

  /** The object in range, or null. */
  get nearest(): InteractableDef | null {
    return this.current;
  }

  /** True while any view (info panel or depot) is open. Fishing cannot start then. */
  get isPanelOpen(): boolean {
    return this.open !== null;
  }

  get isDepotOpen(): boolean {
    return this.open === 'depot';
  }

  get isMarketOpen(): boolean {
    return this.open === 'market';
  }

  get isFleetOpen(): boolean {
    return this.open === 'fleet';
  }

  /** True while a full screen (depot, market or fleet) covers the harbor. */
  get isScreenOpen(): boolean {
    return isFullScreen(this.open);
  }

  /**
   * Turns interactions off (or back on). Off while the player is at the helm of the captain boat
   * (P13.4): no object is in range, no marker shows and an open view closes, so nothing ashore can
   * open from the sea.
   */
  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (!on) {
      this.current = null;
      this.prompt.setVisible(false);
      this.close();
    }
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** Called every frame with the player's feet. Updates the object in range and the marker. */
  update(feet: TilePoint): void {
    if (!this.enabled) return;
    this.current = nearestInteractable(feet, this.targets, PLAYER.interactRadiusTiles);
    if (this.current) {
      const s = toScreen(this.current.tx, this.current.ty);
      this.prompt.setPosition(s.x, s.y - (this.current.promptLift ?? PROMPT_LIFT_PX)).setVisible(true);
    } else {
      this.prompt.setVisible(false);
    }
    this.apply(onRangeCheck(this.open, this.current?.kind ?? null));
  }

  /** E or the touch button. */
  interact(): void {
    if (!this.enabled) return;
    this.apply(onInteract(this.open, this.current));
  }

  private closedFromUi(view: InteractableKind): void {
    if (this.open === view) {
      this.open = null;
    }
  }

  /** Closes whatever view is open. */
  close(): void {
    if (this.open) {
      this.apply({ type: 'close', view: this.open });
    }
  }

  private apply(action: ViewAction): void {
    if (!action) {
      return;
    }
    this.open = applyViewAction(this.open, action);
    const events = this.scene.game.events;
    if (action.view !== 'panel') {
      const pair = SCREEN_EVENTS[action.view];
      events.emit(action.type === 'open' ? pair.open : pair.close);
    } else if (action.type === 'open') {
      events.emit(INTERACTION_EVENTS.open, this.current?.panel ?? '');
    } else {
      events.emit(INTERACTION_EVENTS.close);
    }
  }
}
