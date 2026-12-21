import { DOCKS, HOME_DOCK, type DockId } from '../data/world/ports';
import { REGIONS, type RegionId } from '../data/world/regions';

/** What the save keeps of exploration (optional field of schema v3): ids only, in the order they were found. */
export interface ExplorationSave {
  readonly regions: readonly string[];
  readonly ports: readonly string[];
}

export type Discovery = { readonly kind: 'region'; readonly id: RegionId } | { readonly kind: 'port'; readonly id: DockId };

const REGION_IDS: readonly string[] = REGIONS.map((r) => r.id);
const DOCK_IDS: readonly string[] = DOCKS.map((d) => d.id);

/**
 * The exploration to load from a save, whatever is stored (pure, never throws):
 * - always the start (region A, the Last Harbor) and the regions and ports of the dock the boat is
 *   moored at and last moored at: the save itself proves the captain has been there;
 * - plus the saved ids, when `exploration` is a valid object; from a broken list only its string
 *   entries; a missing or broken field adds nothing (old v3 saves, a hand-edited save).
 * Ids not in the world data are dropped later by Exploration. Nothing else is guessed.
 */
export function readExplorationSave(stored: unknown, boat: { readonly lastDock?: unknown; readonly dockedAt?: unknown } | null | undefined): ExplorationSave {
  const regions: string[] = ['A'];
  const ports: string[] = [HOME_DOCK];
  const add = (list: string[], id: unknown): void => {
    if (typeof id === 'string' && !list.includes(id)) list.push(id);
  };
  if (typeof stored === 'object' && stored !== null && !Array.isArray(stored)) {
    const e = stored as { regions?: unknown; ports?: unknown };
    if (Array.isArray(e.regions)) for (const id of e.regions) add(regions, id);
    if (Array.isArray(e.ports)) for (const id of e.ports) add(ports, id);
  }
  for (const id of [boat?.lastDock, boat?.dockedAt]) {
    const dock = DOCKS.find((d) => d.id === id);
    if (!dock) continue;
    add(ports, dock.id);
    add(regions, dock.regionId);
  }
  return { regions, ports };
}

/**
 * Discovery (P13.6, P13.0 §8.3), kept apart from access: being allowed into a region does not
 * mean having been there. A region is discovered the first time the captain is inside its
 * rectangle; a port the first time the boat moors at it. Each is recorded once; `discover` says
 * whether it was new, so the notice is shown once. No reward (D-P13-05: 0 ₵, 0 ★). Pure TS.
 */
export class Exploration {
  private readonly regions = new Set<RegionId>();
  private readonly ports = new Set<DockId>();
  private readonly listeners: Array<(d: Discovery) => void> = [];
  private changes = 0;

  /** The start: the Last Harbor region and its port are known from the first day (P13.0 §8.1). */
  constructor(save: ExplorationSave | null = null) {
    this.regions.add('A');
    this.ports.add(HOME_DOCK);
    if (save) this.restore(save);
  }

  /** Grows on every new discovery (redraw key for the sea map). */
  get version(): number {
    return this.changes;
  }

  isRegionDiscovered(id: RegionId): boolean {
    return this.regions.has(id);
  }

  isPortDiscovered(id: DockId): boolean {
    return this.ports.has(id);
  }

  get discoveredRegions(): readonly RegionId[] {
    return [...this.regions];
  }

  /** Records a region; true only the first time. */
  discoverRegion(id: RegionId): boolean {
    if (this.regions.has(id)) return false;
    this.regions.add(id);
    this.changed({ kind: 'region', id });
    return true;
  }

  /** Records a port; true only the first time. */
  discoverPort(id: DockId): boolean {
    if (this.ports.has(id)) return false;
    this.ports.add(id);
    this.changed({ kind: 'port', id });
    return true;
  }

  onDiscover(listener: (d: Discovery) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  snapshot(): ExplorationSave {
    return { regions: [...this.regions], ports: [...this.ports] };
  }

  /** Loads saved ids; ids no longer in the world data are dropped (never an error, never a guess). */
  private restore(save: ExplorationSave): void {
    for (const id of save.regions) if (REGION_IDS.includes(id)) this.regions.add(id as RegionId);
    for (const id of save.ports) if (DOCK_IDS.includes(id)) this.ports.add(id as DockId);
  }

  private changed(d: Discovery): void {
    this.changes++;
    for (const l of [...this.listeners]) l(d);
  }
}
