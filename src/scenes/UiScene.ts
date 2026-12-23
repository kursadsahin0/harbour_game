import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../assets/textures';
import type { BoatSystem } from '../systems/BoatSystem';
import type { EconomySystem } from '../systems/EconomySystem';
import type { ExpeditionSystem } from '../systems/ExpeditionSystem';
import type { FishInventory } from '../systems/FishInventory';
import type { MarketSystem } from '../systems/MarketSystem';
import type { InputManager } from '../systems/InputManager';
import { DepotView } from '../ui/DepotView';
import { FleetView } from '../ui/FleetView';
import { HarborView } from '../ui/HarborView';
import { LevelUpView } from '../ui/LevelUpView';
import type { ConstructionSystem } from '../systems/ConstructionSystem';
import type { HarborProgress } from '../systems/HarborProgress';
import type { ReputationSystem } from '../systems/ReputationSystem';
import { fleetHudLine } from '../ui/fleetText';
import { formatCoins } from '../ui/format';
import { MarketView } from '../ui/MarketView';
import type { QuestHub } from '../systems/QuestHub';
import { OrderBoardView } from '../ui/OrderBoardView';
import { QuestView } from '../ui/QuestView';
import { SeaMapView } from '../ui/SeaMapView';
import type { SeaMapModel } from '../systems/mapTravel';
import type { AdService } from '../platform/AdService';
import { TobiasView } from '../ui/TobiasView';
import { InfoPanel } from '../ui/InfoPanel';
import { MessageBanner } from '../ui/MessageBanner';
import { TouchControls } from '../ui/TouchControls';
import { ClockHud } from '../ui/ClockHud';
import { drawWoodFrame, INK } from '../ui/uiTheme';
import { RainLayer } from '../ui/RainLayer';
import type { WeatherSystem } from '../systems/WeatherSystem';
import type { WorldTime } from '../systems/WorldTime';
import { REGISTRY_KEYS, SCENE_KEYS } from './keys';
import type { Expansion } from '../systems/ext/Expansion';
import { ExtView } from '../ui/ExtView';
import { ExtHud } from '../ui/ExtHud';
import { FullscreenButton } from '../ui/FullscreenButton';
import type { GameServices } from '../core/services';
import type { ScreenDeps } from '../ui/extScreens';
import { gameSettings } from '../settings/Settings';
import { gameAudio } from '../audio/AudioEngine';
import { setTapSound } from '../ui/screenKit';

type ExtWhere = ReturnType<ScreenDeps['where']>;

/** Event name the harbor scene emits to show a message. */
export const UI_EVENTS = {
  message: 'message',
} as const;

const UI_FONT = '"Trebuchet MS", system-ui, sans-serif';

/**
 * Parallel UI scene. Launched by the harbor scene and drawn above it. It has its
 * own camera at zoom 1, so text is never scaled by the world zoom.
 */
export class UiScene extends Phaser.Scene {
  constructor() {
    super({ key: SCENE_KEYS.ui });
  }

  create(): void {
    // Darkened screen edges for a moodier, harbor-at-dusk feel. Stretched to the view.
    const vignette = this.add.image(0, 0, TEXTURE_KEYS.vignette).setOrigin(0, 0).setAlpha(0.35).setDepth(90);
    const fitVignette = (width: number, height: number): void => {
      vignette.setDisplaySize(width, height);
    };
    fitVignette(this.scale.width, this.scale.height);
    this.scale.on(Phaser.Scale.Events.RESIZE, (size: Phaser.Structs.Size) => fitVignette(size.width, size.height));

    const banner = new MessageBanner(this);
    this.events.on(UI_EVENTS.message, (text: string) => banner.show(text));

    new InfoPanel(this);

    const controls = this.registry.get(REGISTRY_KEYS.input) as InputManager | undefined;
    const touch = controls && controls.isTouchEnabled ? new TouchControls(this, controls) : null;

    const inventory = this.registry.get(REGISTRY_KEYS.fish) as FishInventory | undefined;
    const catchLabel = this.add
      .text(0, 10, '', { fontFamily: UI_FONT, fontSize: '12px', color: INK.text, fontStyle: 'bold' })
      .setOrigin(1, 0)
      .setDepth(100);

    // HUD plates (P13.9 UI style, GDD 19.3): thin wooden frames with parchment behind the HUD text.
    const plates = this.add.graphics().setDepth(99);
    let platesKey = '';

    // Depot screen above the info panel; touch controls (depth 150) stay usable on top.
    const depot = inventory ? new DepotView(this, inventory) : null;

    // Coin balance, top right, under the depot counter. Event-driven: it changes only when
    // the balance does, with a short pulse. The first value is set once, here.
    const economy = this.registry.get(REGISTRY_KEYS.economy) as EconomySystem | undefined;
    const market = this.registry.get(REGISTRY_KEYS.market) as MarketSystem | undefined;
    const coinText = this.add
      .text(0, WALLET.coinY, '', { fontFamily: UI_FONT, fontSize: '14px', color: INK.gold, fontStyle: 'bold' })
      .setOrigin(1, 0)
      .setDepth(100);
    const coinIcon = this.add.image(0, 0, TEXTURE_KEYS.coin).setScale(2).setDepth(101);
    const placeCoins = (): void => {
      coinText.setPosition(this.scale.width - WALLET.textRight, WALLET.coinY);
      coinIcon.setPosition(coinText.x - coinText.width - 12, coinText.y + coinText.height / 2);
    };
    const showBalance = (balance: number): void => {
      coinText.setText(formatCoins(balance));
      placeCoins();
    };
    if (economy) {
      showBalance(economy.balance);
      const off = economy.onChange(({ balance }) => {
        showBalance(balance);
        this.tweens.add({ targets: coinText, scale: { from: 1.15, to: 1 }, duration: 250, ease: 'Back.easeOut' });
        this.tweens.add({ targets: coinIcon, scale: { from: 2.4, to: 2 }, duration: 250, ease: 'Back.easeOut' });
      });
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    } else {
      coinText.setVisible(false);
      coinIcon.setVisible(false);
    }
    this.scale.on(Phaser.Scale.Events.RESIZE, placeCoins);

    const marketView = inventory && market && economy ? new MarketView(this, inventory, market, economy) : null;

    const boats = this.registry.get(REGISTRY_KEYS.boats) as BoatSystem | undefined;
    const expeditions = this.registry.get(REGISTRY_KEYS.expeditions) as ExpeditionSystem | undefined;
    const fleetView = boats && expeditions && economy ? new FleetView(this, boats, expeditions, economy) : null;
    // Harbor badge and screen (P08), and the level-up card above everything.
    const reputation = this.registry.get(REGISTRY_KEYS.reputation) as ReputationSystem | undefined;
    const construction = this.registry.get(REGISTRY_KEYS.construction) as ConstructionSystem | undefined;
    const progress = this.registry.get(REGISTRY_KEYS.progress) as HarborProgress | undefined;
    const harborView = reputation && construction && progress && economy ? new HarborView(this, reputation, construction, progress, economy) : null;
    // Quests (P09): Tobias, the order board, the quest panel and its HUD tracker.
    const hub = this.registry.get(REGISTRY_KEYS.quests) as QuestHub | undefined;
    const say = (text: string): void => banner.show(text);
    const tobiasView = hub ? new TobiasView(this, hub, say) : null;
    const orderView = hub && inventory ? new OrderBoardView(this, hub, inventory, say) : null;
    const ads = (this.registry.get(REGISTRY_KEYS.ads) as AdService | undefined) ?? null;
    const questView = hub ? new QuestView(this, hub, say, ads) : null;
    // Sea map (P13.6): regions, access, discovery and travel; the harbor scene owns the mode.
    const seaMapModel = this.registry.get(REGISTRY_KEYS.seaMap) as SeaMapModel | undefined;
    const seaMap = seaMapModel ? new SeaMapView(this, seaMapModel) : null;
    const levelUp = new LevelUpView(this);
    // The expansion (P15, GDD 21): journal, dialogue, shipyard, trade, office, workshop, plant.
    const ext = this.registry.get(REGISTRY_KEYS.ext) as Expansion | undefined;
    const settings = gameSettings();
    setTapSound(() => gameAudio(settings).play('ui'));
    const extWhere = (): ExtWhere => (this.registry.get(REGISTRY_KEYS.extWhere) as (() => ExtWhere) | undefined)?.() ?? { aboard: false, tx: 0, ty: 0, boatClass: null };
    const extView =
      ext && inventory && economy && boats
        ? new ExtView(
            this,
            {
              ext,
              depot: inventory,
              wallet: economy,
              get fleet(): ScreenDeps['fleet'] {
                return boats.boats;
              },
              day: () => (this.registry.get(REGISTRY_KEYS.time) as WorldTime | undefined)?.day ?? 1,
              minute: () => (this.registry.get(REGISTRY_KEYS.time) as WorldTime | undefined)?.minuteOfDay ?? 360,
              settings,
              where: extWhere,
              storyTitle: () => {
                const cur = hub?.story.current;
                return cur ? cur.def.titleTr : null;
              },
            },
            say,
            () => {
              const time = this.registry.get(REGISTRY_KEYS.time) as WorldTime | undefined;
              if (ads && time && hub) void ads.playInterstitial({ day: time.day, storyClaimed: hub.story.claimedCount, blocked: false });
            },
          )
        : null;
    const extHud = ext ? new ExtHud(this, ext, controls?.isTouchEnabled ?? false) : null;
    // Fullscreen on and off, under the journal button (core/fullscreen.ts; hidden where unavailable).
    const fullscreen = (this.registry.get(REGISTRY_KEYS.services) as GameServices | undefined)?.fullscreen;
    const fsButton = fullscreen ? new FullscreenButton(this, fullscreen, 100) : null;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => fsButton?.destroy());
    // Clock and weather (P10): a pill at the top between the quest tracker and the depot counter,
    // and rain over the map (fewer drops on touch devices).
    const worldTime = this.registry.get(REGISTRY_KEYS.time) as WorldTime | undefined;
    const weather = this.registry.get(REGISTRY_KEYS.weather) as WeatherSystem | undefined;
    const lowEffects = controls?.isTouchEnabled ?? false;
    const clockHud = worldTime && weather ? new ClockHud(this) : null;
    const rain = weather ? new RainLayer(this, lowEffects) : null;
    const fleetTop = harborView ? 108 : 58;
    // Fleet line under the coins: boats at sea and their time left, so trips can be followed anywhere.
    const fleetLabel = this.add
      .text(0, fleetTop + PLATE_PAD_Y, '', { fontFamily: UI_FONT, fontSize: '12px', color: INK.soft })
      .setOrigin(1, 0)
      .setAlign('right')
      .setDepth(100)
      .setVisible(false);
    let fleetWrap: number | null = null;

    this.events.on(Phaser.Scenes.Events.UPDATE, () => {
      touch?.update();
      depot?.update();
      marketView?.update();
      fleetView?.update();
      harborView?.update();
      tobiasView?.update();
      orderView?.update();
      questView?.update();
      levelUp.update();
      extView?.update();
      const line = boats && expeditions ? fleetHudLine(boats.boats, expeditions) : '';
      if (fleetLabel.text !== line) {
        fleetLabel.setText(line);
      }
      // The always-on control hint is gone, so the fleet line only wraps at the screen edge (narrow phones).
      const wrap = this.scale.width - 24;
      if (wrap !== fleetWrap) {
        fleetWrap = wrap;
        fleetLabel.setWordWrapWidth(wrap === null ? null : Math.max(100, wrap - 2 * PLATE_PAD_X));
      }
      fleetLabel.setVisible(line !== '').setPosition(this.scale.width - 12 - PLATE_PAD_X, fleetTop + PLATE_PAD_Y);
      const fleetBox = plateAround(fleetLabel);
      seaMap?.update(line !== '' ? fleetBox.y + fleetBox.h + 6 : fleetTop);
      const columnTop = (seaMap?.buttonBottom ?? fleetTop) + 6;
      const columnFree = !(extView?.isShown ?? false) && !(seaMap?.isShown ?? false);
      extHud?.update(columnTop, columnFree);
      fsButton?.place(this.scale.width - 12, extHud ? columnTop + 44 + 6 : columnTop, columnFree);
      const label = inventory ? `Depo: ${inventory.usedUnits}/${inventory.capacity}` : '';
      if (catchLabel.text !== label) {
        catchLabel.setText(label);
      }
      catchLabel.setPosition(this.scale.width - WALLET.textRight, WALLET.depotY);
      const walletW = Math.ceil(Math.max(catchLabel.width, coinText.visible ? coinText.width + 26 : 0)) + WALLET.textRight + 8 - 12;
      const wallet = { x: this.scale.width - 12 - walletW, y: WALLET.top, w: walletW, h: WALLET.h };
      // Under the quest tracker: the clock pill when the top row has no room for it (portrait
      // phones, P11.1).
      const underTracker = questView ? questView.tracker.bottom + 6 : 80;
      if (clockHud && worldTime && weather) {
        const left = questView ? questView.tracker.right : 12;
        clockHud.update(worldTime, weather.current, left, wallet.x - 4, { x: 12, y: underTracker });
      }
      const boxes = [wallet, ...(fleetLabel.visible ? [fleetBox] : [])];
      const key = boxes.map((b) => `${b.x},${b.y},${b.w},${b.h}`).join('|');
      if (key !== platesKey) {
        platesKey = key;
        plates.clear();
        for (const b of boxes) drawWoodFrame(plates, b, 2);
      }
      rain?.set(weather?.isRaining ?? false, lowEffects);
    });
  }
}

/** Room between HUD text and its plate's edge (the plate frame is 6 px). */
const PLATE_PAD_X = 8;
const PLATE_PAD_Y = 5;

/** The wallet plate, top right: depot on the first line, coins on the second (P13.9). */
const WALLET = { top: 4, h: 50, depotY: 11, coinY: 30, textRight: 20 } as const;

/** The plate around a text placed with PLATE_PAD inside it (any origin). */
function plateAround(t: Phaser.GameObjects.Text): { x: number; y: number; w: number; h: number } {
  const left = t.x - t.width * t.originX;
  const top = t.y - t.height * t.originY;
  return { x: Math.round(left - PLATE_PAD_X), y: Math.round(top - PLATE_PAD_Y), w: Math.ceil(t.width + 2 * PLATE_PAD_X), h: Math.ceil(t.height + 2 * PLATE_PAD_Y) };
}
