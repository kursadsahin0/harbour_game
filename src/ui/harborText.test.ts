import { describe, expect, it } from 'vitest';
import { buildingEffects } from '../systems/buildingEffects';
import { ConstructionSystem } from '../systems/ConstructionSystem';
import { EconomySystem } from '../systems/EconomySystem';
import { GameClock } from '../systems/GameClock';
import { levelProgress } from '../systems/ReputationSystem';
import { buildingCard, nextLevelLine, reputationLine, thresholdsLine } from './harborText';

function setup(level: number, balance: number) {
  const clock = new GameClock();
  const construction = new ConstructionSystem(clock, { harborLevel: level });
  const wallet = new EconomySystem(balance);
  const card = (id: Parameters<typeof buildingCard>[0]) =>
    buildingCard(id, construction, wallet.balance, buildingEffects(construction.buildingLevels));
  return { clock, construction, wallet, card };
}

describe('building cards', () => {
  it('shows the level requirement for locked buildings', () => {
    const s = setup(1, 5000);
    expect(s.card('warehouse')).toMatchObject({ button: 'Liman Sv.2 gerekli', action: 'none', state: 'Yapılmadı' });
    expect(s.card('lighthouse')).toMatchObject({ button: 'Liman Sv.4 gerekli', state: 'Harabe' });
    expect(s.card('pier').title).toBe('İskele · 2/5 yer');
  });

  it('asks for a plot when a plot building can be built, and says how much is missing otherwise', () => {
    expect(setup(2, 5000).card('warehouse')).toMatchObject({ button: 'Yer seç · 800 ₵', action: 'place' });
    expect(setup(2, 500).card('warehouse')).toMatchObject({ button: '300 ₵ eksik', action: 'none' });
  });

  it('confirms in place for the pier, stall upgrades and the lighthouse', () => {
    expect(setup(2, 5000).card('pier')).toMatchObject({ button: 'Uzat · 500 ₵', action: 'confirm' });
    expect(setup(3, 5000).card('stall')).toMatchObject({ title: 'Balık Tezgâhı Sv.1', button: 'Yükselt · 1.200 ₵', action: 'confirm' });
    expect(setup(4, 20000).card('lighthouse')).toMatchObject({ button: 'Onar · 10.000 ₵', action: 'confirm' });
    expect(setup(3, 5000).card('noticeBoard')).toMatchObject({ button: 'Görevle açılır', action: 'none' });
  });

  it('shows the construction progress on the building being built, and blocks the others', () => {
    const s = setup(2, 5000);
    expect(s.construction.start(s.construction.quote('pier', null, s.wallet.balance), s.wallet).ok).toBe(true);
    s.clock.advance(4000);
    const pier = s.card('pier');
    expect(pier.state).toBe('İnşaat · 6 sn kaldı');
    expect(pier.progress).toBeCloseTo(0.4);
    expect(pier.button).toBe('İnşa ediliyor…');
    expect(s.card('warehouse').button).toBe('Başka inşaat var');
  });
});

describe('reputation lines', () => {
  it('reads the progress toward the next level', () => {
    expect(reputationLine(levelProgress(820))).toBe('★ 820 / 1.500');
    expect(nextLevelLine(levelProgress(820))).toBe("Sv.4'e 680 ★ kaldı");
    expect(nextLevelLine(levelProgress(4000))).toContain('MVP sonu');
    expect(reputationLine(levelProgress(4000))).toContain('en yüksek');
    expect(thresholdsLine()).toBe('Sv.2 200 · Sv.3 600 · Sv.4 1.500 · Sv.5 3.500');
  });
});
