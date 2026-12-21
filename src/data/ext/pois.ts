import type { HomeRegion } from './species';

/**
 * Points of interest, wrecks and dig sites (GDD 21 §21.13–21.14). Positions are hand-checked
 * against the terrain by tests (poiPlacement.test.ts): land points stand on walkable ground
 * reachable from the region's dock; sea points on open, boat-reachable water.
 */
export type PoiKind = 'cove' | 'vista' | 'gather' | 'relic' | 'event';

export interface PoiDef {
  readonly id: string;
  readonly kind: PoiKind;
  readonly region: HomeRegion;
  readonly tx: number;
  readonly ty: number;
  readonly nameTr: string;
  readonly nameEn: string;
  readonly textTr: string;
  readonly textEn: string;
  /** Gather points: what one daily pick gives (ids → [min, max]). */
  readonly gather?: Readonly<Record<string, readonly [number, number]>>;
  /** Relic points: the one-time relic and coins. */
  readonly relic?: { readonly items: Readonly<Record<string, number>>; readonly coins: number; readonly flag?: string };
  /** Events: when (part of day and season) and what. */
  readonly event?: { readonly part: 'dawn' | 'day' | 'dusk' | 'night'; readonly season: 'spring' | 'summer' | 'autumn' | 'winter' | null; readonly item: string; readonly qty: number; readonly coins: number };
  /** Vistas: wreck revealed. */
  readonly reveals?: string;
}

const P = (p: PoiDef): PoiDef => p;

export const POIS: readonly PoiDef[] = [
  // ── A: Last Harbor mainland ──
  P({ id: 'a-cove', kind: 'cove', region: 'A', tx: 3.5, ty: -3.5, nameTr: 'Sessiz Koy', nameEn: 'Quiet Cove', textTr: 'Kayaların arasında gizli bir koy. Balıklar burada rahat.', textEn: 'A cove hidden among the rocks. The fish are at ease here.' }),
  P({ id: 'a-vista', kind: 'vista', region: 'A', tx: -16.5, ty: 18.5, nameTr: 'Çam Tepesi', nameEn: 'Pine Hill', textTr: 'Tepeden bütün liman görünüyor. Kuzeyde suyun rengi koyulaşıyor…', textEn: 'The whole harbor lies below. To the north, the water darkens…', reveals: 'wreck-a1' }),
  P({ id: 'a-gather', kind: 'gather', region: 'A', tx: -2.5, ty: 29.5, nameTr: 'Güney Kumsalı', nameEn: 'South Beach', textTr: 'Dalgaların bıraktıkları.', textEn: 'What the waves left behind.', gather: { driftwood: [1, 3], shell: [0, 1] } }),
  P({ id: 'a-bottle', kind: 'relic', region: 'A', tx: -22.5, ty: 28.5, nameTr: 'Kıyıdaki Şişe', nameEn: 'Bottle on the Shore', textTr: 'Mantarı mühürlü bir şişe… içinde bir mektup ve bir harita parçası!', textEn: 'A bottle with a sealed cork… a letter and a map piece inside!', relic: { items: { relicLetter: 1, map1a: 1 }, coins: 0, flag: 'bottleFound' } }),
  P({ id: 'a-relic', kind: 'relic', region: 'A', tx: -19.5, ty: 6.5, nameTr: 'Eski Fener Taşı', nameEn: 'Old Beacon Stone', textTr: 'Yosunlu bir taşın dibinde pirinç bir fener.', textEn: 'A brass lantern at the foot of a mossy stone.', relic: { items: { relicLantern: 1 }, coins: 80 } }),
  P({ id: 'a-event', kind: 'event', region: 'A', tx: -10.5, ty: -2.5, nameTr: 'Şafak Martıları', nameEn: 'Dawn Gulls', textTr: 'Şafakta martılar burada toplanır ve bazen parlak şeyler düşürür.', textEn: 'At dawn the gulls gather here and sometimes drop shiny things.', event: { part: 'dawn', season: null, item: 'glassFloat', qty: 1, coins: 15 } }),
  // ── B: Sandpiper ──
  P({ id: 'b-cove', kind: 'cove', region: 'B', tx: 88.5, ty: 77.5, nameTr: 'Mercan Koyu', nameEn: 'Coral Cove', textTr: 'Berrak su, renkli balıklar.', textEn: 'Clear water, colourful fish.' }),
  P({ id: 'b-gather', kind: 'gather', region: 'B', tx: 76.5, ty: 77.5, nameTr: 'Kabuk Sahili', nameEn: 'Shell Beach', textTr: 'Kum kabukla dolu.', textEn: 'The sand is full of shells.', gather: { shell: [2, 4], glassFloat: [0, 1] } }),
  P({ id: 'b-relic', kind: 'relic', region: 'B', tx: 82.5, ty: 77.5, nameTr: 'Uğur Taşı', nameEn: 'Luck Stone', textTr: 'Taşın oyuğunda kabuk bir muska.', textEn: 'A shell charm in a hollow of the stone.', relic: { items: { relicAmulet: 1 }, coins: 100 } }),
  P({ id: 'b-event', kind: 'event', region: 'B', tx: 79.5, ty: 76.5, nameTr: 'Kaplumbağa Kumsalı', nameEn: 'Turtle Sands', textTr: 'Yaz gecelerinde kaplumbağalar yumurtlamaya gelir.', textEn: 'On summer nights the turtles come to lay their eggs.', event: { part: 'night', season: 'summer', item: 'pearl', qty: 1, coins: 60 } }),
  P({ id: 'b-vista', kind: 'vista', region: 'B', tx: 86.5, ty: 75.5, nameTr: 'Rüzgâr Kayası', nameEn: 'Wind Rock', textTr: 'Doğuda bir direk tepesi sudan çıkıyor…', textEn: 'To the east a mast tip rises from the water…', reveals: 'wreck-b1' }),
  // ── C: Crowhead ──
  P({ id: 'c-cove', kind: 'cove', region: 'C', tx: 86.5, ty: -37.5, nameTr: 'Kuzgun Koyu', nameEn: 'Raven Cove', textTr: 'Kayaların gölgesinde soğuk, derin su.', textEn: 'Cold, deep water in the shadow of the rocks.' }),
  P({ id: 'c-gather', kind: 'gather', region: 'C', tx: 92.5, ty: -39.5, nameTr: 'Hurda Yığını', nameEn: 'Scrap Heap', textTr: 'Eski bir rıhtımın kalıntıları.', textEn: 'Remains of an old quay.', gather: { metalScrap: [1, 3], ice: [0, 2] } }),
  P({ id: 'c-relic', kind: 'relic', region: 'C', tx: 93.5, ty: -43.5, nameTr: 'Kâtibin Kulübesi', nameEn: 'Scribe’s Hut', textTr: 'Yıkık kulübede bir kuzgun tüyü kalem.', textEn: 'A raven quill in the ruined hut.', relic: { items: { relicFeather: 1 }, coins: 120 } }),
  P({ id: 'c-vista', kind: 'vista', region: 'C', tx: 90.5, ty: -36.5, nameTr: 'Kuzgun Burnu', nameEn: 'Raven Point', textTr: 'Kuzeyde köpüklü bir sığlık — orada bir şey var.', textEn: 'A foaming shoal to the north — something lies there.', reveals: 'wreck-c1' }),
  P({ id: 'c-event', kind: 'event', region: 'C', tx: 89.5, ty: -42.5, nameTr: 'Kış Buzu', nameEn: 'Winter Ice', textTr: 'Kışın mağara ağzında buz sarkıtları.', textEn: 'In winter, icicles at the cave mouth.', event: { part: 'day', season: 'winter', item: 'ice', qty: 4, coins: 20 } }),
  // ── D: Saltmere ──
  P({ id: 'd-cove', kind: 'cove', region: 'D', tx: 13.5, ty: 148.5, nameTr: 'Haliç Ağzı', nameEn: 'Estuary Mouth', textTr: 'Tatlı suyla tuzlu suyun buluştuğu yer.', textEn: 'Where fresh water meets the sea.' }),
  P({ id: 'd-gather', kind: 'gather', region: 'D', tx: 8.5, ty: 131.5, nameTr: 'Tuzla', nameEn: 'Salt Pans', textTr: 'Güneşte kurumuş tuz kabukları.', textEn: 'Salt crusts dried in the sun.', gather: { salt: [2, 4] } }),
  P({ id: 'd-relic', kind: 'relic', region: 'D', tx: 7.5, ty: 147.5, nameTr: 'Eski Darphane', nameEn: 'Old Mint', textTr: 'Toprağın içinde parlayan bir gümüş sikke.', textEn: 'A silver coin gleaming in the soil.', relic: { items: { relicCoin: 1 }, coins: 150 } }),
  P({ id: 'd-vista', kind: 'vista', region: 'D', tx: 9.5, ty: 134.5, nameTr: 'Ambar Damı', nameEn: 'Warehouse Roof', textTr: 'Güneybatıda eski bir gemi iskeleti.', textEn: 'An old ship’s skeleton to the south-west.', reveals: 'wreck-d1' }),
  P({ id: 'd-event', kind: 'event', region: 'D', tx: 12.5, ty: 136.5, nameTr: 'Akşam Pazarı', nameEn: 'Evening Market', textTr: 'Sonbahar akşamlarında tüccarlar artan malları ucuza bırakır.', textEn: 'On autumn evenings traders leave their leftovers cheap.', event: { part: 'dusk', season: 'autumn', item: 'tin', qty: 3, coins: 0 } }),
];

/** Wrecks: salvaged from the captain boat when it is stopped within 2.5 tiles. */
export interface WreckDef {
  readonly id: string;
  readonly region: HomeRegion;
  readonly tx: number;
  readonly ty: number;
  readonly deep: boolean;
  readonly nameTr: string;
  readonly nameEn: string;
  /** One-time loot. */
  readonly loot: Readonly<Record<string, number>>;
  readonly coins: number;
  /** Every 3 days a small pick again. */
  readonly minor: Readonly<Record<string, number>>;
}

export const WRECKS: readonly WreckDef[] = [
  { id: 'wreck-a1', region: 'A', tx: 6.5, ty: -10.5, deep: false, nameTr: 'Marigold', nameEn: 'The Marigold', loot: { relicBell: 1, map1c: 1, metalScrap: 4 }, coins: 150, minor: { metalScrap: 2 } },
  { id: 'wreck-a2', region: 'A', tx: 40.5, ty: 30.5, deep: true, nameTr: 'Gri Rüzgâr', nameEn: 'Grey Wind', loot: { relicIdol: 1, stormSail: 1, cloth: 6 }, coins: 400, minor: { cloth: 2 } },
  { id: 'wreck-b1', region: 'B', tx: 96.5, ty: 70.5, deep: false, nameTr: 'Kum Kırlangıcı', nameEn: 'Sand Swallow', loot: { relicAnchor: 1, glassFloat: 4, rope: 6 }, coins: 180, minor: { glassFloat: 1 } },
  { id: 'wreck-b2', region: 'B', tx: 70.5, ty: 92.5, deep: true, nameTr: 'İnci Avcısı', nameEn: 'Pearl Hunter', loot: { relicPearlBox: 1, map3c: 1, pearl: 2 }, coins: 500, minor: { pearl: 1 } },
  { id: 'wreck-c1', region: 'C', tx: 84.5, ty: -52.5, deep: false, nameTr: 'Kuzgunun Hıncı', nameEn: 'Raven’s Spite', loot: { relicSpyglass: 1, metalScrap: 6 }, coins: 220, minor: { metalScrap: 3 } },
  { id: 'wreck-c2', region: 'C', tx: 110.5, ty: -30.5, deep: true, nameTr: 'Demir Lord', nameEn: 'Iron Lord', loot: { relicCompass: 1, map2c: 1, brassPropeller: 1 }, coins: 600, minor: { metalScrap: 4 } },
  { id: 'wreck-d1', region: 'D', tx: 26.5, ty: 158.5, deep: false, nameTr: 'Tuz Mavnası', nameEn: 'Salt Barge', loot: { relicMap: 1, map3b: 1, salt: 10 }, coins: 200, minor: { salt: 3 } },
  { id: 'wreck-d2', region: 'D', tx: 34.5, ty: 120.5, deep: true, nameTr: 'Hale’in Gururu', nameEn: 'Hale’s Pride', loot: { relicFigurehead: 1, goldenNet: 1, tin: 8 }, coins: 650, minor: { tin: 3 } },
];

/** Treasure dig sites: open when the three map pieces are held; dug with a shovel. */
export interface DigSiteDef {
  readonly map: string;
  readonly region: HomeRegion;
  readonly tx: number;
  readonly ty: number;
  readonly pieces: readonly string[];
  readonly coins: number;
  readonly loot: Readonly<Record<string, number>>;
  readonly clueTr: string;
  readonly clueEn: string;
}

export const DIG_SITES: readonly DigSiteDef[] = [
  { map: 'map1', region: 'A', tx: -14.5, ty: 27.5, pieces: ['map1a', 'map1b', 'map1c'], coins: 800, loot: { brassPropeller: 1, pearl: 1 }, clueTr: 'Çam tepesinin güneyinde, iki kayanın arasında.', clueEn: 'South of the pine hill, between two rocks.' },
  { map: 'map2', region: 'C', tx: 92.5, ty: -41.5, pieces: ['map2a', 'map2b', 'map2c'], coins: 1500, loot: { goldenNet: 1, pearl: 2 }, clueTr: 'Kuzgun’un yuvasının dibinde.', clueEn: 'At the foot of the raven’s nest.' },
  { map: 'map3', region: 'D', tx: 7.5, ty: 133.5, pieces: ['map3a', 'map3b', 'map3c'], coins: 2500, loot: { relicCrown: 1, stormSail: 1 }, clueTr: 'Tuzlanın en eski havuzunun altında.', clueEn: 'Beneath the oldest pan of the salt works.' },
];

export function poiById(id: string): PoiDef | undefined {
  return POIS.find((p) => p.id === id);
}

export function wreckById(id: string): WreckDef | undefined {
  return WRECKS.find((w) => w.id === id);
}
