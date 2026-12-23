import { describe, expect, it, vi } from 'vitest';
import { Fullscreen, fullscreenAllowed, type FullscreenDocument, type FullscreenEnv } from './fullscreen';
import type { PlatformTarget } from '../platform/targets/types';

function fakeDoc(opts: { enabled?: boolean; webkitOnly?: boolean } = {}) {
  const listeners = new Map<string, Set<() => void>>();
  const emit = (type: string): void => listeners.get(type)?.forEach((fn) => fn());
  const doc = {
    fullscreenEnabled: opts.webkitOnly ? undefined : (opts.enabled ?? true),
    webkitFullscreenEnabled: opts.webkitOnly ? (opts.enabled ?? true) : undefined,
    fullscreenElement: null as Element | null,
    documentElement: {} as FullscreenDocument['documentElement'],
    exitFullscreen: vi.fn(async () => {
      doc.fullscreenElement = null;
      emit('fullscreenchange');
    }),
    addEventListener: (type: string, fn: () => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => listeners.get(type)?.delete(fn),
  };
  const request = vi.fn(async () => {
    doc.fullscreenElement = {} as Element;
    emit('fullscreenchange');
  });
  if (opts.webkitOnly) {
    doc.documentElement.webkitRequestFullscreen = vi.fn(() => {
      doc.fullscreenElement = {} as Element;
    });
  } else {
    doc.documentElement.requestFullscreen = request;
  }
  return { doc, request, emit };
}

function make(over: Partial<FullscreenEnv> & { doc: FullscreenDocument }): Fullscreen {
  return new Fullscreen({ target: 'local' as PlatformTarget, coarsePointer: () => true, landscape: true, ...over });
}

describe('fullscreen', () => {
  it('is not offered on CrazyGames (the portal has its own button)', () => {
    expect(fullscreenAllowed('crazygames')).toBe(false);
    for (const t of ['local', 'gamepix', 'gamedistribution', 'poki'] as const) expect(fullscreenAllowed(t)).toBe(true);
    const { doc } = fakeDoc();
    expect(make({ doc, target: 'crazygames' }).available).toBe(false);
  });

  it('is unavailable when the browser or the iframe does not allow it (iPhone Safari)', () => {
    expect(make({ doc: fakeDoc({ enabled: false }).doc }).available).toBe(false);
    expect(make({ doc: fakeDoc().doc }).available).toBe(true);
    expect(make({ doc: fakeDoc({ webkitOnly: true }).doc }).available).toBe(true);
  });

  it('toggles in and out and reports changes', async () => {
    const { doc, request } = fakeDoc();
    const fs = make({ doc });
    const changed = vi.fn();
    const off = fs.onChange(changed);
    fs.toggle();
    await Promise.resolve();
    expect(request).toHaveBeenCalledWith({ navigationUI: 'hide' });
    expect(fs.active).toBe(true);
    fs.toggle();
    await Promise.resolve();
    expect(fs.active).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
    off();
    fs.toggle();
    await Promise.resolve();
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('enters by itself on the start tap only on touch devices, and only once', async () => {
    const desk = fakeDoc();
    make({ doc: desk.doc, coarsePointer: () => false }).enterOnStart();
    expect(desk.request).not.toHaveBeenCalled();

    const phone = fakeDoc();
    const fs = make({ doc: phone.doc });
    fs.enterOnStart();
    await Promise.resolve();
    expect(phone.request).toHaveBeenCalledTimes(1);
    fs.exit();
    await Promise.resolve();
    fs.enterOnStart();
    expect(phone.request).toHaveBeenCalledTimes(1);
  });

  it('locks landscape in fullscreen for landscape-only builds and ignores a refusal', async () => {
    const { doc } = fakeDoc();
    const lock = vi.fn(async () => {
      throw new Error('NotSupportedError');
    });
    make({ doc, orientation: { lock } }).enter();
    await new Promise((r) => setTimeout(r, 0));
    expect(lock).toHaveBeenCalledWith('landscape');

    const other = fakeDoc();
    const lock2 = vi.fn(async () => {});
    make({ doc: other.doc, landscape: false, orientation: { lock: lock2 } }).enter();
    await new Promise((r) => setTimeout(r, 0));
    expect(lock2).not.toHaveBeenCalled();
  });

  it('a refused request is logged, not thrown', async () => {
    const { doc } = fakeDoc();
    doc.documentElement.requestFullscreen = vi.fn(async () => {
      throw new Error('denied');
    });
    const log = vi.fn();
    make({ doc, log }).enter();
    await new Promise((r) => setTimeout(r, 0));
    expect(log).toHaveBeenCalledWith('fullscreen refused', expect.any(Error));
  });

  it('on iPhone Safari (no fullscreen) the local build offers the home-screen tip instead', () => {
    const iphone = fakeDoc({ enabled: false }).doc;
    expect(make({ doc: iphone, standalone: false }).homeScreenTip).toBe(true);
    expect(make({ doc: iphone, standalone: false }).offered).toBe(true);
    // Already opened from the home screen, or a portal build (no web app there), or not iOS.
    expect(make({ doc: iphone, standalone: true }).offered).toBe(false);
    expect(make({ doc: iphone, standalone: false, target: 'poki' }).offered).toBe(false);
    expect(make({ doc: iphone }).offered).toBe(false);
    // iPad Safari has real fullscreen: no tip.
    expect(make({ doc: fakeDoc().doc, standalone: false }).homeScreenTip).toBe(false);
  });
});
