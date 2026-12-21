import { pick } from '../../i18n';

/** Workers (GDD 08 §11, GDD 21 §21.10). Index 0 = level 1. */
export type WorkerRole = 'fisher' | 'crew' | 'seller' | 'porter' | 'artisan' | 'trader';
export const WORKER_ROLES: readonly WorkerRole[] = ['fisher', 'crew', 'seller', 'porter', 'artisan', 'trader'];

export interface WorkerRoleDef {
  readonly role: WorkerRole;
  readonly nameTr: string;
  readonly nameEn: string;
  /** Assigned to a boat (fisher, crew) or to a building. */
  readonly boat: boolean;
  readonly wages: readonly number[];
  /** Effect per level (meaning depends on the role, see effectText). */
  readonly effect: readonly number[];
}

export const WORKER_ROLE_DEFS: Readonly<Record<WorkerRole, WorkerRoleDef>> = {
  fisher: { role: 'fisher', nameTr: 'Balıkçı', nameEn: 'Fisher', boat: true, wages: [30, 45, 60, 90, 120], effect: [0, 0.05, 0.1, 0.15, 0.2] },
  crew: { role: 'crew', nameTr: 'Tayfa', nameEn: 'Deckhand', boat: true, wages: [25, 38, 50, 75, 100], effect: [0, 0.04, 0.08, 0.12, 0.16] },
  seller: { role: 'seller', nameTr: 'Satıcı', nameEn: 'Seller', boat: false, wages: [25, 38, 50, 75, 100], effect: [0, 0.1, 0.2, 0.3, 0.4] },
  porter: { role: 'porter', nameTr: 'Depo Görevlisi', nameEn: 'Porter', boat: false, wages: [20, 30, 40, 60, 80], effect: [10, 20, 30, 40, 50] },
  artisan: { role: 'artisan', nameTr: 'Usta', nameEn: 'Artisan', boat: false, wages: [30, 45, 60, 90, 120], effect: [0.1, 0.15, 0.2, 0.25, 0.3] },
  trader: { role: 'trader', nameTr: 'Ticaret Görevlisi', nameEn: 'Trade Clerk', boat: false, wages: [30, 45, 60, 90, 120], effect: [0.02, 0.04, 0.06, 0.08, 0.1] },
};

/** Fisher: rare bonus per level (in addition to capacity). */
export const FISHER_RARE: readonly number[] = [0, 0.03, 0.06, 0.09, 0.12];
export const CREW_FUEL_SAVING = 0.1;
export const HIRE_FEE_DAYS = 2;
export const TRAIN_FEE_DAYS = 10;
export const SHACK_CAPACITY: readonly number[] = [0, 2, 4, 6];

export const FIRST_NAMES: readonly string[] = [
  'Ada', 'Bora', 'Cem', 'Defne', 'Ece', 'Fikret', 'Gül', 'Hakan', 'Irmak', 'Jale', 'Kaan', 'Lale', 'Mert', 'Nazlı', 'Onur', 'Pınar',
  'Rıza', 'Selin', 'Tarık', 'Umut', 'Vedat', 'Yaren', 'Zeki', 'Arda', 'Berk', 'Ceren', 'Doruk', 'Elif', 'Fatih', 'Gizem', 'Hale', 'İlker',
];

export function roleName(role: WorkerRole): string {
  return pick(WORKER_ROLE_DEFS[role].nameTr, WORKER_ROLE_DEFS[role].nameEn);
}
