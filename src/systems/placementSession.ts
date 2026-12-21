import { plotTiles, type BuildingId, type PlotDef } from '../data/buildings';
import type { TilePoint } from '../render/iso';
import type { PlacementFailure } from './BuildingPlacement';
import type { BuildQuote, ConstructionSystem } from './ConstructionSystem';

/**
 * Choosing a plot for a new building (GDD 9.1–9.2), as plain state the map and the bottom bar
 * both read. Pure TypeScript. The player taps a plot on the map or steps through the plots with
 * ◀ ▶; every candidate shows whether it is valid and why not. Confirming goes through the
 * construction system's own checks again.
 */
export interface PlotOption {
  readonly plot: PlotDef;
  readonly failure: PlacementFailure | null;
}

export class PlacementSession {
  private list: PlotOption[] = [];
  private index = 0;
  private changes = 0;

  constructor(
    private readonly construction: ConstructionSystem,
    readonly buildingId: BuildingId,
  ) {
    this.refresh();
    const firstValid = this.list.findIndex((o) => o.failure === null);
    this.index = Math.max(0, firstValid);
  }

  /** Grows when the selection or the validity changes. */
  get version(): number {
    return this.changes;
  }

  get options(): readonly PlotOption[] {
    return this.list;
  }

  get current(): PlotOption | null {
    return this.list[this.index] ?? null;
  }

  get hasValid(): boolean {
    return this.list.some((o) => o.failure === null);
  }

  /** Re-checks every plot (the player moved, money changed, another site opened). */
  refresh(): void {
    const next = this.construction.plotOptions(this.buildingId);
    const same =
      next.length === this.list.length && next.every((o, i) => o.plot.id === this.list[i].plot.id && o.failure === this.list[i].failure);
    if (!same) {
      this.list = next;
      this.index = Math.min(this.index, Math.max(0, next.length - 1));
      this.changes++;
    }
  }

  cycle(step: number): void {
    if (this.list.length > 1) {
      this.index = (this.index + step + this.list.length) % this.list.length;
      this.changes++;
    }
  }

  /** Selects the candidate plot under a tile, if any. Returns true when one was hit. */
  selectAt(tile: TilePoint): boolean {
    const tx = Math.floor(tile.tx);
    const ty = Math.floor(tile.ty);
    const hit = this.list.findIndex((o) => plotTiles(o.plot).some((t) => t.tx === tx && t.ty === ty));
    if (hit < 0) {
      return false;
    }
    if (hit !== this.index) {
      this.index = hit;
      this.changes++;
    }
    return true;
  }

  /** The construction quote for the selected plot. */
  quote(balance: number): BuildQuote {
    return this.construction.quote(this.buildingId, this.current?.plot.id ?? null, balance);
  }
}
