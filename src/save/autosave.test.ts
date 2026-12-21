import { describe, expect, it, vi } from 'vitest';
import { AutoSaveScheduler, AUTOSAVE } from './AutoSaveScheduler';
import { MemoryStorage } from './LocalSaveAdapter';
import { SaveManager } from './SaveManager';
import { SaveSession } from './SaveSession';
import { capture, newWorld } from './saveTestKit';

describe('AutoSaveScheduler', () => {
  it('debounces important actions to one save per 10 s', () => {
    let now = 0;
    const s = new AutoSaveScheduler(() => now);
    s.request();
    expect(s.due()).toBe(false);
    now = AUTOSAVE.minIntervalMs;
    expect(s.due()).toBe(true);
    s.saved();
    s.request();
    s.request();
    now += 5_000;
    expect(s.due()).toBe(false);
    now += 5_000;
    expect(s.due()).toBe(true);
  });

  it('saves every 60 s without a request, and retries after a failure', () => {
    let now = 0;
    const s = new AutoSaveScheduler(() => now);
    now = AUTOSAVE.periodicMs - 1;
    expect(s.due()).toBe(false);
    now += 1;
    expect(s.due()).toBe(true);
    s.failed();
    expect(s.hasPending).toBe(true);
    now += AUTOSAVE.minIntervalMs;
    expect(s.due()).toBe(true);
  });
});

describe('SaveSession', () => {
  it('writes when due and on flush; a failed capture does not stop the game', () => {
    let now = 0;
    const storage = new MemoryStorage();
    const manager = new SaveManager(storage);
    const world = newWorld();
    const capt = vi.fn(() => capture(world));
    const session = new SaveSession(manager, new AutoSaveScheduler(() => now), capt, () => {});
    session.request();
    session.tick();
    expect(capt).not.toHaveBeenCalled();
    now = AUTOSAVE.minIntervalMs;
    session.tick();
    expect(capt).toHaveBeenCalledTimes(1);
    expect(storage.getItem('last-harbor.save')).not.toBeNull();
    capt.mockImplementationOnce(() => {
      throw new Error('bad state');
    });
    expect(session.flush()).toEqual({ ok: false, reason: 'invalid' });
    expect(session.flush()).toMatchObject({ ok: true });
  });

  it('a blocked manager (newer save on disk) never writes', () => {
    const storage = new MemoryStorage();
    storage.setItem('last-harbor.save', JSON.stringify({ schemaVersion: 99 }));
    const manager = new SaveManager(storage);
    manager.load();
    const capt = vi.fn(() => capture(newWorld()));
    const session = new SaveSession(manager, new AutoSaveScheduler(() => 1e9), capt);
    session.request();
    session.tick();
    expect(session.flush()).toEqual({ ok: false, reason: 'blocked' });
    expect(capt).not.toHaveBeenCalled();
  });
});
