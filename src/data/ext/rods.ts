import { BAMBOO_ROD, type RodDef } from '../fishing';
import { pick } from '../../i18n';

/**
 * Rods (GDD 03 §5.2, GDD 21 §21.3). Bamboo is the starting rod and keeps the exact BAMBOO_ROD
 * timings. Fiberglass and Carbon are bought at the Harbor Office; the Master Rod is crafted.
 */
export type RodId = 'bamboo' | 'fiberglass' | 'carbon' | 'master';
export const ROD_ORDER: readonly RodId[] = ['bamboo', 'fiberglass', 'carbon', 'master'];

export interface RodTier extends RodDef {
  readonly id: RodId;
  readonly tier: 0 | 1 | 2 | 3;
  readonly nameEn: string;
  /** Coin price at the Harbor Office; null = not sold (starting rod or crafted). */
  readonly price: number | null;
  readonly unlockHarborLevel: number;
  /** Rare-or-better weights × this. */
  readonly rareBonus: number;
  /** Legendary chance × this. */
  readonly legendaryBonus: number;
  /** Fewer taps needed in a fight. */
  readonly fightReduction: number;
  /** Rod line colour on screen (a visible difference between rods). */
  readonly lineColour: number;
  readonly descTr: string;
  readonly descEn: string;
}

export const RODS: Readonly<Record<RodId, RodTier>> = {
  bamboo: {
    ...BAMBOO_ROD,
    id: 'bamboo',
    tier: 0,
    nameEn: 'Bamboo Rod',
    price: null,
    unlockHarborLevel: 1,
    rareBonus: 1,
    legendaryBonus: 1,
    fightReduction: 0,
    lineColour: 0xe8e0c8,
    descTr: 'Tobias’ın eski oltası. Sağlam ama yavaş.',
    descEn: 'Tobias’s old rod. Sturdy but slow.',
  },
  fiberglass: {
    id: 'fiberglass',
    tier: 1,
    nameTr: 'Fiberglas Olta',
    nameEn: 'Fiberglass Rod',
    waitMinMs: 1600,
    waitMaxMs: 4000,
    goodWindowMs: Math.round(BAMBOO_ROD.goodWindowMs * 1.05),
    price: 250,
    unlockHarborLevel: 2,
    rareBonus: 1,
    legendaryBonus: 1,
    fightReduction: 1,
    lineColour: 0x9ad1e6,
    descTr: 'Daha hızlı ısırık, biraz daha geniş vuruş penceresi.',
    descEn: 'Quicker bites and a slightly wider hook window.',
  },
  carbon: {
    id: 'carbon',
    tier: 2,
    nameTr: 'Karbon Olta',
    nameEn: 'Carbon Rod',
    waitMinMs: 1300,
    waitMaxMs: 3200,
    goodWindowMs: Math.round(BAMBOO_ROD.goodWindowMs * 1.2),
    price: 1200,
    unlockHarborLevel: 4,
    rareBonus: 1.2,
    legendaryBonus: 1,
    fightReduction: 2,
    lineColour: 0x4a4e5c,
    descTr: 'Nadir balıklar ×1,2. Güçlü balıklarla rahat başa çıkar.',
    descEn: 'Rare fish ×1.2. Handles strong fish with ease.',
  },
  master: {
    id: 'master',
    tier: 3,
    nameTr: 'Usta Oltası',
    nameEn: 'Master Rod',
    waitMinMs: 1000,
    waitMaxMs: 2600,
    goodWindowMs: Math.round(BAMBOO_ROD.goodWindowMs * 1.3),
    price: null,
    unlockHarborLevel: 1,
    rareBonus: 1.2,
    legendaryBonus: 2,
    fightReduction: 3,
    lineColour: 0xf2c94c,
    descTr: 'Atölyede üretilir. Efsanevi şansı ×2.',
    descEn: 'Crafted at the workshop. Legendary chance ×2.',
  },
};

export function rodName(id: RodId): string {
  return pick(RODS[id].nameTr, RODS[id].nameEn);
}

export function isRodId(v: unknown): v is RodId {
  return typeof v === 'string' && (ROD_ORDER as readonly string[]).includes(v);
}
