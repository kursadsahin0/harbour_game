/**
 * Paging for card grids (depot, sale screen), as pure functions. Pages never wrap: ◀ on the
 * first page and ▶ on the last do nothing. The item order is kept as it is.
 */
export interface PageInfo {
  /** 0-based page shown. */
  readonly page: number;
  readonly pageCount: number;
  /** Index of the first item on the page. */
  readonly start: number;
  readonly hasPrev: boolean;
  readonly hasNext: boolean;
}

export function pageCount(total: number, perPage: number): number {
  if (perPage < 1) return 1;
  return Math.max(1, Math.ceil(Math.max(0, total) / perPage));
}

export function clampPage(page: number, total: number, perPage: number): number {
  const last = pageCount(total, perPage) - 1;
  return Math.max(0, Math.min(last, Number.isFinite(page) ? Math.floor(page) : 0));
}

/** The items of a page, after clamping the page into range. */
export function pageSlice<T>(items: readonly T[], page: number, perPage: number): { readonly items: T[]; readonly info: PageInfo } {
  const per = Math.max(1, perPage);
  const p = clampPage(page, items.length, per);
  const count = pageCount(items.length, per);
  const start = p * per;
  return { items: items.slice(start, start + per), info: { page: p, pageCount: count, start, hasPrev: p > 0, hasNext: p < count - 1 } };
}

/** Page holding the item at `index`. */
export function pageOfIndex(index: number, perPage: number): number {
  return index < 0 || perPage < 1 ? 0 : Math.floor(index / perPage);
}

/** ◀ / ▶: one page back or on, kept in range. */
export function stepPage(page: number, delta: number, total: number, perPage: number): number {
  return clampPage(page + delta, total, perPage);
}

/** "2/3", or "" when everything fits on one page. */
export function pageLabel(info: PageInfo): string {
  return info.pageCount > 1 ? `${info.page + 1}/${info.pageCount}` : '';
}
