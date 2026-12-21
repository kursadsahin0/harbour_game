import Phaser from 'phaser';
import { reportError } from '../core/errors';
import { HARBOR_LAYOUT } from '../data/harborLayout';
import { PLAYER } from '../data/player';
import { HARBOR_SCENE_BOUNDS, WORLD_SCENE_BOUNDS } from '../world/worldGrid';
import { PLAY_AREA_SCENE_BOUNDS } from '../data/world/regions';
import { effectsArea } from '../world/viewArea';
import { cameraViewRect } from '../utils/math';
import { placeDecor } from '../entities/Decor';
import { HarborBuildings } from '../entities/HarborBuildings';
import { HarborFleet } from '../entities/HarborFleet';
import { InteractionZone } from '../entities/InteractionZone';
import { Pier } from '../entities/Pier';
import { PlayerController } from '../entities/PlayerController';
import { CaptainBoat } from '../entities/CaptainBoat';
import { CAPTAIN, captainClassOf, waterObstacleTiles, type CaptainClassDef } from '../data/captainBoat';
import { isDeckTileWith } from '../data/harborLayout';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import { DOCKS, dockById, HOME_DOCK, type DockId, type DockPoint } from '../data/world/ports';
import { dockAreaOf, reachableFromDock, walkBoundsOf } from '../data/world/walkZones';
import { PortDocks } from '../entities/PortDocks';
import { canBoard, CaptainHelm, SeaCollision, stepBoat, type BoatMotion } from '../systems/seaTravel';
import { autopilot, DockingManeuver, dockInReach, nightReturn, replanAfterStuck, resolvePortPosition, seaRoute, StuckGuard } from '../systems/docking';
import { accessAreaAt, type AccessAreaId } from '../data/world/regionAccess';
import { REGIONS, regionById, type RegionId } from '../data/world/regions';
import { accessContext, accessKey, blockingAreaAt, canAccessRegion, lockedWaterMessage, type AccessContext } from '../systems/regionAccess';
import { travelCheck, type SeaMapModel, type TravelState } from '../systems/mapTravel';
import type { Discovery } from '../systems/Exploration';
import { TEXTURE_KEYS } from '../assets/textures';
import { DEPTH } from '../render/lighting';
import { toScreen, type TilePoint } from '../render/iso';
import { Seagull } from '../entities/Seagull';
import { SellerNpc } from '../entities/SellerNpc';
import { GroundLayer } from '../entities/GroundLayer';
import { AmbienceLayer, type Stern } from '../entities/AmbienceLayer';
import { WorldDetails } from '../entities/WorldDetails';
import { CameraController } from '../systems/CameraController';
import { CollisionSystem } from '../systems/CollisionSystem';
import { classifyGesture } from '../systems/gesture';
import { FishingSystem } from '../systems/FishingSystem';
import type { BoatSystem } from '../systems/BoatSystem';
import type { ExpeditionEvent, ExpeditionSystem } from '../systems/ExpeditionSystem';
import type { GameClock } from '../systems/GameClock';
import type { DailyCycle } from '../systems/DailyCycle';
import type { WeatherSystem } from '../systems/WeatherSystem';
import type { WorldTime } from '../systems/WorldTime';
import { createGameWorld, type GameWorld } from '../systems/GameWorld';
import type { Expansion } from '../systems/ext/Expansion';
import { TownNpcs } from '../entities/TownNpcs';
import { gameAudio } from '../audio/AudioEngine';
import { gameSettings } from '../settings/Settings';
import { extTargets, nearestTarget, VILLAGE_SCREENS, type ExtTarget } from '../systems/ext/extTargets';
import { isNpcId } from '../data/ext/npcs';
import { isPortId } from '../data/ext/trade';

import { TIME } from '../data/time';
import type { GameServices } from '../core/services';
import { AdService } from '../platform/AdService';
import { AutoSaveScheduler } from '../save/AutoSaveScheduler';
import { captureSave, type PositionSave } from '../save/captureSave';
import { SaveSession } from '../save/SaveSession';
import type { LoadOutcome } from '../save/SaveManager';
import { DayNightLayer } from '../entities/DayNightLayer';
import type { LampLight } from '../entities/Decor';
import { WEATHER } from '../data/weather';
import { InputManager } from '../systems/InputManager';
import { DEPOT_EVENTS, InteractionSystem, TOBIAS_EVENTS } from '../systems/InteractionSystem';
import { BUILDINGS, plotById, type BuildingId } from '../data/buildings';
import type { ConstructionSystem } from '../systems/ConstructionSystem';
import { EXT_EVENTS, HARBOR_EVENTS, MAP_EVENTS, QUEST_EVENTS, type ExtRequest, type HarborMode, type PlaceEnd, type ScreenHitTest } from '../systems/harborEvents';
import { TOBIAS_SPOT } from '../data/interactions';
import { TobiasNpc } from '../entities/TobiasNpc';
import type { GameEventBridge } from '../systems/GameEventBridge';
import type { QuestHub } from '../systems/QuestHub';
import type { HarborProgress, ProgressEvent } from '../systems/HarborProgress';
import { PlacementSession } from '../systems/placementSession';
import type { ReputationSystem } from '../systems/ReputationSystem';
import { toTile } from '../render/iso';
import type { Point } from '../types';
import { returnedMessage, waitingMessage } from '../ui/fleetText';
import { REGISTRY_KEYS, SCENE_KEYS } from './keys';
import { UI_EVENTS } from './UiScene';

/**
 * The prototype harbor in isometric view. The player walks the pier and shore, interacts
 * with four objects (crate, dock board, depot, market), and casts a line from the fishing spot. The camera follows the
 * player. Mouse and touch share one path: a press under 8 px is a tap, a longer movement
 * pans the camera. Touch controls own their own pointers, so a finger on them never pans.
 */
export class HarborScene extends Phaser.Scene {
  private camera?: CameraController;
  private spot?: InteractionZone;
  private player?: PlayerController;
  private interactions?: InteractionSystem;
  private fishing?: FishingSystem;
  /** The P15 expansion (GDD 21). */
  private ext?: Expansion;
  private extVersion = -1;
  private scoutMs = 0;
  private lastFeet: { tx: number; ty: number } | null = null;
  private townNpcs?: TownNpcs;
  private readonly audio = gameAudio(gameSettings());
  private moodMs = 0;
  private pendingReport = false;
  private extPrompt?: Phaser.GameObjects.Image;
  private extNear: ExtTarget | null = null;
  private controls?: InputManager;
  private pressOrigin?: Point;
  private lastPointer?: Point;
  private dragging = false;
  private clock?: GameClock;
  private worldTime?: WorldTime;
  private weather?: WeatherSystem;
  private cycle?: DailyCycle;
  private light?: DayNightLayer;
  /** Sea and chunked ground (P13.2), kept in step with the camera view. */
  private ground?: GroundLayer;
  /** Sea glints, wakes, rain and distant birds (P13.7). */
  private ambience?: AmbienceLayer;
  /** Rocks, seaweed, shells and tufts of the chunks in view (P13.7). */
  private details?: WorldDetails;
  private readonly sterns: Stern[] = [];
  private boats?: BoatSystem;
  private expeditions?: ExpeditionSystem;
  private fleet?: HarborFleet;
  private reputation?: ReputationSystem;
  private construction?: ConstructionSystem;
  private progress?: HarborProgress;
  private buildings?: HarborBuildings;
  private quests?: QuestHub;
  private bridge?: GameEventBridge;
  private tobias?: TobiasNpc;
  private session: PlacementSession | null = null;
  private focusedVersion = -1;
  private mode: HarborMode = 'none';
  /** The level-up card is up: movement stays locked until it is closed. */
  private celebrating = false;
  // Saving and the platform (P11).
  private services?: GameServices;
  private world?: GameWorld;
  private saveSession?: SaveSession;
  private saveBlockedThisSession = false;
  private constructionVersion = -1;
  private loadNotice: string | null = null;
  private readonly offs: Array<() => void> = [];
  // The captain boat (P13.4): separate from the fleet, never part of the economy.
  private collision?: CollisionSystem;
  private helm = new CaptainHelm();
  private captainBoat?: CaptainBoat;
  private boatMotion: BoatMotion = { pos: CAPTAIN.mooring, vel: { x: 0, y: 0 } };
  private sea?: SeaCollision;
  /** The last spot ashore the player stood on before boarding: saved, and the fallback on load. */
  private lastSafe: TilePoint = PLAYER.spawn;
  /** "E" over the boat (board) or over the landing spot (land). */
  private helmPrompt?: Phaser.GameObjects.Image;
  private positionNotice: string | null = null;
  private waterObstacles: { level: number; tiles: Set<string> } = { level: -1, tiles: new Set() };
  // Ports (P13.5): where the boat is moored (null: under way), the last dock it moored at (where
  // the 22:00 return goes, P13.5.1) and the glide into a berth (one at most).
  private dockedAt: DockId | null = HOME_DOCK;
  private lastDock: DockId = HOME_DOCK;
  private maneuver: DockingManeuver | null = null;
  // Region access and discovery (P13.6). Access is worked out again from the live harbor level
  // and fleet every frame, never kept from before a change; the area the boat is in may always be
  // left (no trap), only locked areas it is outside of are closed.
  private access: AccessContext = { harborLevel: 1, bestClass: -1 };
  private accessSeen = '';
  private boatArea: AccessAreaId | null = 'A';
  private readonly lockNoticeAt = new Map<AccessAreaId, number>();
  /** A trip started from the sea map: the boat sails a safe route itself, then docks (P13.6). */
  private travel: { dock: DockPoint; route: readonly TilePoint[]; next: number; guard: StuckGuard; repaths: number } | null = null;

  constructor() {
    super({ key: SCENE_KEYS.harbor });
  }

  create(): void {
    try {
      this.buildWorld();
      this.controls = new InputManager(this);
      this.registry.set(REGISTRY_KEYS.input, this.controls);
      // On foot: the walkable area of the dock the player landed at (the Last Harbor: region A,
      // P13.3; another port: its island or coast, P13.5). At sea: the whole world (P13.4).
      this.camera = new CameraController(this, this.helm.aboard ? WORLD_SCENE_BOUNDS : walkBoundsOf(this.walkArea()));
      this.ground?.setLimits(this.camera.limits);
      if (this.helm.aboard) {
        this.camera.snapFollow(toScreen(this.boatMotion.pos.tx, this.boatMotion.pos.ty));
      } else if (this.player) {
        const p = this.player.screenPosition;
        this.camera.focusOn(p.x, p.y);
      }
      // Every chunk on screen is built now, so the first frame has no missing ground.
      this.ground?.update(this.camera.view, true);
      this.bindInput();
      this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
      // GDD 12: the game stops while the tab is hidden (Phaser 4.2.1 does not stop its loop itself).
      this.game.events.on(Phaser.Core.Events.HIDDEN, this.onHidden, this);
      this.game.events.on(Phaser.Core.Events.VISIBLE, this.onVisible, this);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
      this.setupSaving();
    } catch (error) {
      reportError(error, 'harbor scene setup');
      throw error;
    }

    if (!this.scene.isActive(SCENE_KEYS.ui)) {
      this.scene.launch(SCENE_KEYS.ui);
    }
    // Real play starts here, after the tap on the title (GamePix gameStart, sent once).
    this.services?.platform.gameStart();
  }

  /**
   * Autosave (GDD 13 §23.3), the ad limits and the platform pause (P11). Saves are debounced after
   * important actions, written every 60 s when something changed, and written at once when the tab
   * is hidden, the page goes away or the platform pauses the game.
   */
  private setupSaving(): void {
    const services = this.services;
    const world = this.world;
    const player = this.player;
    if (!services || !world || !player) return;
    const loaded = services.loaded;
    const save = loaded.status === 'loaded' ? loaded.data : null;

    const ads = new AdService(services.platform, () => world.clock.now());
    if (save) {
      try {
        ads.restore(save.ads);
      } catch (error) {
        reportError(error, 'restoring ad limits');
      }
    }
    this.registry.set(REGISTRY_KEYS.ads, ads);

    const manager = this.saveBlockedThisSession ? { canWrite: false, save: () => ({ ok: false, reason: 'blocked' }) as const } : services.saves;
    const warn = (message: string, error?: unknown): void => console.warn(`[LAST HARBOR] ${message}`, error ?? '');
    const session = new SaveSession(
      manager,
      new AutoSaveScheduler(() => performance.now()),
      () => captureSave(world, this.positionSave(player), ads.snapshot(), Date.now()),
      warn,
    );
    this.saveSession = session;
    this.loadNotice = this.saveBlockedThisSession ? '⚠ Kayıt uygulanamadı — bu oturumda kayıt yapılmayacak.' : loadNoticeText(loaded);
    this.constructionVersion = world.construction.version;

    // Important actions: money moved (purchases, sales, fuel, rewards), reputation and levels, and
    // the quest bus events for buildings, boats, licenses, orders and the day's transitions.
    const important = new Set(['building-built', 'boat-bought', 'license-bought', 'order-delivered', 'day-started', 'night-started', 'level-up']);
    this.offs.push(
      world.economy.onChange(() => session.request()),
      world.reputation.onChange(() => session.request()),
      world.quests.bus.on((event) => {
        if (important.has(event.type)) session.request();
      }),
      services.pause.onChange((paused) => {
        if (paused) {
          this.worldTime?.pause('platform');
          session.flush();
        } else {
          this.worldTime?.resume('platform');
        }
      }),
    );
    if (services.pause.isPaused) this.worldTime?.pause('platform');
    window.addEventListener('pagehide', this.onPageHide);
    window.addEventListener('beforeunload', this.onPageHide);
  }

  /** The page is going away (tab closed, navigation, app switch on mobile): write now. */
  private readonly onPageHide = (): void => {
    this.saveSession?.flush();
  };

  override update(time: number, delta: number): void {
    if (this.camera) {
      // At sea, the chunks ahead of the boat are prepared before they scroll in (P13.4).
      const v = this.boatMotion.vel;
      const moving = this.helm.aboard && (v.x !== 0 || v.y !== 0);
      const lead = moving ? { x: v.x * CAPTAIN.prefetchLeadSeconds, y: v.y * CAPTAIN.prefetchLeadSeconds } : null;
      this.ground?.update(this.camera.view, false, lead);
    }
    if (!this.player || !this.interactions || !this.controls || !this.fishing) {
      return;
    }
    if (this.loadNotice && this.scene.isActive(SCENE_KEYS.ui)) {
      this.scene.get(SCENE_KEYS.ui).events.emit(UI_EVENTS.message, this.loadNotice);
      this.loadNotice = null;
    } else if (this.positionNotice && this.scene.isActive(SCENE_KEYS.ui)) {
      this.scene.get(SCENE_KEYS.ui).events.emit(UI_EVENTS.message, this.positionNotice);
      this.positionNotice = null;
    }
    // The one game-time step (P10): the calendar and the shared clock that trips and construction
    // read. Capped per frame; nothing moves while the tab is hidden (no offline earnings).
    this.worldTime?.tick(delta);
    for (const event of this.expeditions?.update() ?? []) {
      this.announce(event);
      this.bridge?.expedition(event);
    }
    this.fleet?.update(time);
    for (const event of this.progress?.update() ?? []) {
      this.onProgress(event);
      this.bridge?.progress(event);
    }
    // Quests (P09): new boats and licenses become events; dailies and orders follow the day.
    this.bridge?.update();
    this.quests?.update();
    // A building site started or finished (a free quest repair moves no coins): save soon.
    if (this.construction && this.construction.version !== this.constructionVersion) {
      this.constructionVersion = this.construction.version;
      this.saveSession?.request();
    }
    // The expansion (P15): finished jobs, discoveries in sight, tutorial steps; save soon on changes.
    if (this.worldTime) this.townNpcs?.update(this.worldTime.minuteOfDay, delta);
    if (this.pendingReport && this.mode === 'none' && !this.celebrating && !this.interactions?.isPanelOpen && !this.fishing?.isBusy) {
      this.onExtRequest({ screen: 'journal', arg: 'report' });
      if ((this.mode as HarborMode) === 'ext') this.pendingReport = false;
    }
    this.moodMs += delta;
    if (this.moodMs > 1000 && this.worldTime && this.weather) {
      this.moodMs = 0;
      this.audio.setMood(this.worldTime.phase === 'night' || this.worldTime.minuteOfDay >= 20 * 60, this.weather.isRaining);
    }
    if (this.ext) {
      this.ext.update();
      this.scoutMs += delta;
      if (this.scoutMs >= 400) {
        this.scoutMs = 0;
        const aboard = this.helm.aboard;
        const p = aboard ? this.boatMotion.pos : this.player.feet;
        this.ext.scout(p.tx, p.ty, aboard);
        if (!aboard) {
          const f = this.player.feet;
          for (const d of DOCKS) {
            if (d.enabled && Math.hypot(d.disembark.tx - f.tx, d.disembark.ty - f.ty) < 6) {
              this.ext.visitPort(d.id);
              if (d.id !== HOME_DOCK) this.ext.tutorial.signal('dockedAway');
            }
          }
          if (this.lastFeet && Math.hypot(f.tx - this.lastFeet.tx, f.ty - this.lastFeet.ty) > 0.5) this.ext.tutorial.signal('moved');
          this.lastFeet = { tx: f.tx, ty: f.ty };
        }
      }
      if (this.ext.version !== this.extVersion) {
        this.extVersion = this.ext.version;
        this.saveSession?.request();
      }
    }
    this.saveSession?.tick();
    this.tobias?.update(this.quests?.story.current?.status ?? null);
    this.buildings?.update(time, this.session);
    if (this.worldTime && this.weather) {
      this.light?.update(delta, this.worldTime.minuteOfDay, this.weather.current, this.controls?.isTouchEnabled ?? false);
      if (this.camera) this.details?.update(this.camera.view, delta);
      if (this.ambience && this.camera) {
        this.sterns.length = 0;
        if (this.fleet) for (const s of this.fleet.sterns) this.sterns.push(s);
        const cs = this.captainBoat?.stern;
        if (cs) this.sterns.push({ id: 'captain', x: cs.x, y: cs.y, moving: cs.moving });
        const m = this.worldTime.minuteOfDay;
        const night = m >= 21 * 60 || m < 5 * 60 + 30;
        this.ambience.update(this.camera.view, time, delta, this.sterns, this.weather.current.visual.rain, night, this.controls?.isTouchEnabled ?? false);
      }
    }
    // Stepping through plots (◀ ▶ or a tap) brings the chosen plot into view.
    if (this.session && this.session.version !== this.focusedVersion) {
      this.focusedVersion = this.session.version;
      this.focusOnSelection();
    }

    const c = this.controls;
    const pressed = c.consumeInteract();
    const tapped = c.consumeTap();
    this.helm.tick(delta);
    const captainClass = this.boats ? captainClassOf(this.boats.boats) : null;
    this.refreshAccess();
    this.checkDiscovery();

    if (this.helm.aboard) {
      this.updateAtSea(time, delta, pressed, captainClass);
      return;
    }

    // Fishing reads the cast from its own rules, before the player moves this frame.
    // The harbor screen and placement mode block a new cast like any other open view.
    const harborOpen = this.mode !== 'none' || this.celebrating;
    this.fishing.update(delta, { castHeld: c.interactHeld(), actionPressed: pressed || tapped }, this.interactions.isPanelOpen || harborOpen);

    // While fishing, in a full screen (depot, market, fleet, harbor) or placing a building,
    // the player cannot walk.
    const harborBusy = this.mode !== 'none' || this.celebrating;
    const locked = this.fishing.isBusy || this.interactions.isScreenOpen || harborBusy;
    this.player.update(delta, locked ? { x: 0, y: 0 } : c.moveVector);
    this.interactions.update(this.player.feet);
    // A full screen covers the touch controls; turn them off while it is open.
    c.setSuspended(this.interactions.isScreenOpen || harborBusy);

    // The captain boat: "E" over it when the player stands close and nothing else is in range.
    // It waits at its dock through the night (P13.5: after the 22:00 return, no sailing till 06:00).
    const nearBoat =
      captainClass !== null &&
      !harborBusy &&
      !this.fishing.isBusy &&
      !this.fishing.canCast &&
      !this.interactions.isPanelOpen &&
      this.interactions.nearest === null &&
      canBoard(this.player.feet, this.boatMotion.pos);
    const boardable = nearBoat && this.worldTime?.phase !== 'night';
    this.showHelmPrompt(boardable ? this.boatMotion.pos : null, 30);
    // P15: townsfolk, trade posts, village buildings, gathering spots and dig sites (GDD 21).
    this.extNear =
      this.ext && !harborBusy && !this.fishing.isBusy && !this.fishing.canCast && !this.interactions.isPanelOpen && this.interactions.nearest === null && !nearBoat
        ? nearestTarget(this.player.feet, this.currentExtTargets(), PLAYER.interactRadiusTiles)
        : null;
    if (this.extNear && this.extPrompt) {
      const ps = toScreen(this.extNear.tx, this.extNear.ty);
      this.extPrompt.setPosition(ps.x, ps.y - this.extNear.lift).setVisible(true);
    } else {
      this.extPrompt?.setVisible(false);
    }
    const moored = this.dockedAt ? dockById(this.dockedAt) : null;
    this.captainBoat?.update(this.boatMotion.pos, this.boatMotion.vel, captainClass, false, time, moored?.facing);

    if (pressed && boardable) {
      this.boardCaptainBoat();
    } else if (pressed && nearBoat) {
      this.say('🌙 Gece — kaptan teknesi sabaha kadar iskelede bağlı');
    } else if (pressed && this.extNear) {
      this.useExtTarget(this.extNear);
    } else if (pressed && !harborBusy && !this.fishing.isBusy && !this.fishing.canCast) {
      // E or the button opens an info panel, unless it is casting or fishing right now.
      this.interactions.interact();
    }

    if (this.player.isMoving && !this.dragging) {
      const p = this.player.screenPosition;
      this.camera?.focusOn(p.x, p.y);
    }
  }

  /**
   * One frame at the helm (P13.4, P13.5): steer; near an open dock, "E" glides the boat into its
   * berth (input locked for the glide); moored, "E" steps ashore at the dock and steering casts
   * off.
   */
  private updateAtSea(time: number, delta: number, pressed: boolean, captainClass: CaptainClassDef | null): void {
    const c = this.controls;
    const sea = this.sea;
    if (!c || !sea || !this.player || !this.fishing || !this.interactions) return;
    // No rod at sea: the fishing system sees a closed view, so no cast can start.
    this.fishing.update(delta, { castHeld: false, actionPressed: false }, true);
    const harborBusy = this.mode !== 'none' || this.celebrating;
    c.setSuspended(harborBusy);
    if (!captainClass) {
      // No boat to sail (cannot happen after a checked load): step ashore at the last dock.
      this.landAtDock(dockById(this.lastDock) ?? (dockById(HOME_DOCK) as DockPoint), true);
      return;
    }
    const still = { x: 0, y: 0 };
    let motion: BoatMotion;
    let prompt: TilePoint | null = null;
    let facing: 'left' | 'right' | undefined;
    if (this.maneuver) {
      const m = this.maneuver;
      const from = this.boatMotion.pos;
      const pos = m.step(delta);
      const a = toScreen(from.tx, from.ty);
      const b = toScreen(pos.tx, pos.ty);
      const dt = Math.max(1, delta) / 1000;
      motion = { pos, vel: m.done ? still : { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt } };
      if (m.done) {
        this.maneuver = null;
        this.dockedAt = m.dock.id;
        this.lastDock = m.dock.id;
        facing = m.dock.facing;
        this.world?.exploration.discoverPort(m.dock.id);
        this.saveSession?.request();
      }
    } else {
      this.boatArea = accessAreaAt(this.boatMotion.pos.tx, this.boatMotion.pos.ty)?.id ?? null;
      const steer = harborBusy ? still : c.moveVector;
      const steering = steer.x !== 0 || steer.y !== 0;
      if (this.travel && steering) {
        this.travel = null;
        this.say('⛵ Otomatik seyir bırakıldı — dümen sende');
      }
      const input = steer;
      const docked = this.dockedAt ? dockById(this.dockedAt) : null;
      if (docked && !steering && !this.travel) {
        motion = { pos: { ...docked.berth }, vel: still };
        facing = docked.facing;
        if (!harborBusy) prompt = docked.disembark;
        if (pressed && !harborBusy) {
          this.landAtDock(docked);
          return;
        }
      } else {
        if (docked) this.dockedAt = null; // steering (or a map trip) casts off
        const trip = harborBusy ? null : this.travel;
        const pilot = trip ? autopilot(this.boatMotion.pos, trip.route, trip.next) : null;
        const turned = trip !== null && pilot !== null && pilot.next !== trip.next;
        if (trip && pilot) trip.next = pilot.next;
        // The sea map is open: the boat holds still (P13.6); a map trip waits for it to close.
        const frozen = this.mode === 'map';
        const step = frozen ? { pos: this.boatMotion.pos, vel: still } : stepBoat(this.boatMotion, trip ? (pilot?.dir ?? still) : input, captainClass.speedPx, delta, sea);
        motion = { pos: step.pos, vel: step.vel };
        if (trip) this.followTrip(trip, step.pos, pilot?.dir == null, turned, delta, sea);
        if (!trip && !harborBusy) this.noticeLockedWater(step.pos, input);
        const near = harborBusy || trip ? null : dockInReach(step.pos, this.openDocks());
        if (near) {
          prompt = near.berth;
          if (pressed) {
            const m = DockingManeuver.begin(near, step.pos, sea);
            if (m) {
              this.maneuver = m;
              motion = { pos: step.pos, vel: still };
              prompt = null;
            }
          }
        }
      }
    }
    this.boatMotion = motion;
    this.captainBoat?.update(motion.pos, motion.vel, captainClass, true, time, facing);
    this.showHelmPrompt(prompt, 26);
    if (!this.dragging && this.camera) {
      const s = toScreen(motion.pos.tx, motion.pos.ty);
      this.camera.follow(s, motion.vel, delta, { rate: CAPTAIN.cameraRate, leadSeconds: CAPTAIN.cameraLeadSeconds, maxLeadPx: CAPTAIN.cameraMaxLeadPx });
    }
  }

  /**
   * 22:00 (P13.0 D-P13-08, P13.5.1): the captain at sea is put at once on the last dock they
   * moored at and steps ashore; no route, no travel, the clock goes on. Ashore, nothing changes.
   * WorldTime fires this once per day.
   */
  private onNightStarted(): void {
    this.travel = null;
    const out = nightReturn({ mode: this.helm.mode, dockedAt: this.dockedAt, lastDock: this.lastDock, docking: this.maneuver !== null });
    if (out.kind !== 'land') return;
    this.maneuver = null;
    this.boatMotion = { pos: out.boat, vel: { x: 0, y: 0 } };
    this.landAtDock(out.dock, true);
    if (this.boats) this.captainBoat?.update(out.boat, { x: 0, y: 0 }, captainClassOf(this.boats.boats), false, this.time.now, out.facing);
    this.say(out.moved ? `🌙 22:00 — gece oldu, tekne ${out.dock.name} iskelesine bağlandı` : `🌙 22:00 — kaptan ${out.dock.name} iskelesine çıktı`);
  }

  private say(text: string): void {
    if (this.scene.isActive(SCENE_KEYS.ui)) this.scene.get(SCENE_KEYS.ui).events.emit(UI_EVENTS.message, text);
  }

  /** The dock whose walkable area the player stands in (null: none, e.g. aboard at sea). */
  private walkArea(): DockId | null {
    return this.player ? dockAreaOf(this.player.feet) : null;
  }

  /** The player steps aboard: walking stops, the boat and the whole sea are theirs. */
  /** Everything ashore the player can use with "E" in the expansion (systems/ext/extTargets.ts). */
  private currentExtTargets(): ExtTarget[] {
    const ext = this.ext;
    const c = this.construction;
    if (!ext || !c || !this.townNpcs) return [];
    return extTargets({
      npcs: this.townNpcs.positions(),
      levelOf: (id) => c.levelOf(id),
      plotOf: (id) => c.plotOf(id) ?? null,
      found: (id) => ext.isFound(id),
      digReady: (map) => ext.digReady(map),
    });
  }

  private useExtTarget(target: ExtTarget): void {
    const ext = this.ext;
    if (!ext) return;
    const [kind, id] = target.id.split(':');
    if (kind === 'npc' && isNpcId(id)) this.onExtRequest({ screen: 'dialogue', arg: id });
    else if (kind === 'post' && isPortId(id)) this.onExtRequest({ screen: 'trade', arg: id });
    else if (kind === 'bld') {
      const req = VILLAGE_SCREENS[id as BuildingId];
      if (req) this.onExtRequest(req);
    } else if (kind === 'poi') this.say(ext.usePoi(id));
    else if (kind === 'dig') {
      const err = ext.dig(id);
      if (err) this.say(err);
    }
  }

  /** A P15 screen asks to open (from "E", the HUD, a dialogue choice or a key). */
  private onExtRequest(req: ExtRequest): void {
    if (this.mode === 'ext') {
      this.townNpcs?.freeze(req.screen === 'dialogue' && req.arg && isNpcId(req.arg) ? req.arg : null);
      this.game.events.emit(EXT_EVENTS.open, req);
      return;
    }
    if (this.mode !== 'none' || this.celebrating || this.interactions?.isPanelOpen || this.fishing?.isBusy) return;
    // Away from shore only the journal opens (its wreck list is used from the boat).
    if (this.helm.aboard && req.screen !== 'journal') return;
    this.mode = 'ext';
    this.townNpcs?.freeze(req.screen === 'dialogue' && req.arg && isNpcId(req.arg) ? req.arg : null);
    if (req.screen === 'dialogue' && req.arg === 'tobias') this.ext?.tutorial.signal('talkedTobias');
    this.game.events.emit(EXT_EVENTS.open, req);
  }

  /** Talking to Tobias with E opens his quest panel (TobiasView), not the ext dialogue screen. */
  private onTobiasOpened(): void {
    this.ext?.tutorial.signal('talkedTobias');
  }

  private onDepotOpened(): void {
    this.ext?.tutorial.signal('depotOpened');
  }

  private onExtClosed(): void {
    if (this.mode === 'ext') this.mode = 'none';
    this.townNpcs?.freeze(null);
  }

  private boardCaptainBoat(): void {
    if (!this.player || !this.helm.board()) return;
    this.ext?.tutorial.signal('boarded');
    this.lastSafe = this.player.feet;
    this.player.sprite.setVisible(false);
    this.interactions?.setEnabled(false);
    this.helmPrompt?.setVisible(false);
    this.boatMotion = { pos: this.boatMotion.pos, vel: { x: 0, y: 0 } };
    this.setTravelLimits(true);
    this.camera?.snapFollow(toScreen(this.boatMotion.pos.tx, this.boatMotion.pos.ty));
    this.saveSession?.request();
  }

  /**
   * The player steps ashore at a dock's disembark spot (P13.5: only at docks); the boat is moored
   * at its berth. `force`: the 22:00 return, whatever the helm's cooldown.
   */
  private landAtDock(dock: DockPoint, force = false): void {
    if (!this.player || !(force ? this.helm.forceLand() : this.helm.land())) return;
    this.maneuver = null;
    if (!this.player.placeAt(dock.disembark)) this.player.placeAt(this.lastSafe);
    this.lastSafe = this.player.feet;
    this.player.sprite.setVisible(true);
    this.interactions?.setEnabled(true);
    this.helmPrompt?.setVisible(false);
    this.boatMotion = { pos: { ...dock.berth }, vel: { x: 0, y: 0 } };
    this.dockedAt = dock.id;
    this.lastDock = dock.id;
    this.setTravelLimits(false);
    const p = this.player.screenPosition;
    this.camera?.focusOn(p.x, p.y);
    this.saveSession?.request();
  }

  /** At sea the camera and the ground may show the whole world; ashore, the area of the dock. */
  private setTravelLimits(atSea: boolean): void {
    const limits = atSea ? WORLD_SCENE_BOUNDS : walkBoundsOf(this.walkArea());
    this.camera?.setLimits(limits);
    this.ground?.setLimits(limits);
    if (this.camera) this.ground?.update(this.camera.view, true);
  }

  private showHelmPrompt(at: TilePoint | null, lift: number): void {
    if (!this.helmPrompt) return;
    if (!at) {
      this.helmPrompt.setVisible(false);
      return;
    }
    // A gentle bob computed here: a y tween would fight the position set every frame (P13.5 fix).
    const s = toScreen(at.tx, at.ty);
    const bob = Math.sin(this.time.now / 160) - 1;
    this.helmPrompt.setPosition(s.x, Math.round(s.y - lift + bob)).setVisible(true);
  }

  /** A spot ashore the player may stand on: free of objects and reachable on foot from a dock. */
  private canStandAshore(p: TilePoint): boolean {
    return !!this.collision && this.collision.canStand(p, PLAYER.feetRadiusTiles) && reachableFromDock(p);
  }

  /** Cells the captain boat cannot enter besides land: built pier extensions, rocks, moored boats. */
  private boatBlocked(tx: number, ty: number): boolean {
    const collision = this.collision;
    if (!collision) return false;
    const level = this.reputation?.level ?? 1;
    if (level !== this.waterObstacles.level) this.waterObstacles = { level, tiles: waterObstacleTiles(level) };
    const x = Math.floor(tx);
    const y = Math.floor(ty);
    if (isDeckTileWith(collision.pierExtensions, x, y) || collision.isBlockedTile(x, y) || this.waterObstacles.tiles.has(`${x},${y}`)) return true;
    // Locked regions are closed in the game logic, not only drawn as locked (P13.6).
    return blockingAreaAt(x, y, this.access, this.boatArea) !== null;
  }

  /**
   * The position for the save (schema v3): aboard, the feet are the last safe spot ashore; the
   * boat's dock (null while under way or gliding in) and the last dock (the 22:00 return target).
   */
  private positionSave(player: PlayerController): PositionSave {
    const feet = this.helm.aboard ? this.lastSafe : player.feet;
    const docked = this.maneuver ? null : this.dockedAt;
    return {
      player: { tx: feet.tx, ty: feet.ty, mode: this.helm.mode },
      captainBoat: { tx: this.boatMotion.pos.tx, ty: this.boatMotion.pos.ty, dockedAt: docked, lastDock: this.lastDock },
    };
  }

  /** Dev only: puts the captain boat (and the player aboard) at a sea cell, for checks. */
  private devSailTo(tx: number, ty: number): boolean {
    const p = { tx, ty };
    if (!this.sea?.canFloat(p)) return false;
    this.boatMotion = { pos: p, vel: { x: 0, y: 0 } };
    this.maneuver = null;
    this.travel = null;
    this.dockedAt = null;
    if (!this.helm.aboard) {
      this.boardCaptainBoat();
    } else {
      this.setTravelLimits(true);
      this.camera?.snapFollow(toScreen(tx, ty));
    }
    return true;
  }

  private buildWorld(): void {
    const { fishingSpot, decor } = HARBOR_LAYOUT;

    this.ground = new GroundLayer(this, PLAY_AREA_SCENE_BOUNDS);
    this.ambience = new AmbienceLayer(this, WORLD_TERRAIN);
    this.details = new WorldDetails(this, WORLD_TERRAIN);
    const pier = new Pier(this);
    let stall: Phaser.GameObjects.Image | null = null;
    const lamps: LampLight[] = [];
    new PortDocks(this, lamps);
    for (const item of decor) {
      const sprite = placeDecor(this, item, lamps);
      if (item.kind === 'stall') {
        stall = sprite;
      }
    }
    this.spot = new InteractionZone(this, fishingSpot);

    const collision = CollisionSystem.forHarbor();
    this.collision = collision;
    this.player = new PlayerController(this, collision, PLAYER.spawn);
    this.interactions = new InteractionSystem(this);

    new SellerNpc(this, HARBOR_LAYOUT.seller);

    // Game state (P11): the whole simulation is built by createGameWorld, new or from the save the
    // save manager loaded at startup (already verified on a throwaway world). Plain TypeScript
    // objects, shared with the UI scene through the registry.
    const services = this.registry.get(REGISTRY_KEYS.services) as GameServices | undefined;
    this.services = services;
    const loaded = services?.loaded;
    const save = loaded?.status === 'loaded' ? loaded.data : null;
    const player = this.player;
    let fishingRef: FishingSystem | undefined;
    let world: GameWorld;
    try {
      world = createGameWorld({
        save,
        rng: Math.random,
        playerTile: () => player.feet,
        fishing: { setRarityBonus: (m) => fishingRef?.setRarityBonus(m) },
      });
    } catch (error) {
      // Cannot happen for a verified save; if it does, play on with a new harbor and never overwrite.
      reportError(error, 'applying the save');
      world = createGameWorld({ save: null, rng: Math.random, playerTile: () => player.feet, fishing: { setRarityBonus: (m) => fishingRef?.setRarityBonus(m) } });
      this.saveBlockedThisSession = true;
    }
    this.world = world;
    const { inventory, economy, market, worldTime, weather, quests } = world;
    this.registry.set(REGISTRY_KEYS.fish, inventory);
    this.registry.set(REGISTRY_KEYS.economy, economy);
    this.registry.set(REGISTRY_KEYS.market, market);
    this.clock = world.clock;
    this.worldTime = worldTime;
    this.weather = weather;
    this.offs.push(worldTime.onNight(() => this.onNightStarted()));
    this.registry.set(REGISTRY_KEYS.time, worldTime);
    this.registry.set(REGISTRY_KEYS.weather, weather);

    this.boats = world.boats;
    this.expeditions = world.expeditions;
    this.fleet = new HarborFleet(this, this.boats, this.clock);
    this.registry.set(REGISTRY_KEYS.boats, this.boats);
    this.registry.set(REGISTRY_KEYS.expeditions, this.expeditions);
    this.fishing = new FishingSystem(this, this.player, inventory);
    fishingRef = this.fishing;
    this.fishing.setWeatherSource(() => weather.current);
    this.fishing.setRarityBonus(world.progress.effects.rarityMultiplier);
    // P15 (GDD 21): spots, rods, fights, sizes and the encyclopedia; the expansion for the UI.
    this.ext = world.ext;
    this.fishing.attach({
      ext: world.ext,
      day: () => worldTime.day,
      minute: () => worldTime.minuteOfDay,
      raining: () => weather.isRaining,
      seed: world.weather.seed,
      minutesPerRealSecond: 60000 / TIME.msPerGameHour,
      sound: (id) => this.audio.play(id),
    });
    this.offs.push(
      world.ext.onNotice((n) => {
        if (n.kind === 'achievement') this.audio.play('achievement');
        else if (n.kind === 'quest') this.audio.play('quest');
        else if (n.kind === 'good') this.audio.play('coin');
      }),
    );
    this.offs.push(
      world.quests.bus.on((e) => {
        if (e.type === 'building-built') this.audio.play('build');
        else if (e.type === 'fish-sold' || e.type === 'order-delivered') this.audio.play('coin');
      }),
    );
    this.registry.set(REGISTRY_KEYS.ext, world.ext);
    this.offs.push(world.ext.onNotice((n) => this.scene.get(SCENE_KEYS.ui)?.events.emit(UI_EVENTS.message, n.text)));
    this.townNpcs = new TownNpcs(this, world.ext);
    this.registry.set(REGISTRY_KEYS.extWhere, () => {
      const aboard = this.helm.aboard;
      const p = aboard ? this.boatMotion.pos : (this.player?.feet ?? { tx: 0, ty: 0 });
      const cls = this.boats ? captainClassOf(this.boats.boats) : null;
      return { aboard, tx: p.tx, ty: p.ty, boatClass: cls ? cls.id : null };
    });
    // The Daily Report opens after the night (GDD 21 §21.11), as soon as nothing else is on screen.
    this.offs.push(world.ext.onReport(() => (this.pendingReport = true)));
    this.extPrompt = this.add.image(0, 0, TEXTURE_KEYS.prompt).setDepth(DEPTH.flyingAbove).setVisible(false);
    this.offs.push(world.ext.onScreen((screen, arg) => this.onExtRequest({ screen: screen === 'journal' ? 'journal' : screen, arg })));
    if (world.extWarnings.length > 0) console.warn('[LAST HARBOR] expansion save sections reset:', world.extWarnings.join(', '));

    this.reputation = world.reputation;
    this.construction = world.construction;
    this.progress = world.progress;
    this.buildings = new HarborBuildings(this, this.construction, pier, collision, stall);
    this.buildings.setLevel(this.reputation.level);
    this.registry.set(REGISTRY_KEYS.reputation, this.reputation);
    this.registry.set(REGISTRY_KEYS.construction, this.construction);
    this.registry.set(REGISTRY_KEYS.progress, this.progress);
    this.registry.set(REGISTRY_KEYS.placement, null);
    // Region access and discovery (P13.6): access from the loaded level and fleet, before any sea
    // check; a saved boat may always leave the area it was saved in.
    this.refreshAccess(true);
    this.boatArea = save ? (accessAreaAt(save.captainBoat.tx, save.captainBoat.ty)?.id ?? null) : 'A';
    this.offs.push(world.exploration.onDiscover((d) => this.onDiscovered(d)));
    const mapModel: SeaMapModel = {
      exploration: world.exploration,
      access: () => accessContext(this.reputation?.level ?? 1, this.boats?.boats ?? []),
      captain: () => {
        const p = this.helm.aboard ? this.boatMotion.pos : (this.player?.feet ?? PLAYER.spawn);
        return { tx: p.tx, ty: p.ty, aboard: this.helm.aboard };
      },
      check: (region) => travelCheck(region, this.travelState()),
      travelTarget: () => this.travel?.dock.id ?? this.maneuver?.dock.id ?? null,
    };
    this.registry.set(REGISTRY_KEYS.seaMap, mapModel);
    // The captain boat (P13.4) and where everyone is: the saved spots, checked once the buildings
    // have set the collision. Nothing saved is placed without the check (resolveLoadedPosition).
    this.sea = new SeaCollision(WORLD_TERRAIN, (tx, ty) => this.boatBlocked(tx, ty));
    this.captainBoat = new CaptainBoat(this);
    this.helmPrompt = this.add.image(0, 0, TEXTURE_KEYS.prompt).setDepth(DEPTH.flyingAbove).setVisible(false);
    const sea = this.sea;
    // Ports (P13.5): dock ids are checked, a moored boat sits on its berth, and a save made at sea
    // after 22:00 (during the return) lands the captain at the dock the return was going to.
    const resolved = resolvePortPosition(
      save ? { player: save.player, captainBoat: save.captainBoat } : null,
      captainClassOf(world.boats.boats) !== null,
      { canStand: (p) => this.canStandAshore(p), canFloat: (p) => sea.canFloat(p), dockAreaOf },
      PLAYER.spawn,
      worldTime.phase === 'night',
    );
    if (resolved.repaired.length > 0) {
      console.warn('[LAST HARBOR] saved position put right:', resolved.repaired.join(', '));
      this.positionNotice = resolved.repaired.includes('mode') ? '⚓ Tekne kaydı kullanılamadı — kıyıdan devam ediliyor.' : null;
    }
    this.player.placeAt(resolved.feet);
    this.lastSafe = this.player.feet;
    this.boatMotion = { pos: resolved.boat, vel: { x: 0, y: 0 } };
    this.dockedAt = resolved.dockedAt;
    this.lastDock = resolved.lastDock;
    this.helm = new CaptainHelm(resolved.mode);
    if (this.helm.aboard) {
      this.player.sprite.setVisible(false);
      this.interactions.setEnabled(false);
    }

    this.quests = quests;
    this.bridge = world.bridge;
    this.fishing.onCatch((speciesId, grade) => this.bridge?.rodCatch(speciesId, grade));
    this.fishing.onPerfectHit((hitId) => this.bridge?.perfectHit(hitId));
    const say = (text: string): void => {
      this.scene.get(SCENE_KEYS.ui)?.events.emit(UI_EVENTS.message, text);
    };
    this.cycle = world.cycle;
    quests.bus.on((event) => {
      if (event.type === 'weather-changed' && event.day > 1) {
        say(`☀ Gün ${event.day} başladı — hava: ${WEATHER[event.weatherId].nameTr}`);
      } else if (event.type === 'night-started') {
        say(event.finishedWork > 0 ? '🌙 Gece — denizdeki seferler ve inşaat tamamlandı' : '🌙 Gece — liman yeni güne hazırlanıyor');
      }
    });
    quests.story.onNotice((n) => {
      if (n.kind === 'completed') say(`✓ Görev tamamlandı: ${n.titleTr} — ödül için Tobias'a dön`);
    });
    quests.daily.onCompleted((def) => say(`✓ Günlük görev bitti: ${def.objective.labelTr} — Görevler (Q) › Topla`));
    this.registry.set(REGISTRY_KEYS.quests, quests);
    this.tobias = new TobiasNpc(this, TOBIAS_SPOT);

    const buildings = this.buildings;
    this.light = new DayNightLayer(this, lamps, () => buildings.lighthouseLamp(), () => this.effectsArea());
    // Dev-only time and weather controls (window.harborDev). The import is dropped from production builds.
    if (import.meta.env.DEV) {
      const light = this.light;
      void import('./devTime').then((m) => {
        m.installDevTime({ time: worldTime, weather, cycle: this.cycle, tint: () => light.tint });
        m.installDevWorld({
          camera: () => this.camera,
          ground: () => this.ground,
          player: () => this.player?.feet,
          captain: {
            state: () => ({
              mode: this.helm.mode,
              boat: this.boatMotion.pos,
              vel: this.boatMotion.vel,
              lastSafe: this.lastSafe,
              feet: this.player?.feet,
              dockedAt: this.dockedAt,
              lastDock: this.lastDock,
              docking: this.maneuver?.dock.id ?? null,
              walkArea: this.walkArea(),
              travel: this.travel?.dock.id ?? null,
              access: accessKey(this.access),
              boatArea: this.boatArea,
              harborMode: this.mode,
              discovered: this.world?.exploration.snapshot(),
            }),
            sailTo: (tx: number, ty: number) => this.devSailTo(tx, ty),
          },
        });
      });
    }

    // Gulls fly across the area the camera may show (the harbor; P13.2 keeps the lane world-based).
    new Seagull(this, HARBOR_SCENE_BOUNDS.x - 24, 60, HARBOR_SCENE_BOUNDS.x + HARBOR_SCENE_BOUNDS.width + 24, 18000, 0);
    new Seagull(this, HARBOR_SCENE_BOUNDS.x + HARBOR_SCENE_BOUNDS.width + 24, 96, HARBOR_SCENE_BOUNDS.x - 24, 24000, 6000);
  }

  /** A building finished or the harbor level went up. */
  private onProgress(event: ProgressEvent): void {
    const ui = this.scene.get(SCENE_KEYS.ui).events;
    if (event.type === 'built') {
      const def = BUILDINGS[event.buildingId];
      const label = event.buildingId === 'pier' ? `İskele uzatma ${event.level}` : event.level > 1 ? `${def.nameTr} Sv.${event.level}` : def.nameTr;
      const restored = def.ruinedAtStart ? 'onarıldı' : 'tamamlandı';
      ui.emit(UI_EVENTS.message, `🏗 ${label} ${restored}!${event.stars > 0 ? ` +${event.stars} ★` : ''}`);
      return;
    }
    this.buildings?.setLevel(event.to);
    this.celebrating = true;
    this.game.events.emit(HARBOR_EVENTS.levelUp, { from: event.from, to: event.to });
  }

  /** The HUD badge: open the harbor screen when nothing else is in the way, or close it. */
  private onHarborRequest(): void {
    if (this.mode === 'screen') {
      this.game.events.emit(HARBOR_EVENTS.close);
      return;
    }
    // Building and the harbor screen are run from ashore: not from the captain boat (P13.4).
    if (this.helm.aboard && this.mode === 'none') {
      // Play test: a tap on the badge at sea did nothing at all; say why.
      this.say('⚓ Liman ekranı karadan açılır — önce iskeleye yanaş ve in');
      return;
    }
    if (this.mode !== 'none' || this.celebrating || this.interactions?.isPanelOpen || this.fishing?.isBusy || this.helm.aboard) {
      return;
    }
    this.mode = 'screen';
    this.game.events.emit(HARBOR_EVENTS.open);
  }

  /** Q or the HUD tracker: open the quest panel when nothing else is in the way, or close it. */
  private onQuestRequest(): void {
    if (this.mode === 'quests') {
      this.game.events.emit(QUEST_EVENTS.close);
      return;
    }
    if (this.mode !== 'none' || this.celebrating || this.interactions?.isPanelOpen || this.fishing?.isBusy) {
      return;
    }
    this.mode = 'quests';
    this.game.events.emit(QUEST_EVENTS.open);
  }

  /** M or the HUD map button: open the sea map when nothing else is in the way, or close it (P13.6). */
  private onMapRequest(): void {
    if (this.mode === 'map') {
      this.game.events.emit(MAP_EVENTS.close);
      return;
    }
    if (this.mode !== 'none' || this.celebrating || this.interactions?.isPanelOpen || this.fishing?.isBusy || this.maneuver) return;
    this.mode = 'map';
    this.ext?.tutorial.signal('mapOpened');
    this.game.events.emit(MAP_EVENTS.open);
  }

  private onMapClosed(): void {
    if (this.mode === 'map') this.mode = 'none';
  }

  /**
   * The map asks to sail to a region's port. Checked again here (never trust a stale button):
   * locked regions, night, no boat and a boat far from the player all refuse. The trip uses the
   * captain boat and the same sea rules as steering by hand; steering takes it back at any time.
   */
  private onMapTravel(region: RegionId): void {
    const check = travelCheck(region, this.travelState());
    if (!check.ok) {
      this.say(`⛔ ${check.reasons[0]}`);
      return;
    }
    if (this.mode === 'map') this.game.events.emit(MAP_EVENTS.close);
    if (!this.helm.aboard) this.boardCaptainBoat();
    const sea = this.sea;
    if (!this.helm.aboard || !sea) {
      this.say('⛵ Tekneye binilemedi — biraz sonra tekrar dene');
      return;
    }
    this.boatArea = accessAreaAt(this.boatMotion.pos.tx, this.boatMotion.pos.ty)?.id ?? null;
    const route = seaRoute(sea, this.boatMotion.pos, check.dock.berth);
    if (!route) {
      this.say(`⛵ ${check.dock.name} için güvenli rota bulunamadı`);
      return;
    }
    this.travel = { dock: check.dock, route, next: 1, guard: new StuckGuard(), repaths: 0 };
    this.say(`⛵ ${check.dock.name} yolunda — dümene dokunursan seyir sana geçer`);
  }

  private travelState(): TravelState {
    return {
      ctx: this.access,
      hasBoat: !!this.boats && captainClassOf(this.boats.boats) !== null,
      mode: this.helm.mode,
      night: this.worldTime?.phase === 'night',
      dockedAt: this.maneuver ? null : this.dockedAt,
      walkArea: this.helm.aboard ? null : this.walkArea(),
      docking: this.maneuver !== null,
    };
  }

  /** One frame of a map trip after the boat moved: dock on arrival, give the helm back if stuck. */
  private followTrip(trip: NonNullable<typeof this.travel>, pos: TilePoint, routeEnd: boolean, turned: boolean, delta: number, sea: SeaCollision): void {
    const dock = trip.dock;
    if (!canAccessRegion(dock.regionId, this.access)) {
      this.travel = null;
      this.say('⛔ Hedef bölgeye erişim yok — seyir durdu');
      return;
    }
    if (Math.hypot(pos.tx - dock.berth.tx, pos.ty - dock.berth.ty) <= dock.approachRadius || routeEnd) {
      this.travel = null;
      const m = DockingManeuver.begin(dock, pos, sea);
      if (m) this.maneuver = m;
      else this.say(`⛵ ${dock.name} iskelesine yanaşılamadı — dümen sende`);
      return;
    }
    const target = trip.route[Math.min(trip.next, trip.route.length - 1)];
    if (trip.guard.update(Math.hypot(target.tx - pos.tx, target.ty - pos.ty), delta, turned)) {
      // Stuck: a fresh route from here first (at most MAX_REPATHS), then the helm goes back.
      const route = replanAfterStuck(sea, pos, dock.berth, trip.repaths);
      if (route) {
        trip.route = route;
        trip.next = 1;
        trip.guard = new StuckGuard();
        trip.repaths += 1;
        return;
      }
      this.travel = null;
      this.say('⛵ Rota tıkandı — dümen sende');
    }
  }

  /** Ports the boat may moor at: those of regions open to the player (P13.6). */
  private openDocks(): DockPoint[] {
    return DOCKS.filter((d) => canAccessRegion(d.regionId, this.access));
  }

  /** Access from the live level and fleet; a notice when new waters open (not on load). */
  private refreshAccess(silent = false): void {
    const ctx = accessContext(this.reputation?.level ?? 1, this.boats?.boats ?? []);
    const key = accessKey(ctx);
    const before = this.access;
    const known = this.accessSeen !== '';
    this.access = ctx;
    if (key === this.accessSeen) return;
    this.accessSeen = key;
    if (silent || !known) return;
    const opened = REGIONS.filter((r) => !canAccessRegion(r.id, before) && canAccessRegion(r.id, ctx));
    if (opened.length > 0) this.say(`🗺 Yeni sular açıldı: ${opened.map((r) => r.name).join(', ')} — deniz haritasına bak (M)`);
  }

  /** The first time the captain is inside a region, it is discovered (P13.0 §8.3). */
  private checkDiscovery(): void {
    const ex = this.world?.exploration;
    if (!ex || !this.player) return;
    const p = this.helm.aboard ? this.boatMotion.pos : this.player.feet;
    const area = accessAreaAt(p.tx, p.ty);
    if (area) ex.discoverRegion(area.regionId);
  }

  private onDiscovered(d: Discovery): void {
    if (d.kind === 'region') this.say(`🧭 Yeni bölge keşfedildi: ${regionById(d.id).name}`);
    else this.say(`⚓ Yeni liman: ${dockById(d.id)?.name ?? d.id} — deniz haritasında işaretlendi`);
    this.saveSession?.request();
  }

  /** Heading into a locked area at sea: one short message per area every few seconds (P13.0 §6.4). */
  private noticeLockedWater(pos: TilePoint, input: { x: number; y: number }): void {
    if (input.x === 0 && input.y === 0) return;
    // Screen direction → tile direction (inverse of the iso projection).
    const dtx = input.x / 32 + input.y / 16;
    const dty = input.y / 16 - input.x / 32;
    const len = Math.hypot(dtx, dty);
    if (len === 0) return;
    const ahead = CAPTAIN.hullHalfTiles + 1;
    const area = blockingAreaAt(pos.tx + (dtx / len) * ahead, pos.ty + (dty / len) * ahead, this.access, this.boatArea);
    if (!area) return;
    const now = this.time.now;
    if (now - (this.lockNoticeAt.get(area.id) ?? -Infinity) < 8000) return;
    this.lockNoticeAt.set(area.id, now);
    this.say(lockedWaterMessage(area));
  }

  private onQuestClosed(): void {
    if (this.mode === 'quests') {
      this.mode = 'none';
    }
  }

  private onHarborClosed(): void {
    if (this.mode === 'screen') {
      this.mode = 'none';
    }
  }

  /** The harbor screen picked a building that needs a plot: show the plots on the map. */
  private onPlaceRequest(buildingId: BuildingId): void {
    if (!this.construction || this.mode !== 'screen') {
      return;
    }
    this.mode = 'placement';
    this.session = new PlacementSession(this.construction, buildingId);
    this.registry.set(REGISTRY_KEYS.placement, this.session);
    this.focusedVersion = -1;
    this.game.events.emit(HARBOR_EVENTS.placeStart, buildingId);
  }

  private onPlaceEnd(end: PlaceEnd): void {
    if (this.mode !== 'placement') {
      return;
    }
    this.session = null;
    this.registry.set(REGISTRY_KEYS.placement, null);
    if (end.built) {
      this.mode = 'none';
    } else {
      // Cancel goes back to the harbor screen, with the view back on the player.
      this.mode = 'screen';
      const p = this.player?.screenPosition;
      if (p) this.camera?.focusOn(p.x, p.y);
      this.game.events.emit(HARBOR_EVENTS.open);
    }
  }

  private onLevelUpClosed(): void {
    this.celebrating = false;
  }

  private focusOnSelection(): void {
    const plot = this.session?.current?.plot;
    if (plot && this.camera) {
      const base = HarborBuildings.plotBase(plotById(plot.id) ?? plot);
      this.camera.focusOn(base.x, base.y - 20);
    }
  }

  /** A tap on the map while placing selects the plot under it. */
  private placementTap(pointer: Phaser.Input.Pointer): void {
    const bar = this.registry.get(REGISTRY_KEYS.placementBar) as ScreenHitTest | undefined;
    if (!this.session || bar?.contains(pointer.x, pointer.y)) {
      return;
    }
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.session.selectAt(toTile({ x: world.x, y: world.y }));
  }

  /** A boat came home: tell the player, wherever they are. */
  private announce(event: ExpeditionEvent): void {
    const boat = this.boats?.get(event.boatId);
    if (!boat) {
      return;
    }
    const text =
      event.type === 'returned' ? returnedMessage(boat.name, event.caught) : event.type === 'waiting-storage' ? waitingMessage(boat.name, event.left) : null;
    if (text) {
      this.scene.get(SCENE_KEYS.ui).events.emit(UI_EVENTS.message, text);
    }
  }

  private bindInput(): void {
    const events = this.game.events;
    events.on(HARBOR_EVENTS.request, this.onHarborRequest, this);
    events.on(HARBOR_EVENTS.close, this.onHarborClosed, this);
    events.on(HARBOR_EVENTS.placeRequest, this.onPlaceRequest, this);
    events.on(HARBOR_EVENTS.placeEnd, this.onPlaceEnd, this);
    events.on(HARBOR_EVENTS.levelUpClosed, this.onLevelUpClosed, this);
    events.on(QUEST_EVENTS.request, this.onQuestRequest, this);
    events.on(QUEST_EVENTS.close, this.onQuestClosed, this);
    events.on(MAP_EVENTS.request, this.onMapRequest, this);
    events.on(MAP_EVENTS.close, this.onMapClosed, this);
    events.on(MAP_EVENTS.travel, this.onMapTravel, this);
    events.on(EXT_EVENTS.request, this.onExtRequest, this);
    events.on(DEPOT_EVENTS.open, this.onDepotOpened, this);
    events.on(TOBIAS_EVENTS.open, this.onTobiasOpened, this);
    events.on(EXT_EVENTS.close, this.onExtClosed, this);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    this.input.on(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    // A press on a touch control belongs to the control, not to the camera or the water.
    // No camera drag behind a full screen either.
    const blocked = this.interactions?.isScreenOpen || this.mode === 'screen' || this.mode === 'map' || this.celebrating;
    if (this.controls?.isControlPoint({ x: pointer.x, y: pointer.y }) || blocked) {
      return;
    }
    this.pressOrigin = { x: pointer.x, y: pointer.y };
    this.lastPointer = this.pressOrigin;
    this.dragging = false;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.controls?.ownsPointer(pointer.id)) {
      return;
    }
    if (!pointer.isDown) {
      // Hover highlight is mouse-only; touch has no hover.
      if (!pointer.wasTouch) {
        this.spot?.setHighlighted(this.spot.contains({ x: pointer.worldX, y: pointer.worldY }));
      }
      return;
    }
    if (!this.pressOrigin || !this.lastPointer || !this.camera) {
      return;
    }
    if (!this.dragging) {
      const dx = pointer.x - this.pressOrigin.x;
      const dy = pointer.y - this.pressOrigin.y;
      this.dragging = classifyGesture(dx, dy) === 'drag';
      if (!this.dragging) {
        return;
      }
    }
    // First drag event pans by the whole distance since the press, so no movement is lost.
    this.camera.panByCanvasDelta(pointer.x - this.lastPointer.x, pointer.y - this.lastPointer.y);
    this.lastPointer = { x: pointer.x, y: pointer.y };
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    // Taps are read by the fishing system from the input manager, so only drag state ends here,
    // except while placing a building: then a tap picks a plot.
    if (this.mode === 'placement' && this.pressOrigin && !this.dragging) {
      this.placementTap(pointer);
    }
    this.pressOrigin = undefined;
    this.lastPointer = undefined;
    this.dragging = false;
  }

  private onResize(): void {
    this.camera?.handleResize();
  }

  private onHidden(): void {
    this.worldTime?.pause('hidden');
    // Hiding the tab is often the last moment before it is closed (mobile): write now.
    this.saveSession?.flush();
  }

  private onVisible(): void {
    this.worldTime?.resume('hidden');
  }

  /** Where the night tint and cloud shadows play: around the view, inside the camera's limits. */
  private effectsArea(): { x: number; y: number; width: number; height: number } {
    const limits = this.camera?.limits ?? HARBOR_SCENE_BOUNDS;
    const c = this.cameras.main;
    const view = this.camera?.view ?? cameraViewRect(c.scrollX, c.scrollY, c.width, c.height, c.zoom);
    return effectsArea(view, limits);
  }

  private onShutdown(): void {
    const events = this.game.events;
    events.off(HARBOR_EVENTS.request, this.onHarborRequest, this);
    events.off(HARBOR_EVENTS.close, this.onHarborClosed, this);
    events.off(HARBOR_EVENTS.placeRequest, this.onPlaceRequest, this);
    events.off(HARBOR_EVENTS.placeEnd, this.onPlaceEnd, this);
    events.off(HARBOR_EVENTS.levelUpClosed, this.onLevelUpClosed, this);
    events.off(QUEST_EVENTS.request, this.onQuestRequest, this);
    events.off(QUEST_EVENTS.close, this.onQuestClosed, this);
    events.off(MAP_EVENTS.request, this.onMapRequest, this);
    events.off(MAP_EVENTS.close, this.onMapClosed, this);
    events.off(MAP_EVENTS.travel, this.onMapTravel, this);
    events.off(EXT_EVENTS.request, this.onExtRequest, this);
    events.off(DEPOT_EVENTS.open, this.onDepotOpened, this);
    events.off(TOBIAS_EVENTS.open, this.onTobiasOpened, this);
    events.off(EXT_EVENTS.close, this.onExtClosed, this);
    this.saveSession?.flush();
    for (const off of this.offs) off();
    this.offs.length = 0;
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('beforeunload', this.onPageHide);
    this.world?.dispose();
    this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.game.events.off(Phaser.Core.Events.HIDDEN, this.onHidden, this);
    this.game.events.off(Phaser.Core.Events.VISIBLE, this.onVisible, this);
    this.input.off(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    this.input.off(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    this.input.off(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
  }
}

/** The banner shown once after loading, or null when there is nothing to say. */
function loadNoticeText(outcome: LoadOutcome): string | null {
  switch (outcome.status) {
    case 'loaded':
      return outcome.source === 'backup' ? '💾 Son kayıt okunamadı — bir önceki kayıttan devam ediliyor.' : `💾 Kayıt yüklendi — Gün ${outcome.data.world.day}`;
    case 'corrupt':
      return '⚠ Kayıt okunamadı — yeni oyun başladı. Eski veri ayrı bir anahtarda saklandı.';
    case 'newer':
      return '⚠ Kayıt bu sürümden daha yeni — üzerine yazılmasın diye bu oturumda kayıt yapılmayacak.';
    case 'migration-failed':
      return '⚠ Eski kayıt yükseltilemedi — üzerine yazılmasın diye bu oturumda kayıt yapılmayacak.';
    case 'unavailable':
      return '⚠ Tarayıcı depolaması kapalı — ilerleme kaydedilemeyecek.';
    case 'empty':
      return null;
  }
}
