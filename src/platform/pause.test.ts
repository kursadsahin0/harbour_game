import { describe, expect, it, vi } from 'vitest';
import { frame, newWorld, playedWorld } from '../save/saveTestKit';
import { PauseController } from './PauseController';
import { bindScenePause, type PausableEngine } from './scenePause';

class FakeEngine implements PausableEngine {
  state = new Map<string, 'running' | 'paused' | 'sleeping'>();
  muted = false;
  steps = new Set<() => void>();
  updates = new Map<string, number>();
  constructor(scenes: Record<string, 'running' | 'paused' | 'sleeping'>) {
    for (const [k, v] of Object.entries(scenes)) this.state.set(k, v);
  }
  runningScenes(): string[] {
    return [...this.state].filter(([, s]) => s === 'running').map(([k]) => k);
  }
  pauseScene(key: string): void {
    if (this.state.get(key) === 'running') this.state.set(key, 'paused');
  }
  resumeScene(key: string): void {
    this.state.set(key, 'running');
  }
  isScenePaused(key: string): boolean {
    return this.state.get(key) === 'paused';
  }
  onStep(fn: () => void): () => void {
    this.steps.add(fn);
    return () => this.steps.delete(fn);
  }
  /** One engine step: pre-step hooks, then update of running scenes. */
  step(): void {
    for (const fn of [...this.steps]) fn();
    for (const k of this.runningScenes()) this.updates.set(k, (this.updates.get(k) ?? 0) + 1);
  }
}

describe('PauseController', () => {
  it('is idempotent and reports only real changes', () => {
    const pause = new PauseController();
    const seen = vi.fn();
    pause.onChange(seen);
    expect(pause.pause('platform')).toBe(true);
    expect(pause.pause('platform')).toBe(false);
    expect(pause.resume('platform')).toBe(true);
    expect(pause.resume('platform')).toBe(false);
    expect(seen.mock.calls).toEqual([[true], [false]]);
  });
});

describe('bindScenePause (fake engine)', () => {
  it('stops every running scene and mutes; resume brings back only those scenes', () => {
    const engine = new FakeEngine({ Harbor: 'running', Ui: 'running', Boot: 'sleeping', Menu: 'paused' });
    const pause = new PauseController();
    bindScenePause(engine, pause);
    pause.pause('platform');
    engine.step();
    engine.step();
    expect(engine.updates.size).toBe(0);
    expect(engine.muted).toBe(true);
    pause.resume('platform');
    expect(engine.state.get('Harbor')).toBe('running');
    expect(engine.state.get('Ui')).toBe('running');
    expect(engine.state.get('Boot')).toBe('sleeping');
    expect(engine.state.get('Menu')).toBe('paused');
    expect(engine.muted).toBe(false);
    engine.step();
    expect(engine.updates.get('Harbor')).toBe(1);
  });

  it('keeps the player\'s own mute after resume', () => {
    const engine = new FakeEngine({ Harbor: 'running' });
    engine.muted = true;
    const pause = new PauseController();
    bindScenePause(engine, pause);
    pause.pause('platform');
    pause.resume('platform');
    expect(engine.muted).toBe(true);
  });

  it('holds a scene that starts during the pause', () => {
    const engine = new FakeEngine({ Harbor: 'running' });
    const pause = new PauseController();
    bindScenePause(engine, pause);
    pause.pause('platform');
    engine.state.set('Ui', 'running');
    engine.step();
    expect(engine.updates.size).toBe(0);
    pause.resume('platform');
    expect(engine.state.get('Ui')).toBe('running');
  });

  it('repeated pause/resume events are safe', () => {
    const engine = new FakeEngine({ Harbor: 'running' });
    engine.muted = true;
    const pause = new PauseController();
    bindScenePause(engine, pause);
    for (let i = 0; i < 3; i++) pause.pause('platform');
    for (let i = 0; i < 3; i++) pause.resume('platform');
    pause.resume('platform');
    expect(engine.state.get('Harbor')).toBe('running');
    expect(engine.muted).toBe(true);
    expect(engine.steps.size).toBe(0);
  });

  it('binds to a game that is already paused', () => {
    const engine = new FakeEngine({ Harbor: 'running' });
    const pause = new PauseController();
    pause.pause('platform');
    bindScenePause(engine, pause);
    expect(engine.state.get('Harbor')).toBe('paused');
  });
});

describe('platform pause on the game world', () => {
  it('time, trips and building do not move while paused; they continue on resume', () => {
    const { world } = playedWorld();
    const pause = new PauseController();
    pause.onChange((p) => (p ? world.worldTime.pause('platform') : world.worldTime.resume('platform')));
    const before = {
      clock: world.clock.now(),
      cycle: world.worldTime.serialize(),
      boats: JSON.stringify(world.boats.snapshot()),
      site: JSON.stringify(world.construction.snapshot()),
    };
    pause.pause('platform');
    pause.pause('platform');
    for (let i = 0; i < 600; i++) {
      world.worldTime.tick(100);
      for (const e of world.expeditions.update()) world.bridge.expedition(e);
      for (const e of world.progress.update()) world.bridge.progress(e);
    }
    expect(world.clock.now()).toBe(before.clock);
    expect(world.worldTime.serialize()).toEqual(before.cycle);
    expect(JSON.stringify(world.boats.snapshot())).toBe(before.boats);
    expect(JSON.stringify(world.construction.snapshot())).toBe(before.site);
    pause.resume('platform');
    world.worldTime.tick(100);
    expect(world.clock.now()).toBe(before.clock + 100);
    for (let i = 0; i < 100; i++) frameTick(world);
    expect(world.construction.site).toBeNull();
  });

  it('the hidden-tab pause and the platform pause do not lift each other', () => {
    const world = newWorld();
    world.worldTime.pause('hidden');
    world.worldTime.pause('platform');
    world.worldTime.resume('platform');
    world.worldTime.tick(100);
    expect(world.clock.now()).toBe(0);
    world.worldTime.resume('hidden');
    world.worldTime.tick(100);
    expect(world.clock.now()).toBe(100);
    frame(world, 0);
  });
});

function frameTick(world: ReturnType<typeof newWorld>): void {
  world.worldTime.tick(100);
  for (const e of world.expeditions.update()) world.bridge.expedition(e);
  for (const e of world.progress.update()) world.bridge.progress(e);
  world.bridge.update();
}
