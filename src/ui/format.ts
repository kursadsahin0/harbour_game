/** Turkish number formatting for the UI, without Intl so it behaves the same everywhere. */

/** Whole coins with a dot every three digits: 1054 → "1.054". */
export function formatCoins(n: number): string {
  const sign = n < 0 ? '-' : '';
  const digits = Math.trunc(Math.abs(n)).toString();
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** A price with one decimal and a comma: 1.8 → "1,8". Whole numbers keep ",0". */
export function formatPrice(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1).replace('.', ',');
}

/** A multiplier with two decimals: 0.6 → "×0,60". */
export function formatMultiplier(n: number): string {
  return `×${(Math.round(n * 100) / 100).toFixed(2).replace('.', ',')}`;
}
