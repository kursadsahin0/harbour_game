import { describe, expect, it } from 'vitest';
import { PALETTE } from '../pixel/palette';
import { buildPlayerFrame, buildPlayerSheet, PLAYER_FRAME_NAMES, PLAYER_H, PLAYER_W } from './player';
import { buildPromptBubble } from './ui';

describe('player sprite', () => {
  it('builds every frame at the fixed frame size, with the anchor on the feet row', () => {
    for (const f of PLAYER_FRAME_NAMES) {
      const g = buildPlayerFrame(f.dir, f.step);
      expect(g.width).toBe(PLAYER_W);
      expect(g.height).toBe(PLAYER_H);
      expect(g.anchorY).toBe(PLAYER_H - 1);
      // Something stands on the feet row, so the sprite has a base to sort by.
      const feetRow = [...Array(g.width).keys()].some((x) => g.get(x, PLAYER_H - 2) !== null);
      expect(feetRow, `${f.name} feet`).toBe(true);
    }
  });

  it('uses only palette materials', () => {
    for (const f of PLAYER_FRAME_NAMES) {
      for (const m of buildPlayerFrame(f.dir, f.step).materials()) {
        expect(PALETTE[m], `${f.name} uses ${m}`).toBeDefined();
      }
    }
  });

  it('gives the two walk steps different leg positions', () => {
    const a = buildPlayerFrame('down', 0);
    const b = buildPlayerFrame('down', 1);
    let differs = 0;
    for (let y = 0; y < PLAYER_H; y++) {
      for (let x = 0; x < PLAYER_W; x++) {
        if (a.get(x, y) !== b.get(x, y)) differs++;
      }
    }
    expect(differs).toBeGreaterThan(0);
  });

  it('packs all frames side by side in the sheet', () => {
    const sheet = buildPlayerSheet();
    expect(sheet.width).toBe(PLAYER_FRAME_NAMES.length * PLAYER_W);
    expect(sheet.height).toBe(PLAYER_H);
  });

  it('draws the interact bubble with an anchor at its tail tip', () => {
    const bubble = buildPromptBubble();
    expect(bubble.anchorY).toBe(bubble.height - 1);
    expect(bubble.materials().has('hullRed')).toBe(true);
  });
});
