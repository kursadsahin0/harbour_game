import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t, renderText } from './index';
import { englishOf, looksTurkish, translateToEnglish } from './render';
import * as questsData from '../data/quests';
import * as buildingsData from '../data/buildings';
import * as fishingData from '../data/fishing';
import * as boatsData from '../data/boats';
import * as seaData from '../data/seaRegions';
import * as weatherData from '../data/weather';
import * as economyData from '../data/economy';
import * as progressionData from '../data/progression';
import * as regionAccessData from '../data/world/regionAccess';
import { newWorld } from '../save/saveTestKit';
import { buildScreen, JOURNAL_TABS, type ScreenDeps } from '../ui/extScreens';
import { Settings } from '../settings/Settings';
import { MemoryStorage } from '../save/LocalSaveAdapter';
import type { ExtScreenId } from '../systems/harborEvents';
import { returnedMessage } from '../ui/fleetText';
import { clockLabel } from '../ui/clockText';
import { TUTORIAL_STEPS } from '../systems/ext/Tutorial';

/**
 * TR + EN for every player-visible text (GDD 21 §21.19, D-P15-08). Turkish is the source; the
 * English tables must cover every t() key in the code, every name and line in the game data, and
 * every screen of the expansion. "Covered" is checked the strict way: the English result may not
 * contain letters only Turkish uses.
 */
afterEach(() => setLanguage('tr'));

const SOURCES = import.meta.glob(['../**/*.ts', '!../**/*.test.ts', '!../i18n/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('t() keys', () => {
  it('every t() key in the code has an English text', () => {
    const missing: string[] = [];
    const re = /\bt\(\s*'((?:[^'\\]|\\.)*)'/g;
    for (const [file, src] of Object.entries(SOURCES)) {
      for (const m of src.matchAll(re)) if (englishOf(m[1].replace(/\\'/g, "'")) === undefined) missing.push(`${file}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });

  it('fills placeholders in both languages and never returns an empty text', () => {
    expect(t('Gün {d}', { d: 4 })).toBe('Gün 4');
    setLanguage('en');
    expect(t('Gün {d}', { d: 4 })).toBe('Day 4');
    expect(t('bu metin tabloda yok')).toBe('bu metin tabloda yok');
  });
});

describe('data texts', () => {
  const collect = (mods: unknown[]): string[] => {
    const out = new Set<string>();
    const seen = new Set<unknown>();
    const walk = (v: unknown, key: string): void => {
      if (typeof v === 'string') {
        if (/(Tr|TR)$/.test(key) || ['short', 'name'].includes(key)) out.add(v);
        return;
      }
      if (!v || typeof v !== 'object' || seen.has(v)) return;
      seen.add(v);
      if (Array.isArray(v)) v.forEach((x) => walk(x, key));
      else for (const [k, x] of Object.entries(v)) walk(x, k);
    };
    for (const m of mods) walk(m, '');
    return [...out];
  };

  it('every name, quest line and building effect of the core data has English', () => {
    const texts = collect([questsData, buildingsData, fishingData, boatsData, seaData, weatherData, economyData, progressionData, regionAccessData]);
    expect(texts.length).toBeGreaterThan(150);
    const missing = texts.filter((s) => looksTurkish(translateToEnglish(s)));
    expect(missing).toEqual([]);
  });

  it('tutorial steps carry both languages', () => {
    for (const s of TUTORIAL_STEPS) {
      expect(s.en.length).toBeGreaterThan(0);
      expect(looksTurkish(s.en)).toBe(false);
    }
  });
});

describe('boundary translation (render.ts)', () => {
  it('Turkish passes through unchanged', () => {
    expect(renderText('Depo: 3/60')).toBe('Depo: 3/60');
  });

  it('numbers, nested names, separators and icons', () => {
    setLanguage('en');
    expect(renderText('Depo: 3/60')).toBe('Depot: 3/60');
    expect(renderText('⛵ Kayık 1 döndü: 4 balık depoya girdi (2 Hamsi, 2 Sardalya).')).toMatch(/^⛵ .+ returned: 4 fish went into the depot/);
    expect(renderText('Liman Sv.3 gerekli · Kayık')).toBe('Needs Harbor Lv.3 · Rowboat');
    expect(renderText('📜 Görevler (Q) •')).toBe('📜 Quests (Q) •');
    // Numbers in another order in English, and the weather "Açık" (clear) is not the setting "on".
    expect(renderText("Sv.2'e 200 ★ kaldı")).toBe('200 ★ to Lv.2');
    expect(renderText('2. yanaşma yeri boş → Tekne Al')).toBe('Berth 2 is free → Buy Boat');
    expect(renderText('⚓ Liman ekranı karadan açılır — önce iskeleye yanaş ve in')).toBe('⚓ The harbor screen opens ashore — dock and step off first');
    expect(renderText('Gün 1 · 06:00 · Açık')).toBe('Day 1 · 06:00 · Clear');
    expect(renderText('Yeni yapılar boş arsalara kurulur. Aynı anda bir inşaat. Tamamlanan inşaat 20 ₵ başına 1 ★ verir.')).toMatch(/gives 1 ★ per 20 ₵/);
    expect(renderText('Gün 3 · 08:15 · Yağmurlu')).toBe('Day 3 · 08:15 · Rainy');
    expect(looksTurkish(renderText(returnedMessage('Kayık 1', [{ speciesId: 'anchovy', count: 3 }])))).toBe(false);
  });

  it('the clock reads in English', () => {
    setLanguage('en');
    const label = renderText(clockLabel(3, '08:15', { nameTr: 'Bulutlu' } as never, false));
    expect(looksTurkish(label)).toBe(false);
  });
});

describe('expansion screens in English (GDD 21)', () => {
  const deps = (): ScreenDeps => {
    const w = newWorld();
    w.economy.add(5000);
    const settings = new Settings(new MemoryStorage());
    return {
      ext: w.ext,
      depot: w.inventory,
      wallet: w.economy,
      fleet: w.boats.boats,
      day: () => w.worldTime.day,
      minute: () => w.worldTime.minuteOfDay,
      settings,
      where: () => ({ aboard: false, tx: 0, ty: 0, boatClass: null }),
      storyTitle: () => 'İlk Av',
    };
  };

  const screens: Array<[ExtScreenId, string | null, number, number]> = [];
  for (let tab = 0; tab < JOURNAL_TABS.length; tab++) for (const chip of [0, 1, 2]) screens.push(['journal', null, tab, chip]);
  for (const s of ['shipyard', 'workshop', 'plant'] as const) for (const chip of [0, 1, 2, 3, 4, 5]) screens.push([s, null, 0, chip]);
  for (const port of ['lastHarbor', 'sandpiper', 'crowhead', 'saltmere']) for (const tab of [0, 1, 2, 3]) screens.push(['trade', port, tab, 0]);
  for (const tab of [0, 1, 2]) screens.push(['office', null, tab, 0]);
  for (const npc of ['tobias', 'mira', 'pell', 'ferro', 'nell', 'bram', 'corvin']) screens.push(['dialogue', npc, 0, 0]);

  it('every screen, tab and filter has no Turkish text in English', () => {
    const d = deps();
    setLanguage('en');
    const bad: string[] = [];
    for (const [screen, arg, tab, chip] of screens) {
      const m = buildScreen(d, { screen, arg, tab, chip, query: '', node: 'root' }, () => undefined);
      const texts = [m.title, ...m.tabs, ...m.chips, ...m.info, m.empty ?? '', ...m.rows.flatMap((r) => [r.title, r.sub ?? '', r.right ?? '', r.action?.label ?? '', r.alt?.label ?? '', r.full?.label ?? ''])];
      for (const x of texts) if (looksTurkish(renderText(x))) bad.push(`${screen}/${arg}/${tab}/${chip}: ${x}`);
    }
    expect(bad).toEqual([]);
  });
});
