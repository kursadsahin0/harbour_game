import type { WeatherId } from '../data/weather';
import type { DailyCycle } from '../systems/DailyCycle';
import type { WeatherSystem } from '../systems/WeatherSystem';
import type { WorldTime } from '../systems/WorldTime';
import type { CameraController } from '../systems/CameraController';
import type { GroundLayer } from '../entities/GroundLayer';
import { toScreen, type SceneRect, type TilePoint } from '../render/iso';
import { WORLD_SCENE_BOUNDS } from '../world/worldGrid';
import { PLAY_AREA_SCENE_BOUNDS } from '../data/world/regions';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';

/**
 * Dev-only time and weather controls for browser checks (`window.harborDev`). Loaded only when
 * import.meta.env.DEV is true, so it is not in the production bundle and players never see it.
 * Time moves through WorldTime.advanceBy, so every 22:00 and 06:00 runs through DailyCycle as usual.
 */
export function installDevTime(deps: { time: WorldTime; weather: WeatherSystem; cycle?: DailyCycle; tint: () => number }): void {
  const { time, weather } = deps;
  window.harborDev = {
    ...window.harborDev,
    ...deps,
    /** Skips game minutes (day: 1/3 s each; night: 20 s / 480 each). */
    skipMinutes: (minutes: number): string => {
      let left = Math.max(0, minutes);
      while (left > 0) {
        const step = Math.min(left, 10);
        time.advanceBy(time.phase === 'day' ? (step * 20_000) / 60 : (step * 20_000) / 480);
        left -= step;
      }
      return time.clockText;
    },
    skipToMorning: (): string => {
      const day = time.day;
      while (time.day === day) time.advanceBy(1000);
      return `${time.day} ${time.clockText}`;
    },
    setWeather: (id: WeatherId): WeatherId => weather.force(id).id,
  };
}

/**
 * Dev-only world view for browser checks of the greybox geography (P13.3): opens the camera to
 * the whole world and centres it on a tile, so every region can be looked at before boats exist.
 * Never in production (loaded only under import.meta.env.DEV); the player is not moved.
 */
export function installDevWorld(deps: {
  camera: () => CameraController | undefined;
  ground: () => GroundLayer | undefined;
  player: () => TilePoint | undefined;
  /** The captain boat (P13.4): its state, and a jump to a sea cell (aboard). */
  captain?: {
    state: () => unknown;
    sailTo: (tx: number, ty: number) => boolean;
  };
}): void {
  const dev = (window.harborDev ??= {});
  Object.assign(dev, {
    /** Opens the camera to the whole world and centres it on tile (tx, ty). */
    viewWorld: (tx: number, ty: number): SceneRect | undefined => {
      const camera = deps.camera();
      deps.ground()?.setLimits(WORLD_SCENE_BOUNDS);
      camera?.setLimits(WORLD_SCENE_BOUNDS);
      const p = toScreen(tx, ty);
      camera?.focusOn(p.x, p.y);
      return camera?.view;
    },
    /** Back to the play area (region A) and onto the player. */
    viewPlayArea: (): void => {
      const camera = deps.camera();
      deps.ground()?.setLimits(PLAY_AREA_SCENE_BOUNDS);
      camera?.setLimits(PLAY_AREA_SCENE_BOUNDS);
      const feet = deps.player();
      if (feet) {
        const p = toScreen(feet.tx, feet.ty);
        camera?.focusOn(p.x, p.y);
      }
    },
    groundStats: () => deps.ground()?.stats,
    terrainAt: (tx: number, ty: number): string => WORLD_TERRAIN.kindAt(tx, ty),
    captain: () => deps.captain?.state(),
    sailTo: (tx: number, ty: number): boolean => deps.captain?.sailTo(tx, ty) ?? false,
  });
}
