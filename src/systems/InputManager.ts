import Phaser from 'phaser';
import { interactHitZone, interactButton, isInsideCircle, joystickBase, joystickHitZone, joystickVector } from '../ui/controlLayout';
import { clampLength } from './movement';
import type { Point } from '../types';

/** True when the device has touch input. Desktop never shows the touch controls. */
export function hasTouchInput(): boolean {
  return typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
}

/**
 * Reads every input source and turns it into a few intents: a movement direction, an
 * "interact" press, a "held" state for casting, and a tap count for hooking. Keyboard
 * (arrows, WASD, E) and touch (joystick, button, screen taps) feed the same intents, so
 * game code never reads devices directly.
 *
 * Touch zones are claimed here, so a finger on the joystick or button never also pans
 * the camera. `ownsPointer` lets the camera ignore those pointers. A press on the
 * joystick is not a tap; any other press, including the button, is.
 */
export class InputManager {
  private readonly keys: {
    readonly up: Phaser.Input.Keyboard.Key;
    readonly down: Phaser.Input.Keyboard.Key;
    readonly left: Phaser.Input.Keyboard.Key;
    readonly right: Phaser.Input.Keyboard.Key;
    readonly w: Phaser.Input.Keyboard.Key;
    readonly a: Phaser.Input.Keyboard.Key;
    readonly s: Phaser.Input.Keyboard.Key;
    readonly d: Phaser.Input.Keyboard.Key;
    readonly interact: Phaser.Input.Keyboard.Key;
  } | null;
  private joystickPointer: number | null = null;
  private joystickVec: Point = { x: 0, y: 0 };
  private interactPointer: number | null = null;
  private interactQueued = false;
  private taps = 0;
  private readonly touchEnabled: boolean;
  /** While a full-screen view (the depot) is open, the joystick and button are off. */
  private suspended = false;

  constructor(private readonly scene: Phaser.Scene) {
    const kb = scene.input.keyboard;
    this.keys = kb
      ? {
          up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
          down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
          left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
          right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
          w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
          a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
          s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
          d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
          interact: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
        }
      : null;
    // Stop arrow keys from scrolling the page while the game runs.
    kb?.addCapture([
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
    ]);

    this.touchEnabled = hasTouchInput();
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
  }

  get isTouchEnabled(): boolean {
    return this.touchEnabled;
  }

  /** Current joystick direction, for drawing the knob. Zero when the joystick is idle. */
  get joystick(): Point {
    return this.joystickVec;
  }

  get joystickActive(): boolean {
    return this.joystickPointer !== null;
  }

  /** Combined movement direction (keyboard + joystick), length at most 1, screen space. */
  get moveVector(): Point {
    const kb = this.keyboardVector();
    return clampLength({ x: kb.x + this.joystickVec.x, y: kb.y + this.joystickVec.y });
  }

  /** True once per press of E or the interact button. Reading it clears the press. */
  consumeInteract(): boolean {
    const keyPressed = this.keys ? Phaser.Input.Keyboard.JustDown(this.keys.interact) : false;
    const pressed = this.interactQueued || keyPressed;
    this.interactQueued = false;
    return pressed;
  }

  /** True while E or the interact button is held down. Casting uses this. */
  interactHeld(): boolean {
    return this.interactPointer !== null || (this.keys?.interact.isDown ?? false);
  }

  /** True if any press has happened since the last call. Counts screen taps and the button, not the joystick. */
  consumeTap(): boolean {
    const had = this.taps > 0;
    this.taps = 0;
    return had;
  }

  /**
   * Turns the touch joystick and button off (or back on). Off while the depot screen is
   * open, so a tap on a card never moves the player. Held pointers are released.
   */
  setSuspended(on: boolean): void {
    if (on === this.suspended) {
      return;
    }
    this.suspended = on;
    if (on) {
      this.joystickPointer = null;
      this.joystickVec = { x: 0, y: 0 };
      this.interactPointer = null;
      this.interactQueued = false;
    }
  }

  get isSuspended(): boolean {
    return this.suspended;
  }

  /** True when a screen point is on a touch control, so the camera must ignore it. */
  isControlPoint(p: Point): boolean {
    if (!this.touchEnabled || this.suspended) {
      return false;
    }
    const { width, height } = this.scene.scale;
    return isInsideCircle(p, joystickHitZone(width, height)) || isInsideCircle(p, interactHitZone(width, height));
  }

  /** True when this pointer started on a touch control and still belongs to it. */
  ownsPointer(pointerId: number): boolean {
    return pointerId === this.joystickPointer || pointerId === this.interactPointer;
  }

  private keyboardVector(): Point {
    if (!this.keys) {
      return { x: 0, y: 0 };
    }
    const left = this.keys.left.isDown || this.keys.a.isDown;
    const right = this.keys.right.isDown || this.keys.d.isDown;
    const up = this.keys.up.isDown || this.keys.w.isDown;
    const down = this.keys.down.isDown || this.keys.s.isDown;
    return clampLength({ x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) });
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    let onJoystick = false;
    if (this.touchEnabled && !this.suspended) {
      const { width, height } = this.scene.scale;
      const p = { x: pointer.x, y: pointer.y };
      if (this.joystickPointer === null && isInsideCircle(p, joystickHitZone(width, height))) {
        this.joystickPointer = pointer.id;
        this.joystickVec = joystickVector(p, joystickBase(width, height));
        onJoystick = true;
      } else if (this.interactPointer === null && isInsideCircle(p, interactHitZone(width, height))) {
        this.interactPointer = pointer.id;
        this.interactQueued = true;
      }
    }
    if (!onJoystick) {
      this.taps++;
    }
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.joystickPointer) {
      return;
    }
    const { width, height } = this.scene.scale;
    this.joystickVec = joystickVector({ x: pointer.x, y: pointer.y }, joystickBase(width, height));
  }

  private onUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.id === this.joystickPointer) {
      this.joystickPointer = null;
      this.joystickVec = { x: 0, y: 0 };
    }
    if (pointer.id === this.interactPointer) {
      this.interactPointer = null;
    }
  }

  /** Screen position of the interact button, for drawing it. */
  buttonCentre(): Point {
    const { width, height } = this.scene.scale;
    const b = interactButton(width, height);
    return { x: b.x, y: b.y };
  }
}
