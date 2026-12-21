import { describe, expect, it } from 'vitest';
import { applyViewAction, isFullScreen, onInteract, onRangeCheck, type OpenView } from './interactionState';

const DEPOT = { kind: 'depot' as const };
const CRATE = { kind: 'panel' as const };

describe('opening and closing the depot', () => {
  it('opens the depot screen when E is pressed near the depot', () => {
    const action = onInteract(null, DEPOT);
    expect(action).toEqual({ type: 'open', view: 'depot' });
    expect(applyViewAction(null, action)).toBe('depot');
  });

  it('closes the depot screen on the next E', () => {
    const action = onInteract('depot', DEPOT);
    expect(action).toEqual({ type: 'close', view: 'depot' });
    expect(applyViewAction('depot', action)).toBeNull();
  });

  it('opens and closes in a full round trip', () => {
    let open: OpenView = null;
    open = applyViewAction(open, onInteract(open, DEPOT));
    expect(open).toBe('depot');
    open = applyViewAction(open, onInteract(open, DEPOT));
    expect(open).toBeNull();
  });

  it('does nothing when E is pressed with nothing in range', () => {
    expect(onInteract(null, null)).toBeNull();
  });

  it('closes the depot when the player walks out of range', () => {
    expect(onRangeCheck('depot', null)).toEqual({ type: 'close', view: 'depot' });
    expect(onRangeCheck('depot', 'panel')).toEqual({ type: 'close', view: 'depot' });
  });

  it('keeps the depot open while the player stays in range', () => {
    expect(onRangeCheck('depot', 'depot')).toBeNull();
  });
});

describe('the market screen', () => {
  const MARKET = { kind: 'market' as const };

  it('opens with E near the market and closes on the next E', () => {
    expect(onInteract(null, MARKET)).toEqual({ type: 'open', view: 'market' });
    expect(onInteract('market', MARKET)).toEqual({ type: 'close', view: 'market' });
  });

  it('closes when the player walks away, and only then', () => {
    expect(onRangeCheck('market', 'market')).toBeNull();
    expect(onRangeCheck('market', null)).toEqual({ type: 'close', view: 'market' });
    expect(onRangeCheck('market', 'depot')).toEqual({ type: 'close', view: 'market' });
  });

  it('is a full screen like the depot; info panels are not', () => {
    expect(isFullScreen('market')).toBe(true);
    expect(isFullScreen('depot')).toBe(true);
    expect(isFullScreen('panel')).toBe(false);
    expect(isFullScreen(null)).toBe(false);
  });
});

describe('the fleet screen', () => {
  const FLEET = { kind: 'fleet' as const };

  it('opens with E at the dock board, closes on the next E or when walking away', () => {
    expect(onInteract(null, FLEET)).toEqual({ type: 'open', view: 'fleet' });
    expect(onInteract('fleet', FLEET)).toEqual({ type: 'close', view: 'fleet' });
    expect(onRangeCheck('fleet', 'fleet')).toBeNull();
    expect(onRangeCheck('fleet', null)).toEqual({ type: 'close', view: 'fleet' });
  });

  it('is a full screen', () => {
    expect(isFullScreen('fleet')).toBe(true);
  });
});

describe('the existing info panels still work', () => {
  it('opens an info panel for a panel object, and closes it on the next E', () => {
    expect(onInteract(null, CRATE)).toEqual({ type: 'open', view: 'panel' });
    expect(onInteract('panel', CRATE)).toEqual({ type: 'close', view: 'panel' });
  });

  it('does not close an info panel by range', () => {
    expect(onRangeCheck('panel', null)).toBeNull();
  });

  it('closes the open view first, instead of opening a second one', () => {
    expect(onInteract('panel', DEPOT)).toEqual({ type: 'close', view: 'panel' });
  });
});
