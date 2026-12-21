import { describe, expect, it } from 'vitest';
import { ConstructionSystem } from './ConstructionSystem';
import { EconomySystem } from './EconomySystem';
import { GameClock } from './GameClock';
import { PlacementSession } from './placementSession';

function setup(player?: { tx: number; ty: number }) {
  const clock = new GameClock();
  const wallet = new EconomySystem(5000);
  const construction = new ConstructionSystem(clock, { harborLevel: 4, playerTile: () => player });
  return { clock, wallet, construction };
}

describe('placement session', () => {
  it('starts on the first valid plot and lists every candidate with its check', () => {
    const s = setup();
    const session = new PlacementSession(s.construction, 'warehouse');
    expect(session.options.map((o) => [o.plot.id, o.failure])).toEqual([
      ['p_shore_a', null],
      ['p_shore_b', null],
    ]);
    expect(session.current?.plot.id).toBe('p_shore_a');
  });

  it('marks the plot the player stands on as invalid and starts on the other one', () => {
    const s = setup({ tx: 2.5, ty: 18.5 });
    const session = new PlacementSession(s.construction, 'warehouse');
    expect(session.options[0].failure).toBe('player-inside');
    expect(session.current?.plot.id).toBe('p_shore_b');
  });

  it('selects by tapping a plot tile and by cycling', () => {
    const s = setup();
    const session = new PlacementSession(s.construction, 'netWorkshop');
    expect(session.selectAt({ tx: 3.4, ty: 23.2 })).toBe(true);
    expect(session.current?.plot.id).toBe('p_shore_b');
    expect(session.selectAt({ tx: 10, ty: 11 })).toBe(false);
    session.cycle(1);
    expect(session.current?.plot.id).toBe('p_shore_a');
  });

  it('confirming builds on the chosen plot, and the plot is then taken', () => {
    const s = setup();
    const session = new PlacementSession(s.construction, 'warehouse');
    session.cycle(1);
    const quote = session.quote(s.wallet.balance);
    expect(quote).toMatchObject({ ok: true, plotId: 'p_shore_b' });
    expect(s.construction.start(quote, s.wallet).ok).toBe(true);
    const next = new PlacementSession(s.construction, 'netWorkshop');
    expect(next.options.find((o) => o.plot.id === 'p_shore_b')?.failure).toBe('plot-occupied');
  });
});
