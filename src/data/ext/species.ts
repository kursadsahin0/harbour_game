import { ALL_SPECIES, type Rarity, type SpeciesDef } from '../fishing';
import type { DayPart, Season } from './calendar';
import { pick } from '../../i18n';

/**
 * Extra facts about every species (GDD 21 §21.3–21.4): home region for the encyclopedia, size and
 * weight for records, fight strength and the conditions under which a rod can catch it. Price,
 * rarity and units stay in data/fishing.ts (one home per fact).
 */
export type HomeRegion = 'A' | 'B' | 'C' | 'D';
export const HOME_REGIONS: readonly HomeRegion[] = ['A', 'B', 'C', 'D'];

export type Depth = 'shallow' | 'deep';

export interface SpeciesExt {
  readonly id: string;
  readonly home: HomeRegion;
  /** Length range in cm. */
  readonly minCm: number;
  readonly maxCm: number;
  /** Weight in grams = k × cm³. */
  readonly k: number;
  /** 0 none, 1 light, 2 strong, 3 very strong (GDD 21 §21.3 fight). */
  readonly fight: 0 | 1 | 2 | 3;
  /** Parts of the day it bites in; null = any. */
  readonly parts: readonly DayPart[] | null;
  /** Seasons it bites in; null = all year. */
  readonly seasons: readonly Season[] | null;
  /** In-season seasons: weight × 1.5. */
  readonly peak: readonly Season[];
  /** Bites only in rain. */
  readonly rainOnly: boolean;
  readonly depth: Depth;
  /** Lowest rod tier that can land it: 0 bamboo, 1 fiberglass, 2 carbon, 3 master. */
  readonly minRod: 0 | 1 | 2 | 3;
  readonly descTr: string;
  readonly descEn: string;
}

type Row = [
  id: string,
  home: HomeRegion,
  minCm: number,
  maxCm: number,
  k: number,
  fight: 0 | 1 | 2 | 3,
  parts: readonly DayPart[] | null,
  seasons: readonly Season[] | null,
  peak: readonly Season[],
  rainOnly: boolean,
  depth: Depth,
  minRod: 0 | 1 | 2 | 3,
  descTr: string,
  descEn: string,
];

const N: readonly DayPart[] = ['dusk', 'night'];
const DAWN: readonly DayPart[] = ['dawn', 'day'];

const ROWS: readonly Row[] = [
  ['anchovy', 'A', 8, 16, 0.008, 0, null, null, ['autumn', 'winter'], false, 'shallow', 0, 'Sürüyle gezen küçük gümüş balık. Limanın ekmeği.', 'A small silver schooling fish — the harbor’s bread and butter.'],
  ['sardine', 'A', 10, 20, 0.009, 0, null, null, ['summer'], false, 'shallow', 0, 'Yağlı, lezzetli; iskelenin müdavimi.', 'Oily and tasty; a regular at the pier.'],
  ['horse-mackerel', 'A', 14, 30, 0.009, 0, null, null, ['spring'], false, 'shallow', 0, 'Yanındaki kemik sırası onu ele verir.', 'The bony line along its side gives it away.'],
  ['red-mullet', 'A', 12, 28, 0.011, 1, null, null, ['spring'], false, 'shallow', 0, 'Bıyıklarıyla kumu yoklar.', 'Feels the sand with its whiskers.'],
  ['blue-crab', 'A', 9, 20, 0.08, 1, null, null, ['summer'], false, 'shallow', 0, 'Kıskaçlarına dikkat.', 'Mind the claws.'],
  ['golden-goby', 'A', 6, 14, 0.012, 1, null, null, [], false, 'shallow', 0, 'Kayaların arasında altın bir parıltı.', 'A golden flash between the rocks.'],
  ['old-gray', 'A', 120, 190, 0.012, 3, null, null, [], true, 'shallow', 0, 'Limanın efsanesi. Yalnızca yağmurda görünür.', 'The harbor’s legend. Shows itself only in the rain.'],
  ['mackerel', 'A', 20, 42, 0.008, 1, null, null, ['autumn'], false, 'deep', 0, 'Çizgili sırtıyla hızlı bir avcı.', 'A fast hunter with a striped back.'],
  ['sea-bream', 'A', 18, 45, 0.014, 1, null, null, ['summer'], false, 'deep', 0, 'Alnındaki altın şerit meşhurdur.', 'Famous for the gold band on its brow.'],
  ['sea-bass', 'A', 25, 80, 0.011, 2, null, null, ['winter'], false, 'deep', 1, 'Kurnaz ve güçlü; kolay pes etmez.', 'Clever and strong; it won’t give up easily.'],
  ['octopus', 'A', 30, 110, 0.02, 2, N, null, ['autumn'], false, 'deep', 1, 'Sekiz kolu, tek derdi: kaçmak.', 'Eight arms, one plan: escape.'],
  ['lobster', 'A', 25, 55, 0.03, 2, N, null, ['summer'], false, 'deep', 1, 'Gece avlanır, gündüz saklanır.', 'Hunts at night, hides by day.'],
  ['moonscale-snapper', 'A', 30, 70, 0.014, 2, ['night'], null, [], false, 'deep', 2, 'Pulları ay ışığında parlar.', 'Its scales glow in moonlight.'],
  ['garfish', 'A', 40, 85, 0.002, 1, DAWN, null, ['spring'], false, 'shallow', 0, 'Yeşil kılçıklı, gaga burunlu.', 'Green-boned, with a beak for a nose.'],
  ['scorpionfish', 'A', 12, 35, 0.02, 1, N, null, ['winter'], false, 'shallow', 0, 'Dikenleri zehirli; dikkatli tut.', 'Venomous spines — handle with care.'],
  ['conger', 'A', 80, 200, 0.0015, 3, ['night'], null, ['winter'], false, 'shallow', 1, 'Rıhtım taşlarının altında yaşar.', 'Lives under the quay stones.'],
  ['cuttlefish', 'A', 15, 40, 0.025, 1, null, ['spring', 'summer'], ['spring'], false, 'shallow', 0, 'Renk değiştirir, mürekkep fışkırtır.', 'Changes colour and squirts ink.'],
  ['sand-smelt', 'B', 7, 14, 0.007, 0, null, null, ['summer'], false, 'shallow', 0, 'Kıyıda parlayan ince gümüşler.', 'Slim silver flashes at the shore.'],
  ['sole', 'B', 20, 50, 0.012, 1, N, null, ['autumn'], false, 'shallow', 0, 'Kuma gömülü yassı bir balık.', 'A flatfish buried in the sand.'],
  ['striped-bream', 'B', 18, 40, 0.014, 1, null, null, ['summer'], false, 'shallow', 0, 'Dikey çizgileri vardır.', 'Wears vertical stripes.'],
  ['cockle', 'B', 3, 6, 0.4, 0, DAWN, null, [], false, 'shallow', 0, 'Kumda saklanan kabuklu.', 'A shellfish hiding in the sand.'],
  ['parrotfish', 'B', 25, 50, 0.014, 2, ['day'], ['summer', 'autumn'], ['summer'], false, 'shallow', 1, 'Mercanları kemirir, rengârenktir.', 'Nibbles coral, bright as a parrot.'],
  ['sea-turtle-carp', 'B', 50, 110, 0.013, 2, ['dusk'], null, ['summer'], false, 'deep', 2, 'Pulları incinin rengini taşır.', 'Its scales have the sheen of pearl.'],
  ['bonito', 'B', 35, 75, 0.011, 2, DAWN, ['autumn', 'winter'], ['autumn'], false, 'deep', 1, 'Göç mevsiminde sürüyle gelir.', 'Arrives in schools in migration season.'],
  ['bluefish', 'B', 35, 90, 0.01, 2, ['dusk'], ['autumn'], ['autumn'], false, 'deep', 1, 'Dişlek ve hırslı.', 'Toothy and greedy.'],
  ['glass-ray', 'B', 100, 180, 0.01, 3, ['night'], ['summer'], [], false, 'deep', 2, 'Yazın gece yarısı, saydam kanatlarıyla süzülür.', 'Glides on clear wings at summer midnight.'],
  ['cod', 'C', 35, 110, 0.01, 1, null, ['autumn', 'winter', 'spring'], ['winter'], false, 'shallow', 0, 'Soğuk suların klasiği.', 'A cold-water classic.'],
  ['pollock', 'C', 30, 80, 0.009, 1, null, null, ['winter'], false, 'shallow', 0, 'Kayalıklarda sürüyle dolaşır.', 'Roams the rocks in schools.'],
  ['wolffish', 'C', 50, 120, 0.009, 2, N, null, ['winter'], false, 'shallow', 1, 'Çene kuvvetiyle midye kırar.', 'Cracks mussels with its jaws.'],
  ['monkfish', 'C', 40, 120, 0.02, 2, ['night'], null, ['autumn'], false, 'deep', 1, 'Başındaki fenerle av çeker.', 'Lures prey with the lantern on its head.'],
  ['spider-crab', 'C', 12, 30, 0.06, 1, null, null, ['spring'], false, 'shallow', 0, 'Uzun bacaklı, ağır adımlı.', 'Long legs, slow steps.'],
  ['halibut', 'C', 70, 200, 0.012, 3, null, ['winter', 'spring'], ['winter'], false, 'deep', 2, 'Dev bir yassı balık; derinlerin hükümdarı.', 'A giant flatfish, ruler of the deep.'],
  ['swordfish', 'C', 120, 300, 0.006, 3, ['day'], ['summer'], ['summer'], false, 'deep', 2, 'Kılıcıyla suyu yarar.', 'Cuts the sea with its sword.'],
  ['iron-jaw', 'C', 150, 240, 0.011, 3, ['dawn'], ['winter'], [], true, 'deep', 3, 'Kış fırtınasının şafağında, demir dişleriyle.', 'At a winter storm’s dawn, with iron teeth.'],
  ['grey-mullet', 'D', 25, 60, 0.011, 1, null, null, ['spring'], false, 'shallow', 0, 'Haliçte sürüyle zıplar.', 'Leaps in schools across the estuary.'],
  ['eel', 'D', 40, 110, 0.0018, 2, N, null, ['autumn'], false, 'shallow', 0, 'Kaygan ve inatçı.', 'Slippery and stubborn.'],
  ['flounder', 'D', 20, 45, 0.015, 1, null, null, ['spring'], false, 'shallow', 0, 'Çamurda iki gözü yukarı bakar.', 'Lies in the mud with both eyes up.'],
  ['shrimp', 'D', 5, 15, 0.012, 0, null, null, ['summer'], false, 'shallow', 0, 'Tuzlanın kenarında bolca bulunur.', 'Plentiful at the edge of the salt pans.'],
  ['sturgeon', 'D', 90, 250, 0.006, 3, DAWN, ['spring', 'autumn'], ['spring'], false, 'deep', 2, 'Havyarıyla ünlü, kadim bir balık.', 'An ancient fish, famous for its roe.'],
  ['bluefin-tuna', 'D', 120, 280, 0.013, 3, ['day'], ['summer', 'autumn'], ['summer'], false, 'deep', 2, 'Açık denizin gücü.', 'The power of the open sea.'],
  ['salt-king', 'D', 180, 300, 0.01, 3, ['night'], ['autumn'], [], false, 'deep', 3, 'Saltmere masallarının dev mersini.', 'The giant sturgeon of the Saltmere tales.'],
];

export const SPECIES_EXT: Readonly<Record<string, SpeciesExt>> = Object.fromEntries(
  ROWS.map(([id, home, minCm, maxCm, k, fight, parts, seasons, peak, rainOnly, depth, minRod, descTr, descEn]) => [
    id,
    { id, home, minCm, maxCm, k, fight, parts, seasons, peak, rainOnly, depth, minRod, descTr, descEn },
  ]),
);

/** Every species, in encyclopedia order (grouped by home region, then the data order). */
export const ALL_SPECIES_EXT: readonly SpeciesDef[] = HOME_REGIONS.flatMap((r) => ALL_SPECIES.filter((s) => SPECIES_EXT[s.id]?.home === r));

export function extOf(id: string): SpeciesExt {
  const e = SPECIES_EXT[id];
  if (!e) throw new Error(`No extended data for species "${id}"`);
  return e;
}

export function speciesName(id: string): string {
  const s = ALL_SPECIES.find((x) => x.id === id);
  return s ? pick(s.nameTr, s.nameEn) : id;
}

export function speciesDesc(id: string): string {
  const e = SPECIES_EXT[id];
  return e ? pick(e.descTr, e.descEn) : '';
}

export const RARITY_ORDER: readonly Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export function isRarePlus(r: Rarity): boolean {
  return r === 'rare' || r === 'epic' || r === 'legendary';
}

export interface Conditions {
  readonly part: DayPart;
  readonly season: Season;
  readonly raining: boolean;
  readonly rodTier: number;
}

/** True when the species bites now (its time, season, weather and the rod allow it). */
export function bitesNow(id: string, c: Conditions): boolean {
  const e = SPECIES_EXT[id];
  if (!e) return false;
  if (e.parts && !e.parts.includes(c.part)) return false;
  if (e.seasons && !e.seasons.includes(c.season)) return false;
  if (e.rainOnly && !c.raining) return false;
  return c.rodTier >= e.minRod;
}

/**
 * Size of one catch: a triangular roll leaning to the middle of the range, so records are rare.
 * Returns length in cm (one decimal) and weight in grams (whole).
 */
export function rollSize(id: string, rng: () => number): { readonly cm: number; readonly grams: number } {
  const e = extOf(id);
  const u = (rng() + rng()) / 2;
  const cm = Math.round((e.minCm + (e.maxCm - e.minCm) * u) * 10) / 10;
  const grams = Math.max(1, Math.round(e.k * cm * cm * cm));
  return { cm, grams };
}
