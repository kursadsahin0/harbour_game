import Phaser from 'phaser';
import { ROD_TIP, type RodKind } from '../assets/sprites/fishing';
import { originOf, TEXTURE_KEYS } from '../assets/textures';
import type { PlayerController } from '../entities/PlayerController';
import { ALL_SPECIES, BAMBOO_ROD, FISHING_TIMING, RARITY_LABEL_TR, type RodDef } from '../data/fishing';
import { tileCentre, type TilePoint } from '../render/iso';
import { DEPTH } from '../render/lighting';
import type { Point } from '../types';
import { SCENE_KEYS } from '../scenes/keys';
import { UI_EVENTS } from '../scenes/UiScene';
import { checkCast, HARBOR_CAST_PROBE } from './castRules';
import type { FishInventory } from './FishInventory';
import { IDLE_FISHING, isPerfectHit, stepFishing, type FishingEvent, type FishingState, type HookGrade } from './fishingState';
import { t } from '../i18n';
import { dayPartAt, seasonOf } from '../data/ext/calendar';
import type { SpotDef } from '../data/ext/fishingSpots';
import { RODS } from '../data/ext/rods';
import { rollSize, speciesName } from '../data/ext/species';
import type { Expansion } from './ext/Expansion';
import { spotCast } from './ext/spotCast';
import { FIGHT_MS, fightTaps, rollSpotCatch, shoalActive, shoalsOf, type SpotContext } from './ext/spotFishing';

/** What rod fishing needs from the game world for spots, rods and the encyclopedia (P15). */
export interface FishingLink {
  readonly ext: Expansion;
  readonly day: () => number;
  readonly minute: () => number;
  readonly raining: () => boolean;
  readonly seed: number;
  /** Game minutes per real second (for shoal length). */
  readonly minutesPerRealSecond: number;
  /** Sound effects (audio/AudioEngine). */
  readonly sound?: (id: 'cast' | 'splash' | 'bite' | 'hook' | 'perfect' | 'reel' | 'catch' | 'escape') => void;
}

export interface FishingInput {
  /** Cast key or button is held. Starts the cast on a valid spot; release casts. */
  readonly castHeld: boolean;
  /** E, the touch button or any screen tap was pressed this frame. Used to hook. */
  readonly actionPressed: boolean;
}

const LINE_COLOUR = 0xe8e0c8;
const POWER_BG = 0x0b3d47;
const POWER_FILL = 0xf2c94c;
const POWER_W = 22;
const PROMPT_LIFT_PX = 34;
const BITE_LIFT_PX = 16;
/** Hand position relative to the player's feet. */
const HAND_LIFT_PX = 11;
const HAND_SIDE_PX = 3;

const HOOK_TEXT: Readonly<Record<HookGrade, string>> = {
  perfect: 'Mükemmel vuruş!',
  good: 'İyi vuruş!',
  early: 'Erken davrandın — balık kaçtı.',
  missed: 'Geç kaldın — balık kaçtı.',
};
const hookText = (g: HookGrade): string => t(HOOK_TEXT[g]);

/**
 * The fishing mini game on the harbor. The pure state machine (fishingState.ts) decides
 * what happens; this class only draws it: rod, line, bobber, bite mark, reel and catch
 * text, plus the cast prompt and the power bar. Movement is locked by the caller while
 * `isBusy`, so walking and fishing never overlap.
 */
export class FishingSystem {
  private state: FishingState = IDLE_FISHING;
  private canCastNow = false;
  /** Rarity multiplier from buildings (restored lighthouse, GDD 13.3). */
  private rarityBonus = 1;
  /** The current weather, read on every step (P10: rain ×1.10 and the Old Gray, GDD 13.3/13.4). */
  private weather: () => { readonly rarityMultiplier: number; readonly legendaryRoll: boolean } = () => ({ rarityMultiplier: 1, legendaryRoll: false });
  private readonly catchListeners = new Set<(speciesId: string, grade: HookGrade | null) => void>();
  private readonly perfectListeners = new Set<(hitId: number) => void>();
  /** Hooks so far; numbers each Perfect hit so it is counted once. */
  private hooks = 0;
  /** Where a cast would land right now, in tile space. */
  private aimed: TilePoint | null = null;
  /** P15: spots, rods, fights and the encyclopedia. Without it the original zone 1 rules run. */
  private link: FishingLink | null = null;
  /** The spot under the aim now, and the one the current cast landed in. */
  private aimedSpot: SpotDef | null = null;
  private castSpot: SpotDef | null = null;
  private castShoal = false;
  private castBait = false;
  private fought = false;
  private weakNoticeAt = 0;

  private readonly rod: Phaser.GameObjects.Image;
  private readonly prompt: Phaser.GameObjects.Image;
  private readonly line: Phaser.GameObjects.Graphics;
  private readonly power: Phaser.GameObjects.Graphics;
  private bobber: Phaser.GameObjects.Image | null = null;
  private bite: Phaser.GameObjects.Image | null = null;
  private fish: Phaser.GameObjects.Image | null = null;
  private tweens: Phaser.Tweens.Tween[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly player: PlayerController,
    private readonly inventory: FishInventory,
    private readonly rodDef: RodDef = BAMBOO_ROD,
  ) {
    const rodOrigin = originOf(TEXTURE_KEYS.rod('down'));
    this.rod = scene.add.image(0, 0, TEXTURE_KEYS.rod('down')).setOrigin(rodOrigin.x, rodOrigin.y).setVisible(false);

    const promptOrigin = originOf(TEXTURE_KEYS.prompt);
    this.prompt = scene.add
      .image(0, 0, TEXTURE_KEYS.prompt)
      .setOrigin(promptOrigin.x, promptOrigin.y)
      .setDepth(DEPTH.flyingAbove)
      .setVisible(false);

    this.line = scene.add.graphics().setDepth(DEPTH.flyingAbove - 2);
    this.power = scene.add.graphics().setDepth(DEPTH.flyingAbove);
  }

  /** True from the start of a cast until the result, so movement must be locked. */
  get isBusy(): boolean {
    return this.state.phase !== 'idle';
  }

  /** True when the player stands on a valid spot and is free to cast. */
  get canCast(): boolean {
    return this.canCastNow;
  }

  /** Where the current weather comes from (WeatherSystem). */
  setWeatherSource(source: () => { readonly rarityMultiplier: number; readonly legendaryRoll: boolean }): void {
    this.weather = source;
  }

  /** Connects spots, rods, fights and the encyclopedia (P15, GDD 21 §21.3). */
  attach(link: FishingLink): void {
    this.link = link;
  }

  /** The spot under the aim (for the HUD), or null. */
  get spotHere(): SpotDef | null {
    return this.aimedSpot;
  }

  /** True when a shoal is at the aimed spot right now. */
  get shoalHere(): boolean {
    const l = this.link;
    const s = this.aimedSpot;
    return !!l && !!s && shoalActive(shoalsOf(l.seed, l.day(), s.id, l.minutesPerRealSecond), l.minute()) !== null;
  }

  private context(perfect: boolean): SpotContext | null {
    const l = this.link;
    if (!l) return null;
    const rod = RODS[l.ext.rod];
    return {
      part: dayPartAt(l.minute()),
      season: seasonOf(l.day()),
      raining: l.raining(),
      rodTier: rod.tier,
      perfect,
      rarityBonus: this.rarityBonus * Math.max(1, this.weather().rarityMultiplier || 1),
      rod,
      shoal: this.castShoal,
      bait: this.castBait,
    };
  }

  /** Sets the rarity multiplier on Uncommon+ fish, from the buildings. */
  setRarityBonus(multiplier: number): void {
    this.rarityBonus = Number.isFinite(multiplier) && multiplier >= 1 ? multiplier : 1;
  }

  /** Advances the fishing state and redraws it. Call once per frame, before movement. */
  update(dtMs: number, input: FishingInput, panelOpen: boolean): void {
    const link = this.link;
    if (link) {
      const c = spotCast(this.player.feet, this.player.facingScreen, RODS[link.ext.rod].tier, (id) => link.ext.isFound(id));
      this.aimed = c.target;
      this.aimedSpot = c.spot;
      this.canCastNow = c.ok && !panelOpen;
      if (c.rodTooWeak && !panelOpen && input.castHeld && Date.now() - this.weakNoticeAt > 4000) {
        this.weakNoticeAt = Date.now();
        this.notify(t('Bu derin su için daha iyi bir olta gerekiyor.'));
      }
      if (this.canCastNow) link.ext.tutorial.signal('atPier');
    } else {
      const check = checkCast(this.player.feet, this.player.facingScreen, HARBOR_CAST_PROBE);
      this.aimed = check.target;
      this.canCastNow = check.ok && !panelOpen;
    }

    // Weather (P10): rain multiplies rarity and opens the legendary roll; read at the hook.
    const weather = this.weather();
    const weatherBonus = Number.isFinite(weather.rarityMultiplier) && weather.rarityMultiplier >= 1 ? weather.rarityMultiplier : 1;
    const step = stepFishing(
      this.state,
      {
        castHeld: input.castHeld,
        actionPressed: input.actionPressed,
        canCast: this.canCastNow,
        raining: weather.legendaryRoll,
        rarityBonus: this.rarityBonus * weatherBonus,
        dtMs,
        ...(link
          ? {
              pick: (rng: () => number, perfect: boolean) => {
                const spot = this.castSpot;
                const ctx = this.context(perfect);
                return spot && ctx ? (rollSpotCatch(rng, spot, ctx)?.id ?? null) : null;
              },
              fightTaps: (id: string, perfect: boolean) => fightTaps(id, RODS[link.ext.rod], link.ext.hasSturdyLine(), perfect),
              fightMs: FIGHT_MS,
            }
          : {}),
      },
      this.rodDef,
      Math.random,
    );
    this.state = step.state;
    for (const event of step.events) {
      this.onEvent(event);
    }
    this.render();
  }

  private onEvent(event: FishingEvent): void {
    switch (event.type) {
      case 'cast':
        if (this.link) {
          const l = this.link;
          this.castSpot = this.aimedSpot;
          this.castShoal = this.shoalHere;
          this.castBait = l.ext.useCast();
          this.fought = false;
          l.ext.tutorial.signal('cast');
          if (this.castShoal) this.notify(t('Sürü burada! Nadir balık şansı arttı.'));
        }
        this.throwBobber();
        this.sfx('cast');
        this.scene.time.delayedCall(450, () => this.sfx('splash'));
        break;
      case 'fight':
        this.fought = true;
        this.notify(t('Güçlü bir balık! Hızlı hızlı dokun: {n}', { n: event.taps }));
        this.fightShake();
        break;
      case 'fight-tap':
        this.sfx('reel');
        if (event.left > 0) this.notify(t('Çek! {n}', { n: event.left }));
        this.fightShake();
        break;
      case 'escape':
        this.sfx('escape');
        this.notify(t('Misina boşaldı — {name} kaçtı.', { name: speciesName(event.speciesId) }));
        break;
      case 'bite':
        this.sfx('bite');
        this.onBite();
        break;
      case 'hook':
        this.hooks++;
        this.notify(hookText(event.grade));
        this.sfx(event.grade === 'perfect' ? 'perfect' : 'hook');
        this.removeBite();
        // Counted at the hook, before the catch reaches the depot (a full depot does not matter).
        if (isPerfectHit(event)) {
          for (const listener of [...this.perfectListeners]) listener(this.hooks);
        }
        break;
      case 'reel':
        this.reel(event.catchId);
        break;
      case 'finish':
        this.finish(event.result.catchId, event.result.grade);
        break;
    }
  }

  private throwBobber(): void {
    const t = this.aimed ?? this.player.feet;
    const c = tileCentre(Math.floor(t.tx), Math.floor(t.ty));
    this.bobber = this.scene.add.image(c.x, c.y, TEXTURE_KEYS.bobber).setDepth(DEPTH.flat + 1);
    this.spawnRipple(c.x, c.y);
    // Gentle bob on the water while waiting.
    this.track(
      this.scene.tweens.add({
        targets: this.bobber,
        y: c.y - 1,
        duration: 700,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
      }),
    );
  }

  private onBite(): void {
    const b = this.bobber;
    if (!b) {
      return;
    }
    this.stopTweens();
    this.track(this.scene.tweens.add({ targets: b, y: b.y + 3, duration: 90, yoyo: true, repeat: 3 }));
    this.spawnRipple(b.x, b.y);
    this.bite = this.scene.add.image(b.x, b.y - BITE_LIFT_PX, TEXTURE_KEYS.bite).setDepth(DEPTH.flyingAbove);
    this.track(this.scene.tweens.add({ targets: this.bite, y: '-=2', duration: 160, yoyo: true, repeat: -1 }));
  }

  private reel(catchId: string | null): void {
    this.stopTweens();
    this.removeBite();
    const hand = this.handPoint();
    const b = this.bobber;
    if (b) {
      this.track(
        this.scene.tweens.add({ targets: b, x: hand.x, y: hand.y, duration: FISHING_TIMING.reelMs, ease: 'Sine.easeIn' }),
      );
    }
    if (catchId) {
      this.fish = this.scene.add
        .image(b?.x ?? hand.x, b?.y ?? hand.y, TEXTURE_KEYS.fish(catchId))
        .setDepth(DEPTH.flyingAbove - 1);
      this.track(
        this.scene.tweens.add({
          targets: this.fish,
          x: hand.x,
          y: hand.y - 4,
          duration: FISHING_TIMING.reelMs,
          ease: 'Sine.easeIn',
        }),
      );
    }
  }

  /** A rod catch that went into the depot (for quests). Returns an unsubscribe function. */
  onCatch(listener: (speciesId: string, grade: HookGrade | null) => void): () => void {
    this.catchListeners.add(listener);
    return () => this.catchListeners.delete(listener);
  }

  /** A Perfect hook in the timing mini game (for quests). Returns an unsubscribe function. */
  onPerfectHit(listener: (hitId: number) => void): () => void {
    this.perfectListeners.add(listener);
    return () => this.perfectListeners.delete(listener);
  }

  private finish(catchId: string | null, grade: HookGrade | null = null): void {
    this.stopTweens();
    this.bobber?.destroy();
    this.bobber = null;
    this.fish?.destroy();
    this.fish = null;
    this.removeBite();
    if (catchId) {
      const species = ALL_SPECIES.find((s) => s.id === catchId);
      // A full depot never overflows: the fish is released (GDD 14.1). Selling it comes with the economy.
      if (this.inventory.add(catchId).accepted === 0) {
        this.notify(t('Depo dolu — {name} geri atıldı.', { name: species ? speciesName(catchId) : t('balık') }));
      } else {
        let sizeText = '';
        const l = this.link;
        if (l && this.castSpot) {
          const size = rollSize(catchId, Math.random);
          sizeText = ` · ${size.cm} cm`;
          l.ext.rodCatch(catchId, this.castSpot.region, size, { fight: this.fought });
          l.ext.tutorial.signal('caught');
          this.sfx('catch');
        }
        if (species) {
          this.notify(
            t('Yakalandı: {name} ({rarity}){size} · Depo: {used}/{cap}', {
              name: speciesName(catchId),
              rarity: t(RARITY_LABEL_TR[species.rarity]),
              size: sizeText,
              used: this.inventory.usedUnits,
              cap: this.inventory.capacity,
            }),
          );
        }
        for (const listener of [...this.catchListeners]) listener(catchId, grade);
      }
    }
  }

  private spawnRipple(x: number, y: number): void {
    const ripple = this.scene.add.image(x, y, TEXTURE_KEYS.ripple).setDepth(DEPTH.flat + 1).setAlpha(0.9);
    this.scene.tweens.add({
      targets: ripple,
      scale: 1.6,
      alpha: 0,
      duration: 700,
      ease: 'Quad.easeOut',
      onComplete: () => ripple.destroy(),
    });
  }

  /** The bobber jerks while a strong fish fights. */
  private fightShake(): void {
    const b = this.bobber;
    if (!b) return;
    this.scene.tweens.add({ targets: b, x: b.x + (Math.random() < 0.5 ? -2 : 2), duration: 60, yoyo: true });
  }

  private removeBite(): void {
    this.bite?.destroy();
    this.bite = null;
  }

  /** Draws the rod, line, power bar and cast prompt for the current state. */
  private render(): void {
    const busy = this.isBusy;

    if (busy) {
      const kind = this.rodKind();
      const origin = originOf(TEXTURE_KEYS.rod(kind));
      const hand = this.handPoint();
      this.rod
        .setTexture(TEXTURE_KEYS.rod(kind))
        .setOrigin(origin.x, origin.y)
        .setPosition(hand.x, hand.y)
        .setDepth(this.player.sprite.depth + 0.2)
        .setVisible(true);
    } else {
      this.rod.setVisible(false);
    }

    this.line.clear();
    if (busy && this.bobber) {
      const tip = this.rodTip();
      this.line.lineStyle(1, LINE_COLOUR, 0.9);
      this.line.beginPath();
      this.line.moveTo(Math.round(tip.x), Math.round(tip.y));
      this.line.lineTo(Math.round(this.bobber.x), Math.round(this.bobber.y - 3));
      this.line.strokePath();
    }

    this.power.clear();
    if (this.state.phase === 'charging') {
      // Triangle wave: full at mid-period, empty at the ends. The cast works at any power.
      const t = (this.state.timerMs % FISHING_TIMING.powerBarPeriodMs) / FISHING_TIMING.powerBarPeriodMs;
      const level = t < 0.5 ? t * 2 : (1 - t) * 2;
      const p = this.player.screenPosition;
      const x = Math.round(p.x - POWER_W / 2);
      const y = Math.round(p.y - 34);
      this.power.fillStyle(POWER_BG, 1).fillRect(x - 1, y - 1, POWER_W + 2, 6);
      this.power.fillStyle(POWER_FILL, 1).fillRect(x, y, Math.round(POWER_W * level), 4);
    }

    const showPrompt = this.canCastNow && !busy && this.aimed !== null;
    if (showPrompt && this.aimed) {
      const c = tileCentre(Math.floor(this.aimed.tx), Math.floor(this.aimed.ty));
      this.prompt.setPosition(c.x, c.y - PROMPT_LIFT_PX).setVisible(true);
    } else {
      this.prompt.setVisible(false);
    }
  }

  /** Rod kind from the player's facing. Left and right are separate frames. */
  private rodKind(): RodKind {
    const facing = this.player.facingKind;
    if (facing === 'side') {
      return this.player.facingScreen.x < 0 ? 'side-left' : 'side-right';
    }
    return facing === 'down' ? 'down' : 'up';
  }

  /** The hand, where the rod grip sits. */
  private handPoint(): Point {
    const p = this.player.screenPosition;
    const f = this.player.facingScreen;
    return { x: p.x + f.x * HAND_SIDE_PX, y: p.y - HAND_LIFT_PX };
  }

  private rodTip(): Point {
    const hand = this.handPoint();
    const t = ROD_TIP[this.rodKind()];
    return { x: hand.x + t.x, y: hand.y + t.y };
  }

  private track(tween: Phaser.Tweens.Tween): void {
    this.tweens.push(tween);
  }

  private stopTweens(): void {
    for (const t of this.tweens) {
      t.stop();
    }
    this.tweens = [];
  }

  private sfx(id: 'cast' | 'splash' | 'bite' | 'hook' | 'perfect' | 'reel' | 'catch' | 'escape'): void {
    this.link?.sound?.(id);
  }

  private notify(text: string): void {
    this.scene.scene.get(SCENE_KEYS.ui).events.emit(UI_EVENTS.message, text);
  }
}
