import { BEVELABLE, PALETTE } from './palette';

/** A material name from the palette, or null for a transparent pixel. */
export type Material = string | null;

type Pt = readonly [number, number];

/** Chooses a material for each pixel, given its coordinates. */
export type MaterialFn = (x: number, y: number) => Material;

/** Even-odd test, sampled at pixel centres. */
function insidePolygon(x: number, y: number, pts: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * A small pixel canvas of material names. Sprites are built by filling shapes,
 * then `outline()` adds a dark rim and `bevel()` adds the top-left light and the
 * bottom-right shade. Pure data, so it runs and tests without a browser.
 *
 * `anchorX`/`anchorY` is the pixel where the object stands on the ground (the centre
 * of its footprint). Placement puts that pixel on the tile centre.
 */
export class PixelGrid {
  readonly width: number;
  readonly height: number;
  anchorX: number;
  anchorY: number;
  private readonly cells: Material[];

  constructor(width: number, height: number) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
      throw new Error(`PixelGrid size must be positive integers, got ${width}x${height}`);
    }
    this.width = width;
    this.height = height;
    this.anchorX = width / 2;
    this.anchorY = height / 2;
    this.cells = new Array<Material>(width * height).fill(null);
  }

  /** Builds a grid from text rows; `charMap` says what each character means. */
  static fromRows(rows: readonly string[], charMap: Readonly<Record<string, Material>>): PixelGrid {
    const height = rows.length;
    const width = rows[0]?.length ?? 0;
    const grid = new PixelGrid(width, height);
    rows.forEach((row, y) => {
      if (row.length !== width) {
        throw new Error(`row ${y} has width ${row.length}, expected ${width}`);
      }
      for (let x = 0; x < width; x++) {
        const ch = row.charAt(x);
        if (!(ch in charMap)) {
          throw new Error(`unknown character '${ch}' at ${x},${y}`);
        }
        grid.set(x, y, charMap[ch]);
      }
    });
    return grid;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x: number, y: number): Material {
    return this.inBounds(x, y) ? (this.cells[y * this.width + x] ?? null) : null;
  }

  set(x: number, y: number, material: Material): void {
    if (this.inBounds(x, y)) {
      this.cells[y * this.width + x] = material;
    }
  }

  fillRect(x: number, y: number, width: number, height: number, material: Material): void {
    for (let py = y; py < y + height; py++) {
      for (let px = x; px < x + width; px++) {
        this.set(px, py, material);
      }
    }
  }

  /** Fills an ellipse using pixel centres, so it is symmetric and has no gaps. */
  fillEllipse(cx: number, cy: number, rx: number, ry: number, material: Material): void {
    for (let py = 0; py < this.height; py++) {
      for (let px = 0; px < this.width; px++) {
        const nx = (px + 0.5 - cx) / rx;
        const ny = (py + 0.5 - cy) / ry;
        if (nx * nx + ny * ny <= 1) {
          this.set(px, py, material);
        }
      }
    }
  }

  /** Fills a polygon (even-odd) with one material, or with a material chosen per pixel. */
  fillPolygon(points: readonly Pt[], material: Material | MaterialFn): void {
    if (points.length < 3) {
      throw new Error('fillPolygon needs at least three points');
    }
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs)));
    const x1 = Math.min(this.width - 1, Math.ceil(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys)));
    const y1 = Math.min(this.height - 1, Math.ceil(Math.max(...ys)));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        if (insidePolygon(px + 0.5, py + 0.5, points)) {
          this.set(px, py, typeof material === 'function' ? material(px, py) : material);
        }
      }
    }
  }

  /** Adds a 1 px dark rim around filled pixels (8-neighbourhood, so corners close too). */
  outline(material: string = 'outline'): void {
    const rim: Array<[number, number]> = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.get(x, y) === null && this.hasFilledNeighbour(x, y)) {
          rim.push([x, y]);
        }
      }
    }
    for (const [x, y] of rim) {
      this.set(x, y, material);
    }
  }

  /**
   * Light from the top-left. An edge pixel facing up or left gets the `+` tone; one
   * facing down or right gets the `-` tone. Pixels whose edges face both ways keep
   * the base tone. Only ramp materials are bevelled.
   */
  bevel(bevelable: ReadonlySet<string> = BEVELABLE): void {
    const updates: Array<[number, number, string]> = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const m = this.get(x, y);
        if (m === null || !bevelable.has(m)) {
          continue;
        }
        const litEdge = this.get(x, y - 1) !== m || this.get(x - 1, y) !== m;
        const shadeEdge = this.get(x, y + 1) !== m || this.get(x + 1, y) !== m;
        if (litEdge && !shadeEdge) {
          updates.push([x, y, `${m}+`]);
        } else if (shadeEdge && !litEdge) {
          updates.push([x, y, `${m}-`]);
        }
      }
    }
    for (const [x, y, m] of updates) {
      this.set(x, y, m);
    }
  }

  /** Copies every filled pixel of `other` onto this grid at (ox, oy). */
  overlay(other: PixelGrid, ox: number, oy: number): void {
    for (let y = 0; y < other.height; y++) {
      for (let x = 0; x < other.width; x++) {
        const m = other.get(x, y);
        if (m !== null) {
          this.set(ox + x, oy + y, m);
        }
      }
    }
  }

  /** Every material name used, for checking the palette covers the art. */
  materials(): Set<string> {
    const used = new Set<string>();
    for (const m of this.cells) {
      if (m !== null) {
        used.add(m);
      }
    }
    return used;
  }

  /** Writes the grid to a 2D canvas context, one rectangle per filled pixel. */
  paint(ctx: CanvasRenderingContext2D): void {
    ctx.clearRect(0, 0, this.width, this.height);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const m = this.get(x, y);
        if (m === null) {
          continue;
        }
        const colour = PALETTE[m];
        if (colour === undefined) {
          throw new Error(`material '${m}' is not in the palette`);
        }
        ctx.fillStyle = colour;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  private hasFilledNeighbour(x: number, y: number): boolean {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = this.get(x + dx, y + dy);
        if ((dx !== 0 || dy !== 0) && n !== null && n !== 'outline') {
          return true;
        }
      }
    }
    return false;
  }
}
