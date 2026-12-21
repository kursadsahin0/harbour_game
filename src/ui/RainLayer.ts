import Phaser from 'phaser';
import { RAIN_EFFECT } from '../data/weather';

const DROP_KEY = 'p10-raindrop';

/**
 * Rain over the screen (GDD 21.2): one particle emitter in the UI scene, under the HUD and the
 * vignette. It runs only on rainy days; the low setting (touch devices) halves the drops
 * (GDD 17 §29.5). Particles are pooled by Phaser, so no objects are created per frame.
 */
export class RainLayer {
  private readonly emitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private raining = false;
  private low: boolean;

  constructor(scene: Phaser.Scene, low: boolean) {
    this.low = low;
    ensureDropTexture(scene);
    this.emitter = scene.add
      .particles(0, -12, DROP_KEY, {
        x: { min: -40, max: scene.scale.width + 40 },
        speedY: { min: 420, max: 520 },
        speedX: { min: -70, max: -50 },
        rotate: 8,
        lifespan: RAIN_EFFECT.lifespanMs + 300,
        alpha: { start: 0.55, end: 0.25 },
        frequency: this.frequency(),
        quantity: 1,
        emitting: false,
      })
      .setDepth(50);
    this.onResize(scene.scale.gameSize);
    scene.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this));
  }

  get isRaining(): boolean {
    return this.raining;
  }

  set(raining: boolean, low: boolean): void {
    if (low !== this.low) {
      this.low = low;
      this.emitter.setFrequency(this.frequency(), 1);
    }
    if (raining === this.raining) return;
    this.raining = raining;
    if (raining) this.emitter.start();
    else this.emitter.stop();
  }

  private frequency(): number {
    return 1000 / (this.low ? RAIN_EFFECT.dropsPerSecond.low : RAIN_EFFECT.dropsPerSecond.high);
  }

  private onResize(size: Phaser.Structs.Size): void {
    this.emitter.updateConfig({ x: { min: -40, max: size.width + 40 } });
    // Drops must reach the bottom of a tall screen.
    this.emitter.updateConfig({ lifespan: Math.max(RAIN_EFFECT.lifespanMs, (size.height / 470) * 1000 + 100) });
  }
}

function ensureDropTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(DROP_KEY)) return;
  const canvas = scene.textures.createCanvas(DROP_KEY, 2, 9);
  if (!canvas) return;
  const ctx = canvas.getContext();
  ctx.fillStyle = 'rgba(190,220,245,0.9)';
  ctx.fillRect(0, 0, 1, 9);
  ctx.fillStyle = 'rgba(150,190,225,0.6)';
  ctx.fillRect(1, 2, 1, 7);
  canvas.refresh();
}
