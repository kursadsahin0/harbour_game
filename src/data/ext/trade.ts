import type { Rarity } from '../fishing';
import type { DockId } from '../world/ports';
import type { ProcessMethod } from './items';

/**
 * Trade between the four ports (GDD 21 §21.12, GDD 06 §8.2). Tuning v1.
 *
 *   sell price (player sells) = value × port profile × index × (1 − port fee)
 *   buy price  (player buys)  = value × port profile × buy index × BUY_SPREAD
 *
 * BUY_SPREAD ≥ 1.25 and the fee make a buy-and-sell loop at one port always lose money.
 */
export type PortId = Extract<DockId, 'lastHarbor' | 'sandpiper' | 'crowhead' | 'saltmere'>;
export const PORT_ORDER: readonly PortId[] = ['lastHarbor', 'sandpiper', 'crowhead', 'saltmere'];

export const BUY_SPREAD = 1.25;
export const BASE_PORT_FEE = 0.05;
/** Each unit sold lowers the index by this fraction of itself; each bought raises it. */
export const SELL_IMPACT = 0.012;
export const BUY_IMPACT = 0.015;
export const INDEX_MIN = 0.5;
export const INDEX_MAX = 1.3;
/** Share of the distance to 1.0 recovered each morning. */
export const DAILY_RECOVERY = 0.15;
/** Port reputation: 1 point per this many coins traded; level thresholds. */
export const REP_PER_COINS = 50;
export const PORT_REP_LEVELS: readonly number[] = [0, 20, 60, 140, 300];
/** Sale bonus per port reputation level 1–5. */
export const PORT_REP_BONUS: readonly number[] = [0, 0.02, 0.04, 0.06, 0.08];

export interface PortTradeDef {
  readonly id: PortId;
  readonly nameTr: string;
  readonly nameEn: string;
  /** Goods the port sells (it also buys them, at its own profile). */
  readonly sells: readonly string[];
  /** Price profile per good (0.8–1.4). Missing goods are 1.0. */
  readonly profile: Readonly<Record<string, number>>;
  /** Fish bought from the player: multiplier by rarity. Null = the port does not buy fish. */
  readonly fish: Readonly<Record<Rarity, number>> | null;
  /** Processed product multipliers by method. */
  readonly products: Readonly<Record<ProcessMethod, number>>;
}

export const PORT_TRADE: Readonly<Record<PortId, PortTradeDef>> = {
  lastHarbor: {
    id: 'lastHarbor',
    nameTr: 'Last Harbor Tüccarı',
    nameEn: 'Last Harbor Trader',
    sells: ['timber', 'rope', 'tar'],
    profile: { timber: 0.85, rope: 0.85, tar: 0.85, salt: 1.35, tin: 1.3, shell: 1.2, ice: 1.25, metalScrap: 1.2, cloth: 1.2, glassFloat: 1.1, pearl: 1.1, fishOil: 1.0 },
    fish: null,
    products: { clean: 1, fillet: 1, dried: 1, salted: 1, smoked: 1, canned: 1 },
  },
  sandpiper: {
    id: 'sandpiper',
    nameTr: 'Sandpiper Takasçısı',
    nameEn: 'Sandpiper Barter',
    sells: ['shell', 'glassFloat'],
    profile: { shell: 0.8, glassFloat: 0.85, timber: 1.3, tar: 1.25, salt: 1.2, ice: 1.4, tin: 1.1, metalScrap: 1.15, rope: 1.1, cloth: 1.1, pearl: 0.9, fishOil: 1.2 },
    fish: { common: 0.9, uncommon: 1.0, rare: 1.15, epic: 1.2, legendary: 1.0 },
    products: { clean: 1, fillet: 1.2, dried: 0.95, salted: 1, smoked: 1.3, canned: 1 },
  },
  crowhead: {
    id: 'crowhead',
    nameTr: 'Crowhead Hurdacısı',
    nameEn: 'Crowhead Scrapper',
    sells: ['metalScrap', 'ice'],
    profile: { metalScrap: 0.8, ice: 0.8, rope: 1.3, cloth: 1.35, salt: 1.25, shell: 1.2, timber: 1.15, tar: 1.2, tin: 1.1, glassFloat: 1.15, pearl: 1.2, fishOil: 1.3 },
    fish: { common: 1.05, uncommon: 1.1, rare: 1.0, epic: 1.15, legendary: 1.0 },
    products: { clean: 1, fillet: 1, dried: 1.3, salted: 1.2, smoked: 1.05, canned: 1.1 },
  },
  saltmere: {
    id: 'saltmere',
    nameTr: 'Saltmere Ticaret Evi',
    nameEn: 'Saltmere Trading House',
    sells: ['salt', 'tin', 'cloth'],
    profile: { salt: 0.8, tin: 0.85, cloth: 0.85, timber: 1.25, shell: 1.3, metalScrap: 1.2, ice: 1.3, rope: 1.15, glassFloat: 1.2, pearl: 1.4, tar: 1.1, fishOil: 1.35 },
    fish: { common: 0.95, uncommon: 1.15, rare: 1.25, epic: 1.35, legendary: 1.1 },
    products: { clean: 1, fillet: 1.1, dried: 1, salted: 0.9, smoked: 1.1, canned: 1.3 },
  },
};

/** Contracts (GDD 21 §21.12): deliver N of a good to a port within the days. */
export const CONTRACT_DAYS = 2;
export const CONTRACT_PREMIUM = 1.3;
export const CONTRACT_REP = 8;

export function isPortId(v: unknown): v is PortId {
  return typeof v === 'string' && (PORT_ORDER as readonly string[]).includes(v);
}
