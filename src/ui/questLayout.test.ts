import { describe, expect, it } from 'vitest';
import { STORY_QUESTS } from '../data/quests';
import type { BoardOrder } from '../systems/OrderBoardSystem';
import { interactHitZone, joystickHitZone, type Circle } from './controlLayout';
import type { Rect } from './depotLayout';
import { ORDER_CARD_MIN_W, orderBoardLayout, QUEST_PANEL_MIN_COL, questPanelLayout, tobiasLayout, trackerLayout } from './questLayout';
import { dailyRow, objectiveLine, orderCard, rewardText, tobiasScreen, trackerLines } from './questText';

const SCREENS: Array<[number, number]> = [
  [568, 320],
  [667, 375],
  [844, 390],
  [1024, 768],
  [1280, 720],
];

const inside = (r: Rect, o: Rect): boolean => r.x >= o.x && r.y >= o.y && r.x + r.w <= o.x + o.w && r.y + r.h <= o.y + o.h;
const apart = (a: Rect, b: Rect): boolean => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
const hits = (r: Rect, c: Circle): boolean => {
  const nx = Math.max(r.x, Math.min(c.x, r.x + r.w));
  const ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
  return Math.hypot(nx - c.x, ny - c.y) < c.radius;
};
const big = (r: Rect): boolean => r.w >= 44 && r.h >= 44;

describe('quest screens fit phones and desktop', () => {
  for (const [w, h] of SCREENS) {
    it(`${w}×${h}`, () => {
      const screen = { x: 0, y: 0, w, h };
      const t = tobiasLayout(w, h);
      expect(inside(t.panel, screen)).toBe(true);
      for (const b of [t.close, t.button]) {
        expect(big(b)).toBe(true);
        expect(inside(b, t.panel)).toBe(true);
      }
      expect(apart(t.close, t.button)).toBe(true);
      for (const o of t.objectives) expect(inside(o, t.panel)).toBe(true);
      expect(t.unlock.y + 16).toBeLessThanOrEqual(t.button.y);

      const q = questPanelLayout(w, h);
      expect(inside(q.panel, screen)).toBe(true);
      expect(inside(q.story, q.panel)).toBe(true);
      for (const b of [q.close, q.bonus, ...q.dailyButtons]) {
        expect(big(b)).toBe(true);
        expect(inside(b, q.panel)).toBe(true);
      }
      q.dailyRows.forEach((r, i) => {
        expect(inside(q.dailyButtons[i], r)).toBe(true);
        expect(apart(r, q.story)).toBe(true);
      });

      const o = orderBoardLayout(w, h);
      expect(inside(o.panel, screen)).toBe(true);
      o.cards.forEach((c, i) => {
        expect(inside(c, o.panel)).toBe(true);
        expect(inside(o.buttons[i], c)).toBe(true);
        expect(big(o.buttons[i])).toBe(true);
        expect(apart(c, o.close)).toBe(true);
      });
      expect(o.status.y).toBeLessThan(o.panel.y + o.panel.h);

      // The HUD tracker stays clear of the joystick and the interact button.
      for (const expanded of [true, false]) {
        const tr = trackerLayout(10, expanded, w);
        expect(big(tr.toggle)).toBe(true);
        expect(tr.box.h).toBeGreaterThanOrEqual(44);
        for (const r of [tr.box, tr.toggle]) {
          expect(hits(r, joystickHitZone(w, h))).toBe(false);
          expect(hits(r, interactHitZone(w, h))).toBe(false);
        }
      }
    });
  }
});

describe('quest panel on phones in portrait (P13.8)', () => {
  const PORTRAIT: Array<[number, number]> = [
    [360, 640],
    [375, 667],
    [375, 812],
    [390, 844],
    [414, 896],
  ];
  // The view leaves a daily row's text this much room left of the claim button.
  const textRoom = (q: ReturnType<typeof questPanelLayout>, i: number): number => q.dailyButtons[i].x - q.dailyRows[i].x - 12;

  for (const [w, h] of PORTRAIT) {
    it(`${w}×${h}: stacks the story above the dailies, nothing overlaps, every text has room`, () => {
      const q = questPanelLayout(w, h);
      expect(inside(q.panel, { x: 0, y: 0, w, h })).toBe(true);
      expect(inside(q.story, q.panel)).toBe(true);
      expect(q.story.y + q.story.h).toBeLessThanOrEqual(q.dailyRows[0].y);
      for (const b of [q.close, q.bonus, ...q.dailyButtons]) {
        expect(big(b)).toBe(true);
        expect(inside(b, q.panel)).toBe(true);
      }
      q.dailyRows.forEach((r, i) => {
        expect(inside(r, q.panel)).toBe(true);
        expect(inside(q.dailyButtons[i], r)).toBe(true);
        expect(apart(r, q.story)).toBe(true);
        expect(apart(r, q.bonus)).toBe(true);
        expect(textRoom(q, i)).toBeGreaterThanOrEqual(160);
      });
      expect(apart(q.close, q.story)).toBe(true);
      expect(q.footer.y + 14).toBeLessThanOrEqual(q.panel.y + q.panel.h);
    });
  }

  it('landscape and desktop keep the two-column panel unchanged', () => {
    for (const [w, h] of SCREENS) {
      const q = questPanelLayout(w, h);
      expect(q.story.y).toBe(q.dailyRows[0].y);
      expect(q.dailyRows[0].x).toBeGreaterThan(q.story.x + q.story.w);
      expect(q.story.w).toBeGreaterThanOrEqual(QUEST_PANEL_MIN_COL);
      q.dailyRows.forEach((_, i) => expect(textRoom(q, i)).toBeGreaterThanOrEqual(120));
    }
    // Pinned to the pre-P13.8 formula: the two-column panel is the same rectangle as before.
    const before: Record<string, { panel: Rect; story: Rect; row0: { x: number; y: number }; bonusY: number; footerY: number }> = {
      '568x320': { panel: { x: 13, y: 14, w: 542.4, h: 292 }, story: { x: 25, y: 64, w: 253, h: 206 }, row0: { x: 290, y: 64 }, bonusY: 226, footerY: 276 },
      '667x375': { panel: { x: 15, y: 42, w: 637, h: 292 }, story: { x: 27, y: 92, w: 300, h: 206 }, row0: { x: 339, y: 92 }, bonusY: 254, footerY: 304 },
      '844x390': { panel: { x: 82, y: 49, w: 680, h: 292 }, story: { x: 94, y: 99, w: 322, h: 206 }, row0: { x: 428, y: 99 }, bonusY: 261, footerY: 311 },
      '1024x768': { panel: { x: 172, y: 238, w: 680, h: 292 }, story: { x: 184, y: 288, w: 322, h: 206 }, row0: { x: 518, y: 288 }, bonusY: 450, footerY: 500 },
      '1280x720': { panel: { x: 300, y: 214, w: 680, h: 292 }, story: { x: 312, y: 264, w: 322, h: 206 }, row0: { x: 646, y: 264 }, bonusY: 426, footerY: 476 },
    };
    for (const [w, h] of SCREENS) {
      const q = questPanelLayout(w, h);
      const b = before[`${w}x${h}`];
      expect(q.panel).toEqual(b.panel);
      expect(q.story).toEqual(b.story);
      expect({ x: q.dailyRows[0].x, y: q.dailyRows[0].y }).toEqual(b.row0);
      expect(q.bonus.y).toBe(b.bonusY);
      expect(q.footer.y).toBe(b.footerY);
    }
  });
});

describe('order board on phones in portrait (P13.8)', () => {
  for (const [w, h] of [
    [360, 640],
    [375, 667],
    [375, 812],
    [390, 844],
    [414, 896],
  ] as Array<[number, number]>) {
    it(`${w}×${h}: stacks the cards full width, nothing overlaps`, () => {
      const o = orderBoardLayout(w, h);
      expect(inside(o.panel, { x: 0, y: 0, w, h })).toBe(true);
      o.cards.forEach((c, i) => {
        expect(inside(c, o.panel)).toBe(true);
        expect(c.w).toBeGreaterThanOrEqual(ORDER_CARD_MIN_W);
        expect(inside(o.buttons[i], c)).toBe(true);
        expect(big(o.buttons[i])).toBe(true);
        expect(apart(c, o.close)).toBe(true);
        o.cards.forEach((d, j) => j !== i && expect(apart(c, d)).toBe(true));
      });
      const last = o.cards[o.cards.length - 1];
      expect(o.history.y).toBeGreaterThanOrEqual(last.y + last.h);
      expect(o.status.y).toBeLessThanOrEqual(o.panel.y + o.panel.h);
      expect(o.history.y + 30).toBeLessThanOrEqual(o.status.y);
    });
  }

  it('landscape and desktop keep the row of cards unchanged (pinned to the pre-P13.8 formula)', () => {
    const before: Record<string, { panel: Rect; card0: { x: number; y: number; w: number }; historyY: number; statusY: number }> = {
      '568x320': { panel: { x: 13, y: 24, w: 542.4, h: 272 }, card0: { x: 25, y: 74, w: 168 }, historyY: 234, statusY: 280 },
      '667x375': { panel: { x: 15, y: 52, w: 637, h: 272 }, card0: { x: 27, y: 102, w: 200 }, historyY: 262, statusY: 308 },
      '844x390': { panel: { x: 72, y: 59, w: 700, h: 272 }, card0: { x: 84, y: 109, w: 221 }, historyY: 269, statusY: 315 },
      '1024x768': { panel: { x: 162, y: 248, w: 700, h: 272 }, card0: { x: 174, y: 298, w: 221 }, historyY: 458, statusY: 504 },
      '1280x720': { panel: { x: 290, y: 224, w: 700, h: 272 }, card0: { x: 302, y: 274, w: 221 }, historyY: 434, statusY: 480 },
    };
    for (const [w, h] of SCREENS) {
      const o = orderBoardLayout(w, h);
      const b = before[`${w}x${h}`];
      expect(o.panel).toEqual(b.panel);
      expect({ x: o.cards[0].x, y: o.cards[0].y, w: o.cards[0].w }).toEqual(b.card0);
      expect(o.cards[1].y).toBe(o.cards[0].y);
      expect(o.history.y).toBe(b.historyY);
      expect(o.status.y).toBe(b.statusY);
    }
  });
});

describe('quest texts', () => {
  it('reads rewards and objectives', () => {
    expect(rewardText({ coins: 30, stars: 10 })).toBe('30 ₵ · 10 ★');
    expect(rewardText({ coins: 0, stars: 300 })).toBe('300 ★');
    expect(rewardText({ coins: 1050, stars: 0 })).toBe('1.050 ₵');
    expect(objectiveLine(STORY_QUESTS[0].objectives[0], 3)).toEqual({ text: 'Oltayla balık tut', count: '3/5', fraction: 0.6, done: false });
    expect(objectiveLine(STORY_QUESTS[7].objectives[0], 3).count).toBe('Sv.3/3');
    expect(objectiveLine(STORY_QUESTS[6].objectives[0], 1).count).toBe('✓');
  });

  it("gives Tobias's offer, wait, hand-in and end lines", () => {
    const def = STORY_QUESTS[0];
    expect(tobiasScreen({ def, status: 'available', progress: [0], lockReason: null })).toMatchObject({ action: 'accept', button: 'Görevi al', speech: def.offerTr });
    expect(tobiasScreen({ def, status: 'in-progress', progress: [2], lockReason: null }).action).toBe('close');
    expect(tobiasScreen({ def, status: 'completed', progress: [5], lockReason: null })).toMatchObject({ action: 'claim', button: 'Ödülü al · 30 ₵ · 10 ★', speech: def.doneTr });
    expect(tobiasScreen(null).action).toBe('close');
  });

  it('shows the depot directions until the depot stands', () => {
    const def = STORY_QUESTS.find((q) => q.id === 'need-depot')!;
    const howTo = (status: 'locked' | 'available' | 'in-progress' | 'completed') =>
      tobiasScreen({ def, status, progress: [status === 'completed' ? 1 : 0], lockReason: null }).howTo;
    expect(howTo('available')).toContain('Yer seç');
    expect(howTo('in-progress')).toContain('800 ₵, 10 sn');
    expect(howTo('locked')).toBeNull();
    expect(howTo('completed')).toBeNull();
    // The directions use the second objective row, so such a quest may have only one objective.
    for (const q of STORY_QUESTS) if (q.howToTr) expect(q.objectives).toHaveLength(1);
  });

  it('tracks the story and the dailies on the HUD', () => {
    const def = STORY_QUESTS[0];
    expect(trackerLines({ def, status: 'in-progress', progress: [2], lockReason: null }, []).story).toBe('İlk Av · 2/5');
    expect(trackerLines({ def, status: 'completed', progress: [5], lockReason: null }, []).story).toContain("Tobias'a dön");
    const daily = { def: { id: 'rod-15', tier: 'easy' as const, objective: { kind: 'catch' as const, amount: 15, labelTr: 'Oltayla 15 balık tut' } }, tier: 'easy' as const, reward: { coins: 30, stars: 10 } };
    const rows = [
      { ...daily, status: 'completed' as const, progress: 15 },
      { ...daily, status: 'in-progress' as const, progress: 3 },
    ];
    expect(trackerLines(null, rows).daily).toBe('Günlük 1/2 · 1 Topla');
    expect(dailyRow(rows[0])).toMatchObject({ button: 'Topla', canClaim: true, count: '15/15', tier: 'Kolay' });
    expect(dailyRow(rows[1])).toMatchObject({ button: '20%', canClaim: false });
  });

  it('shows what an order needs against the depot', () => {
    const order: BoardOrder = {
      id: 'o',
      merchant: 'Köy Lokantası',
      lines: [{ speciesId: 'sardine', quantity: 60 }],
      premium: 1.2,
      daysLeft: 3,
      status: 'open',
      createdDay: 1,
      expiresDay: 4,
      reward: 288,
      deliveredDay: null,
    };
    const short = orderCard(order, { ok: false, reason: 'not-enough-fish', coins: 288, stars: 58, missing: [] }, () => 59, false);
    expect(short).toMatchObject({ canDeliver: false, button: 'Balık eksik', days: '3 gün kaldı', reward: '288 ₵ · ~58 ★ · ×1,20' });
    expect(short.lines).toEqual([{ speciesId: 'sardine', text: '60 Sardalya · depo 59', enough: false }]);
    const ready = orderCard(order, { ok: true, reason: null, coins: 288, stars: 58, missing: [] }, () => 60, false);
    expect(ready.button).toBe('Teslim et');
    expect(orderCard(order, { ok: true, reason: null, coins: 288, stars: 58, missing: [] }, () => 60, true).button).toBe('Onayla · 288 ₵');
  });
});
