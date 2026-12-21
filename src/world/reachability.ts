import type { TilePoint } from '../render/iso';
import { cellIndex, WORLD_GRID, WORLD_RECT } from './worldGrid';

/**
 * Reachability on foot (P13.3): one breadth-first search over world cells with 4-neighbour
 * steps, shared by building placement, the save check and the geography tests, so nothing keeps
 * its own idea of what is walkable. The feet box is 0.6 tiles wide (< 1), so a 4-neighbour step
 * between two walkable cells is always a move the real collision allows, and a cell is reachable
 * here exactly when the player can walk to it.
 *
 * Pure TypeScript; no Phaser.
 */
export type CellTest = (tx: number, ty: number) => boolean;

const STEPS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Walks from `start` over cells that pass `passable`. `visit` is called once per reached cell
 * (the start included) and may return true to stop early. Returns the number of cells reached;
 * 0 when the start itself is not passable.
 */
export function walkFrom(start: TilePoint, passable: CellTest, visit?: (tx: number, ty: number) => boolean | void): number {
  const sx = Math.floor(start.tx);
  const sy = Math.floor(start.ty);
  if (cellIndex(sx, sy) < 0 || !passable(sx, sy)) return 0;
  const seen = new Uint8Array(WORLD_GRID.cols * WORLD_GRID.rows);
  const queue = new Int32Array(WORLD_GRID.cols * WORLD_GRID.rows);
  let head = 0;
  let tail = 0;
  seen[cellIndex(sx, sy)] = 1;
  queue[tail++] = cellIndex(sx, sy);
  while (head < tail) {
    const i = queue[head++];
    const x = (i % WORLD_GRID.cols) + WORLD_GRID.minTx;
    const y = Math.floor(i / WORLD_GRID.cols) + WORLD_GRID.minTy;
    if (visit?.(x, y) === true) return head;
    for (const [dx, dy] of STEPS) {
      const j = cellIndex(x + dx, y + dy);
      if (j < 0 || seen[j]) continue;
      if (!passable(x + dx, y + dy)) continue;
      seen[j] = 1;
      queue[tail++] = j;
    }
  }
  return tail;
}

/** Every cell reachable from `start`, as a world-sized 0/1 mask (index: cellIndex). */
export function reachMask(start: TilePoint, passable: CellTest): Uint8Array {
  const mask = new Uint8Array(WORLD_GRID.cols * WORLD_GRID.rows);
  walkFrom(start, passable, (tx, ty) => {
    mask[cellIndex(tx, ty)] = 1;
  });
  return mask;
}

/** Connected groups of cells that pass `test`: a label per cell (-1 = not in any) and sizes. */
export interface Components {
  readonly labels: Int32Array;
  readonly sizes: readonly number[];
}

export function components(test: CellTest): Components {
  const n = WORLD_GRID.cols * WORLD_GRID.rows;
  const labels = new Int32Array(n).fill(-1);
  const sizes: number[] = [];
  const queue = new Int32Array(n);
  for (let ty = WORLD_RECT.ty0; ty <= WORLD_RECT.ty1; ty++) {
    for (let tx = WORLD_RECT.tx0; tx <= WORLD_RECT.tx1; tx++) {
      const first = cellIndex(tx, ty);
      if (labels[first] !== -1 || !test(tx, ty)) continue;
      const label = sizes.length;
      let head = 0;
      let tail = 0;
      labels[first] = label;
      queue[tail++] = first;
      while (head < tail) {
        const i = queue[head++];
        const x = (i % WORLD_GRID.cols) + WORLD_GRID.minTx;
        const y = Math.floor(i / WORLD_GRID.cols) + WORLD_GRID.minTy;
        for (const [dx, dy] of STEPS) {
          const j = cellIndex(x + dx, y + dy);
          if (j < 0 || labels[j] !== -1 || !test(x + dx, y + dy)) continue;
          labels[j] = label;
          queue[tail++] = j;
        }
      }
      sizes.push(tail);
    }
  }
  return { labels, sizes };
}
