import { BUILDINGS, levelDef, maxLevelOf, type BuildingId } from '../data/buildings';
import { HARBOR_LEVELS, MAX_HARBOR_LEVEL } from '../data/progression';
import type { BuildingEffects } from '../systems/buildingEffects';
import type { BuildQuote, ConstructionSystem } from '../systems/ConstructionSystem';
import type { LevelProgress } from '../systems/ReputationSystem';
import { coins, formatDuration } from './fleetText';

/**
 * What one building card on the harbor screen says, from ConstructionSystem's checks. Pure, so
 * the wording can be tested without Phaser. The card never decides anything itself: the button
 * is enabled only when the construction quote is ok.
 */
export type CardAction = 'place' | 'confirm' | 'none';

export interface BuildingCard {
  readonly id: BuildingId;
  readonly title: string;
  readonly state: string;
  readonly effect: string;
  readonly button: string;
  readonly action: CardAction;
  /** Construction progress 0..1 while this building is being built. */
  readonly progress: number | null;
  readonly quote: BuildQuote;
}

export function buildingCard(id: BuildingId, construction: ConstructionSystem, balance: number, effects: BuildingEffects): BuildingCard {
  const def = BUILDINGS[id];
  const level = construction.levelOf(id);
  const max = maxLevelOf(id);
  const site = construction.site;
  const building = site?.buildingId === id;

  // Plot buildings are checked against their first valid plot, so the card can say whether
  // there is room at all before the player picks one.
  let quote: BuildQuote;
  if (construction.needsPlot(id)) {
    const free = construction.plotOptions(id).find((o) => o.failure === null);
    quote = construction.quote(id, free?.plot.id ?? null, balance);
  } else {
    quote = construction.quote(id, null, balance);
  }

  const title = id === 'pier' ? `İskele · ${effects.berths}/5 yer` : level > 0 && max > 1 ? `${def.nameTr} Sv.${level}` : def.nameTr;

  let state: string;
  let progress: number | null = null;
  if (building) {
    const p = construction.progress();
    progress = p?.fraction ?? 0;
    state = `İnşaat · ${formatDuration(p?.remainingMs ?? 0)} kaldı`;
  } else if (id === 'pier') {
    state = level > 0 ? `${level} uzatma yapıldı` : 'Uzatma yok';
  } else if (level === 0) {
    state = def.ruinedAtStart ? 'Harabe' : 'Yapılmadı';
  } else if (level >= max) {
    state = def.ruinedAtStart ? 'Onarıldı' : 'En üst seviye';
  } else {
    state = 'Çalışıyor';
  }

  const next = levelDef(id, level + 1);
  const current = levelDef(id, level);
  const effect = next ? next.effectTr : (current?.effectTr ?? '');

  return { id, title, state, effect, ...buttonFor(id, quote, level, building, balance, construction), progress, quote };
}

function buttonFor(
  id: BuildingId,
  quote: BuildQuote,
  level: number,
  building: boolean,
  balance: number,
  construction: ConstructionSystem,
): { button: string; action: CardAction } {
  const def = BUILDINGS[id];
  const verb = id === 'pier' ? 'Uzat' : def.ruinedAtStart && level === 0 ? 'Onar' : level > 0 ? 'Yükselt' : 'İnşa et';
  if (quote.ok) {
    const price = quote.price > 0 ? ` · ${coins(quote.price)}` : '';
    return construction.needsPlot(id) ? { button: `Yer seç${price}`, action: 'place' } : { button: `${verb}${price}`, action: 'confirm' };
  }
  switch (quote.reason) {
    case 'max-level':
      return { button: 'En üst seviye', action: 'none' };
    case 'harbor-level':
      return { button: `Liman Sv.${quote.unlockHarborLevel} gerekli`, action: 'none' };
    case 'via-quest':
      return { button: 'Görevle açılır', action: 'none' };
    case 'site-busy':
      return { button: building ? 'İnşa ediliyor…' : 'Başka inşaat var', action: 'none' };
    case 'insufficient-funds':
      return { button: `${coins(quote.price - balance)} eksik`, action: 'none' };
    case 'needs-plot':
      return { button: 'Boş arsa yok', action: 'none' };
    default:
      return { button: 'Yer seç', action: construction.needsPlot(id) ? 'place' : 'none' };
  }
}

/** Header line: "★ 820 / 1.500" or "★ 3.620 · en yüksek seviye". */
export function reputationLine(p: LevelProgress): string {
  if (p.nextAt === null) {
    return `★ ${coinsless(p.stars)} · en yüksek seviye`;
  }
  return `★ ${coinsless(p.stars)} / ${coinsless(p.nextAt)}`;
}

/** "Sv.4'e 680 ★ kaldı" or the max-level note. */
export function nextLevelLine(p: LevelProgress): string {
  if (p.nextAt === null || p.level >= MAX_HARBOR_LEVEL) {
    return 'MVP sonu: tüm liman seviyeleri açıldı.';
  }
  return `Sv.${p.level + 1}'e ${coinsless(p.toNext)} ★ kaldı`;
}

/** Thresholds as a reminder line: "Sv.2 200 · Sv.3 600 · …". */
export function thresholdsLine(): string {
  return HARBOR_LEVELS.slice(1)
    .map((l) => `Sv.${l.level} ${coinsless(l.stars)}`)
    .join(' · ');
}

function coinsless(n: number): string {
  return coins(n).replace(/\s*₵$/, '');
}

/** Tobias's one line at a level-up (GDD 17.4). Flavour only. */
export const TOBIAS_LINES: Readonly<Record<number, string>> = {
  2: '"İskele yeniden canlanıyor. Tıpkı deden zamanındaki gibi."',
  3: '"Kıyı Resifi\'ne motorla gidilir. Hazırsan lisansı al."',
  4: '"Fener yeniden yanarsa, liman gerçekten geri döner."',
  5: '"Last Harbor artık son değil. Aferin, kaptan."',
};
