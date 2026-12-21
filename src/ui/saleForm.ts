import type { ChannelId } from '../data/economy';

/**
 * What the player has chosen on the sale screen: channel, species and quantity. Pure
 * functions that keep the choice valid as the stock changes; the market prices it.
 */
export interface SaleForm {
  readonly channel: ChannelId;
  readonly speciesId: string | null;
  readonly quantity: number;
}

export const INITIAL_SALE_FORM: SaleForm = { channel: 'stall', speciesId: null, quantity: 1 };

/** Clamps a quantity to 1..max (1 when nothing can be sold, so the field is never empty). */
export function clampQuantity(quantity: number, max: number): number {
  if (!Number.isFinite(quantity)) {
    return 1;
  }
  return Math.max(1, Math.min(Math.max(1, max), Math.round(quantity)));
}

/**
 * Keeps the form valid: if the chosen species is no longer in stock, choose the first one
 * in stock, and clamp the quantity to what can be sold now.
 */
export function reconcile(form: SaleForm, inStock: readonly string[], maxFor: (id: string) => number): SaleForm {
  const speciesId = form.speciesId !== null && inStock.includes(form.speciesId) ? form.speciesId : (inStock[0] ?? null);
  const max = speciesId === null ? 0 : maxFor(speciesId);
  const quantity = speciesId === form.speciesId ? clampQuantity(form.quantity, max) : 1;
  return { ...form, speciesId, quantity };
}

export function selectSpecies(form: SaleForm, speciesId: string): SaleForm {
  return form.speciesId === speciesId ? form : { ...form, speciesId, quantity: 1 };
}

export function selectChannel(form: SaleForm, channel: ChannelId): SaleForm {
  return { ...form, channel };
}

export function stepQuantity(form: SaleForm, delta: number, max: number): SaleForm {
  return { ...form, quantity: clampQuantity(form.quantity + delta, max) };
}

export function setMaxQuantity(form: SaleForm, max: number): SaleForm {
  return { ...form, quantity: clampQuantity(max, max) };
}

/** The next or previous species in stock, wrapping around. */
export function cycleSpecies(form: SaleForm, inStock: readonly string[], step: 1 | -1): SaleForm {
  if (inStock.length === 0) {
    return form;
  }
  const i = form.speciesId === null ? -1 : inStock.indexOf(form.speciesId);
  const next = inStock[(i + step + inStock.length) % inStock.length];
  return selectSpecies(form, next);
}

/**
 * Keeps the choice on the page shown. After ◀/▶ the chosen species may be on another page:
 * then the first species of the new page is chosen and the amount goes back to 1.
 */
export function keepOnPage(form: SaleForm, visible: readonly string[]): SaleForm {
  if (visible.length === 0) {
    return form.speciesId === null ? form : { ...form, speciesId: null, quantity: 1 };
  }
  if (form.speciesId !== null && visible.includes(form.speciesId)) {
    return form;
  }
  return { ...form, speciesId: visible[0], quantity: 1 };
}
