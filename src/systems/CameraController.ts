import Phaser from 'phaser';
import { DISPLAY } from '../data/display';
import type { SceneRect } from '../render/iso';
import { cameraViewRect, clampCenterInRange, computeCameraZoom } from '../utils/math';
import { HARBOR_SCENE_BOUNDS } from '../world/worldGrid';
import type { Point } from '../types';
import { followStep, type FollowConfig } from './cameraFollow';

/**
 * Responsive camera: fits the 576x324 view area (D-P15-16; fractional zoom, 1/16 steps),
 * drag-to-pan limited to a scene-pixel area, and re-clamping on window resize.
 *
 * The area is the part of the world that is drawn: the harbor region today (P13.1). It may
 * start at negative coordinates; the clamp works the same anywhere.
 *
 * Coordinates: `centerOn` / `midPoint` are world units. Drag deltas arrive in
 * canvas pixels and are divided by the zoom to become world units.
 */
export class CameraController {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private zoom = 1;
  /** Where the smooth follow aims, before the clamp (null: not following smoothly). */
  private focus: Point | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private bounds: SceneRect = HARBOR_SCENE_BOUNDS,
  ) {
    this.camera = scene.cameras.main;
    this.applyZoomAndClamp(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  }

  /** The area the camera may show (scene pixels). */
  get limits(): SceneRect {
    return this.bounds;
  }

  /** The scene-pixel rectangle on screen now, up to date even in the frame the camera moved. */
  get view(): SceneRect {
    const c = this.camera;
    return cameraViewRect(c.scrollX, c.scrollY, c.width, c.height, c.zoom);
  }

  /** Current whole-number (or fractional, for tiny windows) zoom. */
  get currentZoom(): number {
    return this.zoom;
  }

  /** Changes the area the camera may show and keeps the view inside it (dev checks, P13.3). */
  setLimits(bounds: SceneRect): void {
    this.bounds = { ...bounds };
    this.handleResize();
  }

  /** Pans by a drag delta measured in canvas pixels. */
  panByCanvasDelta(dxPx: number, dyPx: number): void {
    const center = this.camera.midPoint;
    this.applyZoomAndClamp(center.x - dxPx / this.zoom, center.y - dyPx / this.zoom);
    // A smooth follow resumes from where the player dragged the view, without a jump.
    if (this.focus) this.focus = { x: this.camera.midPoint.x, y: this.camera.midPoint.y };
  }

  /** Recomputes zoom for the current canvas size and keeps the view inside the world. */
  handleResize(): void {
    const center = this.camera.midPoint;
    this.applyZoomAndClamp(center.x, center.y);
  }

  /** Centres the view on a world point, keeping it inside the world. Used to follow the player. */
  focusOn(worldX: number, worldY: number): void {
    this.focus = null;
    this.applyZoomAndClamp(worldX, worldY);
  }

  /**
   * Smooth follow with look-ahead (P13.4: the captain boat). Frame-rate independent; the first
   * call after a hard focus (or `snapFollow`) starts from the target, so the view never sweeps
   * across the map after a teleport or a load.
   */
  follow(target: Point, velocity: Point, deltaMs: number, cfg: FollowConfig): void {
    const from = this.focus ?? target;
    this.focus = followStep(from, target, velocity, deltaMs, cfg);
    this.applyZoomAndClamp(this.focus.x, this.focus.y);
  }

  /** Puts the smooth follow straight on a point (no sweep). */
  snapFollow(target: Point): void {
    this.focus = { ...target };
    this.applyZoomAndClamp(target.x, target.y);
  }

  private applyZoomAndClamp(centerX: number, centerY: number): void {
    const viewPxWidth = this.scene.scale.width;
    const viewPxHeight = this.scene.scale.height;
    this.zoom = computeCameraZoom(viewPxWidth, viewPxHeight, DISPLAY.viewWidth, DISPLAY.viewHeight, DISPLAY.maxZoom);
    this.camera.setZoom(this.zoom);

    const viewWorldWidth = viewPxWidth / this.zoom;
    const viewWorldHeight = viewPxHeight / this.zoom;
    this.camera.centerOn(
      clampCenterInRange(centerX, viewWorldWidth, this.bounds.x, this.bounds.width),
      clampCenterInRange(centerY, viewWorldHeight, this.bounds.y, this.bounds.height),
    );
  }
}
