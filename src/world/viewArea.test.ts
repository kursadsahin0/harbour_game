import { describe, expect, it } from 'vitest';
import { effectsArea, sameRect } from './viewArea';
import { clipRect, cropInTexels } from './groundClip';
import { HARBOR_SCENE_BOUNDS, WORLD_SCENE_BOUNDS } from './worldGrid';

describe('effectsArea (P13.2)', () => {
  it('is the whole harbor for every view the harbor camera can have, as before P13.2', () => {
    // Integer zoom keeps the view at least 640 x 360 scene pixels. The camera keeps a smaller
    // view inside the harbor and centres a larger one on it (CameraController).
    const positions = (view: number, size: number): number[] => {
      if (view >= size) return [(size - view) / 2];
      const out: number[] = [];
      for (let p = 0; p < size - view; p += 23) out.push(p);
      return [...out, size - view];
    };
    for (const [w, h] of [[640, 360], [853, 480], [1024, 768], [1280, 720], [2000, 1200]] as const) {
      for (const x of positions(w, 1056)) {
        for (const y of positions(h, 576)) {
          expect(effectsArea({ x, y, width: w, height: h }, HARBOR_SCENE_BOUNDS)).toEqual(HARBOR_SCENE_BOUNDS);
        }
      }
    }
  });

  it('follows the view in a world larger than the view, instead of covering the world', () => {
    const view = { x: 2000, y: 1000, width: 640, height: 360 };
    const a = effectsArea(view, WORLD_SCENE_BOUNDS);
    expect(a).toEqual({ x: 1360, y: 640, width: 1920, height: 1080 });
    expect(a.width * a.height).toBeLessThan(WORLD_SCENE_BOUNDS.width * WORLD_SCENE_BOUNDS.height / 10);
  });

  it('works at negative scene coordinates and stays inside the camera limits', () => {
    const a = effectsArea({ x: -3600, y: -1020, width: 640, height: 360 }, WORLD_SCENE_BOUNDS);
    expect(a.x).toBe(WORLD_SCENE_BOUNDS.x);
    expect(a.y).toBe(WORLD_SCENE_BOUNDS.y);
    expect(a.width).toBe(-3600 + 1280 - WORLD_SCENE_BOUNDS.x);
  });

  it('compares rectangles by value', () => {
    expect(sameRect({ x: 1, y: 2, width: 3, height: 4 }, { x: 1, y: 2, width: 3, height: 4 })).toBe(true);
    expect(sameRect({ x: 1, y: 2, width: 3, height: 4 }, { x: 1, y: 2, width: 3, height: 5 })).toBe(false);
  });
});

describe('ground clipping', () => {
  it('overlaps rectangles, or gives null when they do not meet', () => {
    expect(clipRect({ x: -10, y: -10, width: 30, height: 20 }, { x: 0, y: 0, width: 100, height: 100 })).toEqual({ x: 0, y: 0, width: 20, height: 10 });
    expect(clipRect({ x: 200, y: 0, width: 10, height: 10 }, { x: 0, y: 0, width: 100, height: 100 })).toBeNull();
  });

  it('crops an image drawn at scale 2 to the camera limits in whole texels', () => {
    const limits = HARBOR_SCENE_BOUNDS;
    // The sea copy at the origin is 1344 x 2016 px: crop to 1056 x 576 px = 528 x 288 texels.
    expect(cropInTexels({ x: 0, y: 0, width: 1344, height: 2016 }, limits, 2)).toEqual({ x: 0, y: 0, width: 528, height: 288 });
    // A copy up-left of the harbor keeps its bottom-right corner.
    expect(cropInTexels({ x: -1344, y: -2016, width: 1344, height: 2016 }, { x: -100, y: -50, width: 300, height: 300 }, 2)).toEqual({ x: 622, y: 983, width: 50, height: 25 });
    // Inside: no crop. Outside: an empty crop.
    expect(cropInTexels({ x: 10, y: 10, width: 100, height: 100 }, limits, 2)).toBeNull();
    expect(cropInTexels({ x: 5000, y: 10, width: 100, height: 100 }, limits, 2)).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
});
