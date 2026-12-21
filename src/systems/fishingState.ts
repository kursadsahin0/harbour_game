import { FISHING_TIMING, type RodDef } from '../data/fishing';
import { rollCatch, type Rng } from './fishRoll';

/**
 * The fishing mini game as a pure state machine: cast → wait → hook → reel → result.
 * It knows nothing about Phaser. The caller passes time, input and a random source, and
 * gets back the next state plus the events to show. Movement is not in here: the caller
 * stops movement while `phase !== 'idle'`.
 */
export type FishingPhase = 'idle' | 'charging' | 'waiting' | 'hooked' | 'fighting' | 'reeling';

/** perfect and good catch; early and missed let the fish go. */
export type HookGrade = 'perfect' | 'good' | 'early' | 'missed';

export interface FishingState {
  readonly phase: FishingPhase;
  /** Time spent in the current phase, in ms. */
  readonly timerMs: number;
  /** Bite wait rolled at the cast, in ms. */
  readonly waitMs: number;
  readonly grade: HookGrade | null;
  readonly catchId: string | null;
  /** Taps still needed in a fight (P15, GDD 21 §21.3). 0 outside a fight. */
  readonly tapsLeft?: number;
}

export const IDLE_FISHING: FishingState = {
  phase: 'idle',
  timerMs: 0,
  waitMs: 0,
  grade: null,
  catchId: null,
};

export interface FishingInput {
  /** Cast button or key is held down. */
  readonly castHeld: boolean;
  /** An action was pressed this frame: E, the touch button or a screen tap. */
  readonly actionPressed: boolean;
  /** The player stands on a valid cast spot and is free to cast. */
  readonly canCast: boolean;
  readonly raining: boolean;
  /** Rarity multiplier from buildings (restored lighthouse). Default 1. */
  readonly rarityBonus?: number;
  readonly dtMs: number;
  /**
   * P15: picks the catch at the current spot instead of the zone 1 table (null = nothing bites).
   * Left out, the original zone 1 roll is used unchanged.
   */
  readonly pick?: (rng: Rng, perfect: boolean) => string | null;
  /** P15: taps needed to land this fish (0 = no fight). Left out, there is never a fight. */
  readonly fightTaps?: (speciesId: string, perfect: boolean) => number;
  /** P15: fight length in ms. Default 3000. */
  readonly fightMs?: number;
}

export interface FishingResult {
  readonly success: boolean;
  readonly grade: HookGrade | null;
  readonly catchId: string | null;
}

export type FishingEvent =
  | { readonly type: 'cast' }
  | { readonly type: 'bite' }
  | { readonly type: 'hook'; readonly grade: HookGrade }
  | { readonly type: 'fight'; readonly taps: number; readonly speciesId: string }
  | { readonly type: 'fight-tap'; readonly left: number }
  | { readonly type: 'escape'; readonly speciesId: string }
  | { readonly type: 'reel'; readonly success: boolean; readonly catchId: string | null }
  | { readonly type: 'finish'; readonly result: FishingResult };

export interface FishingStep {
  readonly state: FishingState;
  readonly events: readonly FishingEvent[];
}

/** A Perfect hook: the one fishing event the perfect-hit quest counts (P09.2). Good, early and missed hooks are not. */
export function isPerfectHit(event: FishingEvent): boolean {
  return event.type === 'hook' && event.grade === 'perfect';
}

/** Bite wait in [waitMinMs, waitMaxMs], uniform. */
export function rollWaitMs(rod: RodDef, rng: Rng): number {
  return rod.waitMinMs + rng() * (rod.waitMaxMs - rod.waitMinMs);
}

/** Advances the mini game by one frame. */
export function stepFishing(
  state: FishingState,
  input: FishingInput,
  rod: RodDef,
  rng: Rng,
): FishingStep {
  const dt = Math.max(0, input.dtMs);

  switch (state.phase) {
    case 'idle': {
      if (input.castHeld && input.canCast) {
        return { state: { ...IDLE_FISHING, phase: 'charging' }, events: [] };
      }
      return { state, events: [] };
    }

    case 'charging': {
      // The press that started the cast is not a hook, so actionPressed is ignored here.
      if (!input.castHeld) {
        return {
          state: { ...IDLE_FISHING, phase: 'waiting', waitMs: rollWaitMs(rod, rng) },
          events: [{ type: 'cast' }],
        };
      }
      return { state: { ...state, timerMs: state.timerMs + dt }, events: [] };
    }

    case 'waiting': {
      if (input.actionPressed) {
        return startReel(state, 'early', null, [{ type: 'hook', grade: 'early' }]);
      }
      const t = state.timerMs + dt;
      if (t >= state.waitMs) {
        return {
          state: { ...state, phase: 'hooked', timerMs: t - state.waitMs },
          events: [{ type: 'bite' }],
        };
      }
      return { state: { ...state, timerMs: t }, events: [] };
    }

    case 'hooked': {
      const t = state.timerMs + dt;
      if (input.actionPressed && t <= rod.goodWindowMs) {
        const grade: HookGrade = t < FISHING_TIMING.perfectWindowMs ? 'perfect' : 'good';
        const perfect = grade === 'perfect';
        const catchId = input.pick
          ? input.pick(rng, perfect)
          : rollCatch(rng, { perfect, raining: input.raining, rarityBonus: input.rarityBonus }).id;
        const taps = catchId && input.fightTaps ? Math.max(0, Math.floor(input.fightTaps(catchId, perfect))) : 0;
        if (catchId && taps > 0) {
          return {
            state: { phase: 'fighting', timerMs: 0, waitMs: state.waitMs, grade, catchId, tapsLeft: taps },
            events: [{ type: 'hook', grade }, { type: 'fight', taps, speciesId: catchId }],
          };
        }
        return startReel({ ...state, timerMs: t }, grade, catchId, [{ type: 'hook', grade }]);
      }
      if (t > rod.goodWindowMs) {
        return startReel({ ...state, timerMs: t }, 'missed', null, [{ type: 'hook', grade: 'missed' }]);
      }
      return { state: { ...state, timerMs: t }, events: [] };
    }

    case 'fighting': {
      // Tap fast enough before the time runs out, or the fish breaks free. A Perfect hook was
      // already counted at the hook event, so an escape never takes it back.
      const t = state.timerMs + dt;
      const left = (state.tapsLeft ?? 0) - (input.actionPressed ? 1 : 0);
      if (left <= 0) {
        return startReel({ ...state, tapsLeft: 0 }, state.grade ?? 'good', state.catchId, [{ type: 'fight-tap', left: 0 }]);
      }
      if (t >= (input.fightMs ?? 3000)) {
        const id = state.catchId ?? '';
        return startReel({ ...state, tapsLeft: 0 }, state.grade ?? 'good', null, [{ type: 'escape', speciesId: id }]);
      }
      return {
        state: { ...state, timerMs: t, tapsLeft: left },
        events: input.actionPressed ? [{ type: 'fight-tap', left }] : [],
      };
    }

    case 'reeling': {
      const t = state.timerMs + dt;
      if (t >= FISHING_TIMING.reelMs) {
        const result: FishingResult = {
          success: state.catchId !== null,
          grade: state.grade,
          catchId: state.catchId,
        };
        return { state: IDLE_FISHING, events: [{ type: 'finish', result }] };
      }
      return { state: { ...state, timerMs: t }, events: [] };
    }
  }
}

/** Moves to the reel phase and adds the reel event after any events already queued. */
function startReel(
  state: FishingState,
  grade: HookGrade,
  catchId: string | null,
  before: FishingEvent[],
): FishingStep {
  const reel: FishingEvent = { type: 'reel', success: catchId !== null, catchId };
  return {
    state: { phase: 'reeling', timerMs: 0, waitMs: state.waitMs, grade, catchId },
    events: [...before, reel],
  };
}
