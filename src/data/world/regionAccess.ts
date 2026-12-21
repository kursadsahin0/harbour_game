import type { TilePoint } from '../../render/iso';
import type { TileRect } from '../../render/iso';
import type { DockId } from './ports';
import { regionById, type RegionId } from './regions';

/**
 * Who may sail where (P13.6), as plain data. Every value comes from the approved plan, nothing is
 * new: P13.0 §6.3 and §8.2 ("bölgeye giriş = liman seviyesi + tekne sınıfı", D-P13-12) with the GDD
 * levels and boats (GDD 04 boats table, GDD 10 §17.3 level table, GDD 11 zone table).
 *
 * | Area | Harbor level | Boat class | Source |
 * |---|---|---|---|
 * | A Last Harbor & Grey Coast | — | — | start region, always open (P13.0 §8.1) |
 * | B Sandpiper Islands | 3 | Motorbot | P13.0 §8.2 row 3 |
 * | C Grey Wind Rocks | 5 | Trol | P13.0 §8.2 row 5 |
 * | C north strip (Z5 Northern Ice) | 11 | Gırgır | GDD 11 zone table, P13.0 §4 |
 * | D Saltmere (visit) | 3 | Motorbot | P13.0 §8.2 row 3, §3 |
 * | E Far Waters (Z4) | 8 | Gırgır | P13.0 §8.2 row 8, GDD 10, GDD 11 |
 *
 * The open sea between the regions belongs to no area and is always open (P13.4 behaviour).
 * A fishing licence is not an access right (D-P13-12): licences stay with the fleet's zones.
 * Exploration rewards are 0 ₵ and 0 ★ (D-P13-05), so no reward is defined here.
 */

/** The boat classes in their GDD order. The purse seiner (Gırgır) is a Phase 2 boat: not in the game yet. */
export const BOAT_CLASS_ORDER = ['rowboat', 'motorSkiff', 'trawler', 'purseSeiner'] as const;
export type BoatClassId = (typeof BOAT_CLASS_ORDER)[number];

export const BOAT_CLASS_NAME_TR: Readonly<Record<BoatClassId, string>> = {
  rowboat: 'Kayık',
  motorSkiff: 'Motorbot',
  trawler: 'Trol',
  purseSeiner: 'Gırgır',
};

/** Classes the player can own in this build (GDD 04: the purse seiner comes in Phase 2). */
export const BOAT_CLASSES_IN_GAME: readonly BoatClassId[] = ['rowboat', 'motorSkiff', 'trawler'];

export interface AccessRequirement {
  /** Lowest harbor level, or null when none is needed. */
  readonly harborLevel: number | null;
  /** Lowest boat class among the boats the player owns, or null when none is needed. */
  readonly boatClass: BoatClassId | null;
}

export type AccessAreaId = RegionId | 'C-z5';

export interface AccessArea {
  readonly id: AccessAreaId;
  /** The region the area belongs to (the Z5 strip lies inside C). */
  readonly regionId: RegionId;
  readonly name: string;
  /** Tile rectangle, from the world data (regions.ts): never a second coordinate system. */
  readonly rect: TileRect;
  readonly requirement: AccessRequirement;
}

const z5 = regionById('C').subzones.find((z) => z.id === 'z5North');
if (!z5) throw new Error('regions.ts: the C region lost its Z5 strip');

/**
 * Access areas, most specific first: a cell in the Z5 strip is the strip, not the rest of C.
 */
export const ACCESS_AREAS: readonly AccessArea[] = [
  { id: 'C-z5', regionId: 'C', name: 'Northern Ice Waters (Z5)', rect: z5.rect, requirement: { harborLevel: 11, boatClass: 'purseSeiner' } },
  { id: 'A', regionId: 'A', name: regionById('A').name, rect: regionById('A').rect, requirement: { harborLevel: null, boatClass: null } },
  { id: 'B', regionId: 'B', name: regionById('B').name, rect: regionById('B').rect, requirement: { harborLevel: 3, boatClass: 'motorSkiff' } },
  { id: 'C', regionId: 'C', name: regionById('C').name, rect: regionById('C').rect, requirement: { harborLevel: 5, boatClass: 'trawler' } },
  { id: 'D', regionId: 'D', name: regionById('D').name, rect: regionById('D').rect, requirement: { harborLevel: 3, boatClass: 'motorSkiff' } },
  { id: 'E', regionId: 'E', name: regionById('E').name, rect: regionById('E').rect, requirement: { harborLevel: 8, boatClass: 'purseSeiner' } },
];

/** What the sea map says about each region (short design text from P13.0 §3–§4; no new content). */
export interface RegionInfo {
  readonly id: RegionId;
  readonly descriptionTr: string;
  /** Where the label sits on the sea map: a real world tile (the region's main island or port). */
  readonly label: TilePoint;
  /** The port of the region (P13.5), if it has one. Far Waters has none. */
  readonly dock: DockId | null;
}

export const REGION_INFO: readonly RegionInfo[] = [
  { id: 'A', descriptionTr: 'Başlangıç limanı ve Gri Kıyı anakarası: liman köyü, fener kayalığı.', label: { tx: -20, ty: 20 }, dock: 'lastHarbor' },
  { id: 'B', descriptionTr: 'Kıyı Resifi (Z2) adaları: köy adası, mercan adacığı, kaplumbağa kumsalı.', label: { tx: 96, ty: 104 }, dock: 'sandpiper' },
  { id: 'C', descriptionTr: 'Kuzeyde sert dalgalı kayalık adalar ve Crowhead. Daha kuzeyi Z5 buz suları.', label: { tx: 100, ty: -38 }, dock: 'crowhead' },
  { id: 'D', descriptionTr: 'Güney kıyısında taş rıhtımlı ticaret limanı. Ticaret ileriki fazda açılır.', label: { tx: 6, ty: 140 }, dock: 'saltmere' },
  { id: 'E', descriptionTr: 'Derin hendeğin ardındaki sisli uzak adalar (Z4). Liman yok.', label: { tx: 170, ty: 106 }, dock: null },
];

export function regionInfo(id: RegionId): RegionInfo {
  const r = REGION_INFO.find((x) => x.id === id);
  if (!r) throw new Error(`unknown region ${id}`);
  return r;
}

export function accessArea(id: AccessAreaId): AccessArea {
  const a = ACCESS_AREAS.find((x) => x.id === id);
  if (!a) throw new Error(`unknown access area ${id}`);
  return a;
}

/** The access area a tile lies in (the Z5 strip before C), or null on the open sea. */
export function accessAreaAt(tx: number, ty: number): AccessArea | null {
  const x = Math.floor(tx);
  const y = Math.floor(ty);
  for (const a of ACCESS_AREAS) {
    const r = a.rect;
    if (x >= r.tx0 && x <= r.tx1 && y >= r.ty0 && y <= r.ty1) return a;
  }
  return null;
}
