import type { BuildingId } from '../buildings';

/**
 * Crafting recipes (GDD 21 §21.15). Inputs are items (and coins); time is in game minutes.
 * A recipe is known from the start (`known`) or learnt as a quest reward. Some need a building level.
 */
export type RecipeCategory = 'fishing' | 'nets' | 'boat' | 'harbor' | 'explore' | 'collection';
export const RECIPE_CATEGORIES: readonly RecipeCategory[] = ['fishing', 'nets', 'boat', 'harbor', 'explore', 'collection'];

export interface RecipeDef {
  readonly id: string;
  readonly category: RecipeCategory;
  readonly output: string;
  readonly qty: number;
  readonly inputs: Readonly<Record<string, number>>;
  readonly coins: number;
  readonly minutes: number;
  readonly known: boolean;
  /** Building and level needed besides the Craft Workshop. */
  readonly needs?: { readonly building: BuildingId; readonly level: number };
}

export const RECIPES: readonly RecipeDef[] = [
  { id: 'sturdyLine', category: 'fishing', output: 'sturdyLine', qty: 1, inputs: { rope: 4, fishOil: 1 }, coins: 60, minutes: 60, known: true },
  { id: 'luxuryBait', category: 'fishing', output: 'luxuryBait', qty: 3, inputs: { fishOil: 1, shell: 2 }, coins: 10, minutes: 30, known: true },
  { id: 'masterRod', category: 'fishing', output: 'masterRod', qty: 1, inputs: { timber: 4, metalScrap: 6, pearl: 1, goldenHook: 0 }, coins: 2500, minutes: 240, known: false },
  { id: 'netBundle', category: 'nets', output: 'netBundle', qty: 1, inputs: { rope: 6, glassFloat: 2 }, coins: 40, minutes: 90, known: true, needs: { building: 'netWorkshop', level: 1 } },
  { id: 'repairKit', category: 'boat', output: 'repairKit', qty: 1, inputs: { timber: 2, tar: 1 }, coins: 20, minutes: 45, known: false },
  { id: 'reinforcedPlating', category: 'boat', output: 'reinforcedPlating', qty: 1, inputs: { timber: 4, metalScrap: 3, tar: 2 }, coins: 80, minutes: 120, known: false },
  { id: 'brassPropeller', category: 'boat', output: 'brassPropeller', qty: 1, inputs: { metalScrap: 8, tin: 4 }, coins: 300, minutes: 180, known: false },
  { id: 'barrel', category: 'harbor', output: 'barrel', qty: 1, inputs: { timber: 3, metalScrap: 1 }, coins: 10, minutes: 40, known: false },
  { id: 'iceChest', category: 'harbor', output: 'iceChest', qty: 1, inputs: { timber: 2, ice: 4, tin: 2 }, coins: 30, minutes: 60, known: false },
  { id: 'grapple', category: 'explore', output: 'grapple', qty: 1, inputs: { metalScrap: 3, rope: 3 }, coins: 30, minutes: 60, known: false },
  { id: 'divingGear', category: 'explore', output: 'divingGear', qty: 1, inputs: { cloth: 4, glassFloat: 2, metalScrap: 4, tar: 2 }, coins: 250, minutes: 180, known: false },
  { id: 'shovel', category: 'explore', output: 'shovel', qty: 1, inputs: { timber: 2, metalScrap: 2 }, coins: 20, minutes: 40, known: true },
  { id: 'spyglass', category: 'explore', output: 'spyglass', qty: 1, inputs: { glassFloat: 2, metalScrap: 2 }, coins: 120, minutes: 90, known: false },
  { id: 'fishTrophy', category: 'collection', output: 'fishTrophy', qty: 1, inputs: { timber: 2, driftwood: 3 }, coins: 50, minutes: 60, known: true },
];

/** The Master Rod is not an item in the hold: crafting it unlocks the rod (data/ext/rods.ts). */
export const ROD_OUTPUTS: Readonly<Record<string, 'master'>> = { masterRod: 'master' };

export function recipeById(id: string): RecipeDef | undefined {
  return RECIPES.find((r) => r.id === id);
}

/** Real inputs: entries with 0 mean "must own, not consumed" (the Golden Hook). */
export function consumedInputs(r: RecipeDef): Record<string, number> {
  return Object.fromEntries(Object.entries(r.inputs).filter(([, n]) => n > 0));
}

export function requiredKeys(r: RecipeDef): string[] {
  return Object.entries(r.inputs)
    .filter(([, n]) => n === 0)
    .map(([id]) => id);
}
