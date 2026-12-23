import { deflateSync, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { PLATFORM_TARGETS } from './targets/types';
import { parseColour, renderAppIcon } from './appIcon';
import { crc32, encodePng } from './png';
import { WEB_APP_FILES, WEB_APP_ICONS, webAppManifest, webAppTags } from './webApp';

describe('home-screen web app', () => {
  it('only the local (Netlify) build gets the manifest and the iPhone web-app tags', () => {
    const local = webAppTags('local');
    expect(local).toContain(`<link rel="manifest" href="./${WEB_APP_FILES.manifest}" />`);
    expect(local).toContain('name="apple-mobile-web-app-capable" content="yes"');
    expect(local).toContain('black-translucent');
    expect(local).toContain(`href="./${WEB_APP_FILES.appleIcon}"`);
    for (const t of PLATFORM_TARGETS.filter((x) => x !== 'local')) expect(webAppTags(t)).toBe('');
  });

  it('the manifest opens fullscreen in landscape with relative paths and real icons', () => {
    const m = webAppManifest() as { display: string; orientation: string; start_url: string; icons: Array<{ src: string; sizes: string }> };
    expect(m.display).toBe('fullscreen');
    expect(m.orientation).toBe('landscape');
    expect(m.start_url).toBe('./');
    expect(m.icons.map((i) => i.sizes)).toEqual(['192x192', '512x512']);
    for (const i of m.icons) expect(i.src.startsWith('./')).toBe(true);
  });
});

describe('app icon and PNG', () => {
  it('parses palette colours', () => {
    expect(parseColour('#b8402a')).toEqual({ rgb: 0xb8402a, a: 1 });
    expect(parseColour('rgba(6,32,42,0.45)')).toEqual({ rgb: (6 << 16) | (32 << 8) | 42, a: 0.45 });
    expect(() => parseColour('red')).toThrow();
  });

  it('paints an opaque square with the lighthouse on the sky', () => {
    for (const [, px] of WEB_APP_ICONS) {
      const rgba = renderAppIcon(px);
      expect(rgba.length).toBe(px * px * 4);
      for (let i = 3; i < rgba.length; i += 4) expect(rgba[i]).toBe(255);
      // The middle column differs from the plain sky band at the same height (the tower is there).
      const y = Math.round(px * 0.5);
      const at = (x: number): number => (y * px + x) * 4;
      expect([rgba[at(px / 2)], rgba[at(px / 2) + 1], rgba[at(px / 2) + 2]]).not.toEqual([rgba[at(2)], rgba[at(2) + 1], rgba[at(2) + 2]]);
    }
  });

  it('writes a valid PNG: signature, IHDR, checksummed chunks, pixels back out', () => {
    expect(crc32(new TextEncoder().encode('IEND'))).toBe(0xae426082);
    const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 1, 2, 3, 255]);
    const png = encodePng(2, 2, rgba, (raw) => deflateSync(raw));
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(png.buffer, png.byteOffset);
    expect(new TextDecoder().decode(png.subarray(12, 16))).toBe('IHDR');
    expect(view.getUint32(16)).toBe(2);
    expect(view.getUint32(20)).toBe(2);
    const idatLen = view.getUint32(33);
    expect(new TextDecoder().decode(png.subarray(37, 41))).toBe('IDAT');
    const raw = inflateSync(png.subarray(41, 41 + idatLen));
    expect([...raw]).toEqual([0, ...rgba.subarray(0, 8), 0, ...rgba.subarray(8)]);
    expect(() => encodePng(3, 3, rgba, (r) => r)).toThrow();
  });
});
