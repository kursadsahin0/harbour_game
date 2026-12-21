import {
  BUILDINGS,
  MAX_ACTIVE_SITES,
  levelDef,
  maxLevelOf,
  plotById,
  plotTiles,
  PLOTS,
  type BuildingId,
  type PlotDef,
} from '../data/buildings';
import { STARTING_HARBOR_LEVEL } from '../data/economy';
import type { TilePoint } from '../render/iso';
import type { Payer } from './BoatSystem';
import { candidatePlots, checkPlot, harborPlacementWorld, PLACEMENT_FAILURE_TR, type PlacementFailure, type PlacementWorld } from './BuildingPlacement';
import { startingLevels, type BuildingLevels } from './buildingEffects';
import { tileKey } from './CollisionSystem';
import type { Clock } from './GameClock';

/**
 * Building and upgrading (GDD 9.2, 19.1). Pure TypeScript; time comes from a `Clock`.
 *
 * Flow: `quote()` checks everything and changes nothing; `start(quote)` checks again, pays and
 * opens the construction site; `update()` finishes the site when its time is up. The quote is
 * stamped with the state version, so a second confirm (a double tap) is refused. One site at
 * a time (AC-19). Coins only: no materials (D9). Progress is real time, as the GDD says; no
 * quest step is needed to finish a site.
 */
export type ConstructionFailure =
  | 'unknown-building'
  | 'materials'
  | 'max-level'
  | 'harbor-level'
  | 'via-quest'
  | 'site-busy'
  | 'needs-plot'
  | PlacementFailure
  | 'insufficient-funds'
  | 'stale-quote'
  | 'busy'
  | 'payment-failed';

export const CONSTRUCTION_FAILURE_TR: Readonly<Record<ConstructionFailure, string>> = {
  ...PLACEMENT_FAILURE_TR,
  'unknown-building': 'Bilinmeyen yapı.',
  'max-level': 'Bu yapı en yüksek seviyede.',
  materials: 'Malzeme eksik (ambar).',
  'harbor-level': 'Liman seviyesi yetmiyor.',
  'via-quest': "Bu yapı Tobias'ın göreviyle onarılır.",
  'site-busy': 'Aynı anda yalnızca bir inşaat yapılabilir.',
  'needs-plot': 'Önce bir arsa seç.',
  'insufficient-funds': 'Yetersiz bakiye.',
  'stale-quote': 'Durum değişti — yeniden kontrol et.',
  busy: 'Başka bir işlem sürüyor.',
  'payment-failed': 'Ödeme alınamadı.',
};

export interface BuildQuote {
  readonly ok: boolean;
  readonly reason: ConstructionFailure | null;
  readonly buildingId: BuildingId;
  /** Plot the building will stand on; null for in-place work (pier extensions). */
  readonly plotId: string | null;
  readonly targetLevel: number;
  readonly price: number;
  readonly seconds: number;
  readonly unlockHarborLevel: number;
  /** State stamp: the build is refused if anything changed since the quote. */
  readonly version: number;
}

export interface ConstructionSite {
  readonly buildingId: BuildingId;
  readonly plotId: string | null;
  readonly targetLevel: number;
  readonly price: number;
  readonly startedAt: number;
  readonly endsAt: number;
}

export type StartResult =
  | { readonly ok: true; readonly site: ConstructionSite; readonly balance: number }
  | { readonly ok: false; readonly reason: ConstructionFailure };

export interface CompletedBuild {
  readonly buildingId: BuildingId;
  readonly level: number;
  readonly plotId: string | null;
  /** Coins spent on this step, for reputation (1 ★ / 20 ₵). */
  readonly price: number;
}

export interface SiteProgress {
  readonly elapsedMs: number;
  readonly totalMs: number;
  readonly remainingMs: number;
  readonly fraction: number;
}

/** Construction for the save (P11). Effects and unlocks are derived from these, not saved. */
export interface ConstructionSnapshot {
  readonly levels: Readonly<Record<BuildingId, number>>;
  /** Building → plot it stands on (built, ruined or being built). */
  readonly plots: Readonly<Partial<Record<BuildingId, string>>>;
  readonly site: ConstructionSite | null;
  /** Quest-only repairs a story quest has opened. */
  readonly questRepairs: readonly BuildingId[];
}

export interface ConstructionOptions {
  readonly harborLevel?: number;
  /** Where the player stands, so a site is never opened on top of them. */
  readonly playerTile?: () => TilePoint | undefined;
  /** Map rules for footprints. Defaults to the harbor layout. */
  readonly world?: (buildingTiles: ReadonlySet<string>) => PlacementWorld;
  /** Item hold for steps that need materials (P15, GDD 21 §21.9). Without it such steps cannot be built. */
  readonly materials?: { hasAll(items: Readonly<Record<string, number>>): boolean; removeAll(items: Readonly<Record<string, number>>): boolean };
}

export class ConstructionSystem {
  private readonly levels = startingLevels();
  private readonly plotOfBuilding = new Map<BuildingId, string>();
  private activeSite: ConstructionSite | null = null;
  private harborLevel: number;
  private changes = 0;
  private working = false;
  /** Buildings whose quest-only step a story quest has opened (GDD 16.3 step 9). */
  private readonly questRepairs = new Set<BuildingId>();
  private readonly playerTile: () => TilePoint | undefined;
  private readonly world: (buildingTiles: ReadonlySet<string>) => PlacementWorld;
  private readonly materials: ConstructionOptions['materials'];

  constructor(
    private readonly clock: Clock,
    options: ConstructionOptions = {},
  ) {
    this.harborLevel = options.harborLevel ?? STARTING_HARBOR_LEVEL;
    this.playerTile = options.playerTile ?? (() => undefined);
    this.world = options.world ?? harborPlacementWorld;
    this.materials = options.materials;
    for (const id of Object.keys(BUILDINGS) as BuildingId[]) {
      const start = BUILDINGS[id].startPlot;
      if (start) {
        this.plotOfBuilding.set(id, start);
      }
    }
  }

  /** Grows on every change: a build started or finished, a new harbor level. */
  get version(): number {
    return this.changes;
  }

  get level(): number {
    return this.harborLevel;
  }

  get site(): ConstructionSite | null {
    return this.activeSite;
  }

  get buildingLevels(): BuildingLevels {
    return { ...this.levels };
  }

  levelOf(id: BuildingId): number {
    return this.levels[id];
  }

  /** A story quest opens a quest-only step (the notice board's free repair). */
  allowQuestRepair(id: BuildingId): void {
    if (!this.questRepairs.has(id)) {
      this.questRepairs.add(id);
      this.changes++;
    }
  }

  isQuestRepairAllowed(id: BuildingId): boolean {
    return this.questRepairs.has(id);
  }

  plotOf(id: BuildingId): string | null {
    return this.plotOfBuilding.get(id) ?? null;
  }

  /** Plot id → building standing on it (built, ruined or being built). */
  occupiedPlots(): Map<string, BuildingId> {
    const out = new Map<string, BuildingId>();
    for (const [id, plot] of this.plotOfBuilding) {
      out.set(plot, id);
    }
    return out;
  }

  /** Tiles covered by buildings, for collision and placement. */
  buildingTiles(): Set<string> {
    const tiles = new Set<string>();
    for (const plotId of this.plotOfBuilding.values()) {
      const plot = plotById(plotId);
      if (plot) {
        for (const t of plotTiles(plot)) {
          tiles.add(tileKey(t.tx, t.ty));
        }
      }
    }
    return tiles;
  }

  /** Raises (never lowers) the harbor level used for unlocks. */
  setHarborLevel(level: number): void {
    if (Number.isInteger(level) && level > this.harborLevel) {
      this.harborLevel = level;
      this.changes++;
    }
  }

  /** True when the building's next step needs a plot chosen by the player. */
  needsPlot(id: BuildingId): boolean {
    return BUILDINGS[id].plotKind !== null && !this.plotOfBuilding.has(id);
  }

  /** Plots a building could go on, each with its placement check (null = fine). */
  plotOptions(id: BuildingId): Array<{ plot: PlotDef; failure: PlacementFailure | null }> {
    const world = this.world(this.buildingTiles());
    const occupied = this.occupiedPlots();
    return candidatePlots(id, PLOTS).map((plot) => ({
      plot,
      failure: checkPlot(id, plot.id, occupied, world, this.playerTile()),
    }));
  }

  /** Every check for the building's next step. Changes nothing. */
  quote(id: BuildingId, plotId: string | null, balance: number): BuildQuote {
    const def = BUILDINGS[id];
    if (!def) {
      return this.failQuote(id, plotId, 'unknown-building', 0, 0, 0, 0);
    }
    const target = this.levels[id] + 1;
    const step = levelDef(id, target);
    if (!step || target > maxLevelOf(id)) {
      return this.failQuote(id, plotId, 'max-level', target, 0, 0, 0);
    }
    const plot = this.needsPlot(id) ? plotId : this.plotOf(id);
    const fail = (reason: ConstructionFailure): BuildQuote =>
      this.failQuote(id, plot, reason, target, step.price, step.buildSeconds, step.unlockHarborLevel);

    if (this.harborLevel < step.unlockHarborLevel) return fail('harbor-level');
    if (step.viaQuest && !this.questRepairs.has(id)) return fail('via-quest');
    if (this.activeSite !== null && MAX_ACTIVE_SITES <= 1) return fail('site-busy');
    if (this.needsPlot(id)) {
      if (!plotId) return fail('needs-plot');
      const placement = checkPlot(id, plotId, this.occupiedPlots(), this.world(this.buildingTiles()), this.playerTile());
      if (placement) return fail(placement);
    }
    if (step.items && !this.materials?.hasAll(step.items)) return fail('materials');
    if (step.price > balance) return fail('insufficient-funds');
    return {
      ok: true,
      reason: null,
      buildingId: id,
      plotId: plot,
      targetLevel: target,
      price: step.price,
      seconds: step.buildSeconds,
      unlockHarborLevel: step.unlockHarborLevel,
      version: this.changes,
    };
  }

  /** Confirms a quote: checks again, pays, opens the site. All or nothing. */
  start(quote: BuildQuote, payer: Payer): StartResult {
    if (this.working) {
      return { ok: false, reason: 'busy' };
    }
    this.working = true;
    try {
      if (quote.version !== this.changes) {
        return { ok: false, reason: 'stale-quote' };
      }
      const fresh = this.quote(quote.buildingId, quote.plotId, payer.balance);
      if (!fresh.ok) {
        return { ok: false, reason: fresh.reason ?? 'stale-quote' };
      }
      if (fresh.price !== quote.price || fresh.targetLevel !== quote.targetLevel || fresh.plotId !== quote.plotId) {
        return { ok: false, reason: 'stale-quote' };
      }
      let balance = payer.balance;
      if (fresh.price > 0) {
        const paid = payer.spend(fresh.price);
        if (!paid.ok) {
          return { ok: false, reason: paid.reason === 'insufficient-funds' ? 'insufficient-funds' : 'payment-failed' };
        }
        balance = paid.balance;
      }
      const items = levelDef(fresh.buildingId, fresh.targetLevel)?.items;
      // The fresh quote proved the hold has them; nothing runs in between.
      if (items) this.materials?.removeAll(items);
      const now = this.clock.now();
      const site: ConstructionSite = {
        buildingId: fresh.buildingId,
        plotId: fresh.plotId,
        targetLevel: fresh.targetLevel,
        price: fresh.price,
        startedAt: now,
        endsAt: now + fresh.seconds * 1000,
      };
      this.activeSite = site;
      if (fresh.plotId && this.needsPlot(fresh.buildingId)) {
        // The plot is taken from now on: the site stands there.
        this.plotOfBuilding.set(fresh.buildingId, fresh.plotId);
      }
      this.changes++;
      return { ok: true, site, balance };
    } finally {
      this.working = false;
    }
  }

  /** Finishes the site once its time is up. Safe to call every frame; each step happens once. */
  update(): CompletedBuild[] {
    const site = this.activeSite;
    if (!site || this.clock.now() < site.endsAt) {
      return [];
    }
    this.activeSite = null;
    this.levels[site.buildingId] = site.targetLevel;
    this.changes++;
    return [{ buildingId: site.buildingId, level: site.targetLevel, plotId: site.plotId, price: site.price }];
  }

  snapshot(): ConstructionSnapshot {
    const plots: Partial<Record<BuildingId, string>> = {};
    for (const [id, plot] of this.plotOfBuilding) plots[id] = plot;
    return {
      levels: { ...this.levels },
      plots,
      site: this.activeSite ? { ...this.activeSite } : null,
      questRepairs: [...this.questRepairs],
    };
  }

  /**
   * Loads saved construction (P11). All or nothing: throws, changing nothing, for an unknown
   * building or plot, a level out of range, two buildings on one plot or a site that cannot be.
   */
  restoreSnapshot(save: ConstructionSnapshot): void {
    const known = (id: string): id is BuildingId => Object.prototype.hasOwnProperty.call(BUILDINGS, id);
    const levels = startingLevels();
    for (const id of Object.keys(BUILDINGS) as BuildingId[]) {
      const lv = save.levels[id];
      if (!Number.isInteger(lv) || lv < 0 || lv > maxLevelOf(id)) throw new Error(`Saved level of ${id} is invalid: ${lv}`);
      levels[id] = lv;
    }
    const plots = new Map<BuildingId, string>();
    const used = new Set<string>();
    for (const [id, plot] of Object.entries(save.plots)) {
      if (!known(id) || typeof plot !== 'string' || !plotById(plot) || used.has(plot)) throw new Error(`Saved plot of ${id} is invalid`);
      used.add(plot);
      plots.set(id, plot);
    }
    const site = save.site;
    if (site !== null) {
      const timesOk = Number.isFinite(site.startedAt) && Number.isFinite(site.endsAt) && site.endsAt >= site.startedAt && site.startedAt >= 0;
      if (
        !known(site.buildingId) ||
        site.targetLevel !== levels[site.buildingId] + 1 ||
        !levelDef(site.buildingId, site.targetLevel) ||
        !Number.isSafeInteger(site.price) ||
        site.price < 0 ||
        !timesOk ||
        (site.plotId !== null && plots.get(site.buildingId) !== site.plotId)
      ) {
        throw new Error('Saved construction site is invalid');
      }
    }
    const repairs = save.questRepairs.map((id) => {
      if (!known(id)) throw new Error(`Saved quest repair is invalid: ${id}`);
      return id;
    });
    for (const id of Object.keys(levels) as BuildingId[]) this.levels[id] = levels[id];
    this.plotOfBuilding.clear();
    for (const [id, plot] of plots) this.plotOfBuilding.set(id, plot);
    this.activeSite = site ? { ...site } : null;
    this.questRepairs.clear();
    for (const id of repairs) this.questRepairs.add(id);
    this.changes++;
  }

  /** Clock time the running site is done, for the night transition (GDD 9: instant at night). */
  pendingDueTimes(): number[] {
    return this.activeSite ? [this.activeSite.endsAt] : [];
  }

  progress(): SiteProgress | null {
    const site = this.activeSite;
    if (!site) {
      return null;
    }
    const totalMs = site.endsAt - site.startedAt;
    const elapsedMs = Math.min(totalMs, Math.max(0, this.clock.now() - site.startedAt));
    return { elapsedMs, totalMs, remainingMs: totalMs - elapsedMs, fraction: totalMs > 0 ? elapsedMs / totalMs : 1 };
  }

  private failQuote(
    id: BuildingId,
    plotId: string | null,
    reason: ConstructionFailure,
    targetLevel: number,
    price: number,
    seconds: number,
    unlockHarborLevel: number,
  ): BuildQuote {
    return { ok: false, reason, buildingId: id, plotId, targetLevel, price, seconds, unlockHarborLevel, version: this.changes };
  }
}
