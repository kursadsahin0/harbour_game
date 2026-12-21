import Phaser from 'phaser';
import { INK } from './uiTheme';
import type { WeatherDef, WeatherId } from '../data/weather';
import type { WorldTime } from '../systems/WorldTime';
import { CLOCK_HUD, clockHudLayout, clockLabel } from './clockText';

const FONT = '"Trebuchet MS", system-ui, sans-serif';

/**
 * Day, clock and weather pill at the top of the HUD (P10). Not a control (no touch target).
 * It redraws only when the shown text, the late-hour colour or its place changes, never every frame.
 * From 21:00 the clock turns orange: no new trips (GDD 05 §7.9).
 */
export class ClockHud {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly icon: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private drawnKey = '';

  constructor(scene: Phaser.Scene) {
    this.bg = scene.add.graphics().setDepth(100);
    this.icon = scene.add.graphics().setDepth(101);
    // No plate behind the clock (user request): light outlined text, like the tutorial hint.
    this.text = scene.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '13px', color: INK.onWood, fontStyle: 'bold', stroke: '#1b130c', strokeThickness: 3 })
      .setShadow(0, 1, '#000000', 2, true, true)
      .setOrigin(0, 0.5)
      .setDepth(101);
  }

  /** Shown text, for checks. */
  get label(): string {
    return this.text.text;
  }

  /** Returns the bottom of the pill when it sits in the row under the quest tracker, else null. */
  update(time: WorldTime, weather: WeatherDef, leftEdge: number, rightEdge: number, below?: { x: number; y: number }): number | null {
    const clock = time.clockText;
    const full = clockLabel(time.day, clock, weather, false);
    const short = clockLabel(time.day, clock, weather, true);
    const layout = clockHudLayout(leftEdge, rightEdge, full, short, below);
    const bottom = layout.below ? layout.y + CLOCK_HUD.height : null;
    const late = !time.canLaunchTrips;
    const key = `${layout.compact ? short : full}|${late}|${layout.x}|${layout.y}|${layout.w}|${weather.id}`;
    if (key === this.drawnKey) return bottom;
    this.drawnKey = key;

    const { x, y } = layout;
    const h = CLOCK_HUD.height;
    // No plate any more (user request); the layout keeps the same box so nothing else moves.
    this.bg.clear();
    drawWeatherIcon(this.icon.clear(), weather.id, x + CLOCK_HUD.padX, y + (h - CLOCK_HUD.icon) / 2);
    this.text
      .setText(layout.compact ? short : full)
      // Light colours: the text now sits on the map with a dark outline, not on parchment.
      .setColor(late ? '#ff9b80' : INK.onWood)
      .setPosition(x + CLOCK_HUD.padX * 2 + CLOCK_HUD.icon, y + h / 2);
    return bottom;
  }
}

/** 16 × 16 pixel icons: sun, cloud, cloud with rain. */
function drawWeatherIcon(g: Phaser.GameObjects.Graphics, id: WeatherId, x: number, y: number): void {
  if (id === 'clear') {
    g.fillStyle(0xf2c94c, 1).fillRect(x + 5, y + 5, 6, 6);
    g.fillRect(x + 7, y + 1, 2, 2).fillRect(x + 7, y + 13, 2, 2).fillRect(x + 1, y + 7, 2, 2).fillRect(x + 13, y + 7, 2, 2);
    g.fillRect(x + 3, y + 3, 1, 1).fillRect(x + 12, y + 3, 1, 1).fillRect(x + 3, y + 12, 1, 1).fillRect(x + 12, y + 12, 1, 1);
    return;
  }
  const cloud = id === 'rain' ? 0x9fb0c4 : 0xd8e0ea;
  g.fillStyle(cloud, 1).fillRect(x + 2, y + 6, 12, 4).fillRect(x + 4, y + 4, 5, 2).fillRect(x + 8, y + 3, 4, 3);
  if (id === 'rain') {
    g.fillStyle(0x6fc3ff, 1).fillRect(x + 4, y + 11, 1, 3).fillRect(x + 8, y + 12, 1, 3).fillRect(x + 12, y + 11, 1, 3);
  }
}
