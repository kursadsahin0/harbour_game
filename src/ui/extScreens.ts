import { ALL_SPECIES, RARITY_LABEL_TR } from '../data/fishing';
import { BOAT_TYPES, type BoatTypeId } from '../data/boats';
import { ACHIEVEMENTS } from '../data/ext/achievements';
import { MAX_UPGRADE, PAINT_PRICE, PAINTS, repairCost, type UpgradeKind } from '../data/ext/boatUpgrades';
import { dayPartAt, dayPartName, seasonDay, seasonName, seasonOf } from '../data/ext/calendar';
import { itemDef, itemDesc, itemName, METHOD_NAME, type ProcessMethod } from '../data/ext/items';
import { NPCS, npcName, type NpcId } from '../data/ext/npcs';
import { DIG_SITES, POIS, WRECKS } from '../data/ext/pois';
import { RECIPES } from '../data/ext/recipes';
import { ROD_ORDER, RODS, rodName } from '../data/ext/rods';
import { extOf, speciesDesc, speciesName } from '../data/ext/species';
import { PORT_ORDER, PORT_TRADE, type PortId } from '../data/ext/trade';
import { roleName, WORKER_ROLE_DEFS } from '../data/ext/workers';
import { getLanguage, pick, renderText, t } from '../i18n';
import type { Settings } from '../settings/Settings';
import { COLLECTIONS, type CollectionId } from '../systems/ext/Collection';
import { pickText, processMaterials, PROCESS_MINUTES, productValue, whenText, type Expansion } from '../systems/ext/Expansion';
import { EXPENSE_CATS, INCOME_CATS, type DayReport, type ExpenseCat, type IncomeCat } from '../systems/ext/Ledger';
import { TUTORIAL_STEPS } from '../systems/ext/Tutorial';
import type { ExtScreenId } from '../systems/harborEvents';
import { formatCoins } from './format';

/**
 * What each P15 screen shows (GDD 21): plain models of rows with an action each. The view draws
 * them (ExtView); the rules stay in Expansion. Every player-visible string goes through t().
 */
export type Tone = 'normal' | 'good' | 'bad' | 'dim' | 'gold';

export interface Act {
  readonly label: string;
  readonly enabled: boolean;
  /** Returns an error text to show, or null/void when done. */
  readonly run: () => string | null | void;
}

export interface RowModel {
  readonly title: string;
  readonly sub?: string;
  readonly right?: string;
  readonly tone?: Tone;
  readonly bar?: number;
  readonly icon?: string;
  readonly action?: Act;
  readonly alt?: Act;
  /** The whole row is one button (dialogue choices). */
  readonly full?: Act;
}

export interface ScreenModel {
  readonly title: string;
  readonly tabs: readonly string[];
  readonly chips: readonly string[];
  readonly info: readonly string[];
  readonly rows: readonly RowModel[];
  readonly empty?: string;
  /** Dialogue portrait (npc id), if any. */
  readonly portrait?: NpcId;
}

export interface ScreenDeps {
  readonly ext: Expansion;
  readonly depot: { count(id: string): number; readonly usedUnits: number; readonly capacity: number };
  readonly wallet: { readonly balance: number };
  readonly fleet: ReadonlyArray<{ readonly id: string; readonly typeId: BoatTypeId; readonly name: string; readonly status: string }>;
  readonly day: () => number;
  readonly minute: () => number;
  readonly settings: Settings;
  /** Where the captain is (for salvage from the boat). */
  readonly where: () => { readonly aboard: boolean; readonly tx: number; readonly ty: number; readonly boatClass: BoatTypeId | null };
  readonly storyTitle: () => string | null;
}

export interface ScreenState {
  readonly screen: ExtScreenId;
  readonly arg: string | null;
  readonly tab: number;
  readonly chip: number;
  readonly query: string;
  /** Dialogue node. */
  readonly node: string;
}

const c = (n: number): string => `${formatCoins(n)} ₵`;

export const JOURNAL_TABS = ['Görevler', 'Ansiklopedi', 'Başarımlar', 'Rapor', 'Eşyalar', 'Keşif', 'Ayarlar'] as const;

export function buildScreen(d: ScreenDeps, s: ScreenState, onNode: (node: string | null) => void): ScreenModel {
  switch (s.screen) {
    case 'dialogue':
      return dialogueScreen(d, s, onNode);
    case 'journal':
      return journalScreen(d, s);
    case 'shipyard':
      return shipyardScreen(d, s);
    case 'trade':
      return tradeScreen(d, s);
    case 'office':
      return officeScreen(d, s);
    case 'workshop':
      return workshopScreen(d, s);
    case 'plant':
      return plantScreen(d, s);
  }
}

// ── Dialogue ───────────────────────────────────────────────────────────────

function dialogueScreen(d: ScreenDeps, s: ScreenState, onNode: (node: string | null) => void): ScreenModel {
  const npc = (s.arg ?? 'tobias') as NpcId;
  const v = d.ext.dialogue(npc, s.node);
  const def = NPCS[npc];
  const tier = d.ext.tier(npc);
  return {
    title: `${v.speaker} · ${pick(def.roleTr, def.roleEn)}`,
    tabs: [],
    chips: [],
    info: [`“${v.text}”`, t('Yakınlık: {hearts}', { hearts: '♥'.repeat(tier) + '♡'.repeat(Math.max(0, 5 - tier)) })],
    rows: v.choices.map((ch) => ({
      title: ch.label,
      full: { label: ch.label, enabled: true, run: () => onNode(d.ext.choose(npc, ch.id)) },
    })),
    portrait: npc,
  };
}

// ── Journal ────────────────────────────────────────────────────────────────

function journalScreen(d: ScreenDeps, s: ScreenState): ScreenModel {
  const tabs = JOURNAL_TABS.map((x) => t(x));
  const base = { title: t('Kaptan Günlüğü'), tabs };
  switch (s.tab) {
    case 1:
      return { ...base, ...encyclopedia(d, s) };
    case 2:
      return { ...base, ...achievements(d) };
    case 3:
      return { ...base, ...report(d, s) };
    case 4:
      return { ...base, ...items(d) };
    case 5:
      return { ...base, ...explore(d) };
    case 6:
      return { ...base, ...settingsTab(d) };
    default:
      return { ...base, ...quests(d) };
  }
}

type Body = Omit<ScreenModel, 'title' | 'tabs'>;

function quests(d: ScreenDeps): Body {
  const order = { ready: 0, active: 1, available: 2, done: 3, locked: 4 } as const;
  const log = d.ext.questLog().sort((a, b) => order[a.state] - order[b.state]);
  const story = d.storyTitle();
  const rows: RowModel[] = log.map(({ step, state, chain }) => {
    const who = chain.giver ? npcName(chain.giver) : t('Gizli');
    const stateText = { ready: t('Teslim et'), active: t('Sürüyor'), available: t('Alınabilir'), done: t('Bitti'), locked: '' }[state];
    return {
      title: `${pickText(chain.titleTr, chain.titleEn)} — ${pickText(step.titleTr, step.titleEn)}`,
      sub: state === 'done' ? who : `${who} · ${state === 'available' ? pickText(step.offerTr, step.offerEn) : `${pickText(step.hintTr, step.hintEn)} (${d.ext.objectiveText(step)})`}`,
      right: stateText,
      tone: state === 'ready' ? 'good' : state === 'done' ? 'dim' : state === 'available' ? 'gold' : 'normal',
    };
  });
  return {
    chips: [],
    info: [story ? t('Ana hikâye: {name} (Tobias)', { name: renderText(story) }) : t('Ana hikâye tamamlandı.')],
    rows,
    empty: t('Henüz görev yok. Kasabalılarla konuş!'),
  };
}

const ENC_CHIPS = ['Tümü', 'A', 'B', 'C', 'D', '★'] as const;

function encyclopedia(d: ScreenDeps, s: ScreenState): Body {
  const x = d.ext;
  const chip = ENC_CHIPS[s.chip] ?? 'Tümü';
  const q = s.query.trim().toLocaleLowerCase(getLanguage() === 'tr' ? 'tr' : 'en');
  const rows: RowModel[] = [];
  if (!q) {
    for (const id of COLLECTIONS) {
      if (chip !== 'Tümü' && chip !== '★' && id !== `region:${chip}`) continue;
      if (chip === '★' && !(id === 'rare' || id === 'legendary')) continue;
      const p = x.collection.progress(id);
      const done = x.collection.complete(id);
      const claimed = x.collection.claimed(id);
      rows.push({
        title: collectionName(id),
        sub: id.startsWith('region:') ? t('Tamamlayınca bu bölgenin balıkları tezgâhta %5 daha değerli.') : t('Tamamlayınca liman yıldızı kazanırsın.'),
        bar: p.total > 0 ? p.have / p.total : 0,
        right: `${p.have}/${p.total}`,
        tone: claimed ? 'dim' : done ? 'good' : 'normal',
        action: { label: claimed ? t('Alındı') : t('Ödül al'), enabled: done && !claimed, run: () => (x.claimCollection(id) ? null : t('Henüz tamamlanmadı.')) },
      });
    }
  }
  for (const sp of ALL_SPECIES) {
    const e = extOf(sp.id);
    if (chip === '★' ? !(sp.rarity === 'rare' || sp.rarity === 'epic' || sp.rarity === 'legendary') : chip !== 'Tümü' && e.home !== chip) continue;
    const rec = x.collection.record(sp.id);
    const name = rec ? speciesName(sp.id) : '???';
    if (q && !(rec && name.toLocaleLowerCase(getLanguage() === 'tr' ? 'tr' : 'en').includes(q))) continue;
    rows.push(
      rec
        ? {
            title: `${name} · ${t(RARITY_LABEL_TR[sp.rarity])}`,
            sub: `${t('Rekor {cm} cm · {kg} kg · {n} adet · ilk: gün {day}', { cm: rec.maxCm || '—', kg: rec.maxGrams ? (rec.maxGrams / 1000).toFixed(2) : '—', n: rec.count, day: rec.firstDay })} — ${speciesDesc(sp.id)}`,
            right: e.home,
            icon: sp.id,
            tone: sp.rarity === 'legendary' ? 'gold' : 'normal',
          }
        : { title: `??? · ${t('Bölge {r}', { r: e.home })}`, sub: x.tier('nell') >= 3 ? whenText(sp.id) : t('Henüz yakalanmadı.'), tone: 'dim' },
    );
  }
  return {
    chips: ENC_CHIPS.map((k) => (k === 'Tümü' ? t('Tümü') : k)),
    info: [t('{n}/{total} tür · 🔍 {q}', { n: x.collection.caughtCount, total: x.collection.totalSpecies, q: s.query || t('(ara: yaz ya da 🔍)') })],
    rows,
    empty: t('Sonuç yok.'),
  };
}

function collectionName(id: CollectionId): string {
  if (id === 'rare') return t('Nadir Balıklar');
  if (id === 'legendary') return t('Efsaneler');
  return t('Bölge {r} Balıkları', { r: id.slice(7) });
}

function achievements(d: ScreenDeps): Body {
  const x = d.ext;
  const rows: RowModel[] = ACHIEVEMENTS.filter((a) => !a.hidden || x.isUnlocked(a.id)).map((a) => {
    const got = x.isUnlocked(a.id);
    const have = Math.min(a.goal, x.stat(a.stat));
    return {
      title: `${got ? '🏆' : '·'} ${pickText(a.tr, a.en)}`,
      sub: `${pickText(a.descTr, a.descEn)}${a.stars ? ` · +${a.stars} ★` : ''}${a.coins ? ` · +${c(a.coins)}` : ''}`,
      bar: have / a.goal,
      right: got ? t('Gün {d}', { d: x.unlockedDay(a.id) ?? 0 }) : `${formatCoins(have)}/${formatCoins(a.goal)}`,
      tone: got ? 'good' : 'normal',
    };
  });
  const n = ACHIEVEMENTS.filter((a) => x.isUnlocked(a.id)).length;
  return { chips: [], info: [t('{n}/{total} başarım', { n, total: ACHIEVEMENTS.length })], rows };
}

export const INCOME_LABEL: Readonly<Record<IncomeCat, string>> = {
  stall: 'Tezgâh satışları',
  wholesale: 'Toptancı',
  orders: 'Siparişler',
  trade: 'Ticaret',
  rewards: 'Ödüller',
  treasure: 'Hazine ve batıklar',
  other: 'Diğer gelir',
};
export const EXPENSE_LABEL: Readonly<Record<ExpenseCat, string>> = {
  fuel: 'Yakıt',
  upkeep: 'Bakım',
  wages: 'Maaşlar',
  construction: 'İnşaat',
  purchases: 'Alımlar',
  crafting: 'Üretim',
  repairs: 'Tamir ve yükseltme',
  other: 'Diğer gider',
};

/** Daily Report rows from real data (GDD 21 §21.11). */
export function reportRows(r: DayReport): RowModel[] {
  const rows: RowModel[] = [];
  for (const k of INCOME_CATS) if (r.income[k] > 0) rows.push({ title: t(INCOME_LABEL[k]), right: `+${c(r.income[k])}`, tone: 'good' });
  for (const k of EXPENSE_CATS) if (r.expense[k] > 0) rows.push({ title: t(EXPENSE_LABEL[k]), right: `−${c(r.expense[k])}`, tone: 'bad' });
  if (r.unpaid > 0) rows.push({ title: t('Ödenemeyen bakım/maaş'), sub: t('Bakiye yetmedi: borç yazılmaz, o işler bir gün durur.'), right: c(r.unpaid), tone: 'bad' });
  return rows;
}

export function reportSummary(r: DayReport): string {
  return t('Gün {d} · Net {net} · {fish} balık · {trips} sefer · {finds} keşif · Bakiye {bal}', {
    d: r.day,
    net: `${r.net >= 0 ? '+' : '−'}${c(Math.abs(r.net))}`,
    fish: r.fish,
    trips: r.trips,
    finds: r.finds,
    bal: c(r.balance),
  });
}

function report(d: ScreenDeps, s: ScreenState): Body {
  const x = d.ext;
  const chips = [t('Bugün'), t('Dün'), t('7 gün')];
  if (s.chip === 2) {
    const h = x.ledger.history;
    return {
      chips,
      info: [t('Son {n} günün özeti', { n: h.length })],
      rows: [...h].reverse().map((r) => ({ title: t('Gün {d}', { d: r.day }), sub: `${r.fish} ${t('balık')} · ${r.trips} ${t('sefer')}`, right: `${r.net >= 0 ? '+' : '−'}${c(Math.abs(r.net))}`, tone: r.net >= 0 ? 'good' : 'bad' })),
      empty: t('Henüz kapanmış gün yok.'),
    };
  }
  const r = s.chip === 1 ? x.ledger.history.at(-1) : x.ledger.current(d.wallet.balance);
  if (!r) return { chips, info: [t('Henüz kapanmış gün yok.')], rows: [] };
  return { chips, info: [reportSummary(r)], rows: reportRows(r), empty: t('Bu gün para hareketi yok.') };
}

function items(d: ScreenDeps): Body {
  const x = d.ext;
  const rows: RowModel[] = [];
  for (const r of x.ownedRods) {
    const def = RODS[r];
    rows.push({
      title: `🎣 ${rodName(r)}`,
      sub: pick(def.descTr, def.descEn),
      tone: x.rod === r ? 'good' : 'normal',
      action: { label: x.rod === r ? t('Elde') : t('Kuşan'), enabled: x.rod !== r, run: () => (x.equipRod(r) ? null : t('Olmadı.')) },
    });
  }
  for (const it of x.items.list()) {
    rows.push({ title: `${itemName(it.id)} ×${it.count}`, sub: itemDesc(it.id), right: itemDef(it.id)?.category ? t(categoryLabel(itemDef(it.id)!.category)) : '' });
  }
  return {
    chips: [],
    info: [
      t('Ambar {used}/{cap} · Lüks yem: {bait} atış · Sağlam misina: {line}', { used: x.items.usedUnits, cap: x.items.capacity, bait: x.bait, line: x.hasSturdyLine() ? t('var') : t('yok') }),
    ],
    rows,
    empty: t('Ambar boş.'),
  };
}

function categoryLabel(cat: string): string {
  return ({ material: 'Malzeme', tool: 'Alet', gear: 'Donanım', consumable: 'Sarf', part: 'Parça', relic: 'Kalıntı', fragment: 'Harita parçası', product: 'Ürün' } as Record<string, string>)[cat] ?? cat;
}

function explore(d: ScreenDeps): Body {
  const x = d.ext;
  const w = d.where();
  const rows: RowModel[] = [];
  for (const wr of WRECKS) {
    if (!x.isRevealed(wr.id)) continue;
    const dist = Math.hypot(wr.tx - w.tx, wr.ty - w.ty);
    const near = w.aboard && dist <= 4;
    const state = x.wreckState(wr.id);
    rows.push({
      title: `⚓ ${pickText(wr.nameTr, wr.nameEn)} · ${t('Bölge {r}', { r: wr.region })}${wr.deep ? ` · ${t('derin')}` : ''}`,
      sub: `${t('Konum')} ${Math.floor(wr.tx)}, ${Math.floor(wr.ty)} · ${state === 'fresh' ? t('Dokunulmamış') : state === 'resting' ? t('Boşaltıldı (birkaç gün sonra tekrar)') : t('Küçük parçalar var')}${w.aboard ? ` · ${Math.round(dist)} ${t('karo')}` : ''}`,
      tone: state === 'fresh' ? 'gold' : 'normal',
      action: {
        label: t('Kurtar'),
        enabled: near && state !== 'resting',
        run: () => (w.boatClass ? x.startSalvage(wr.id, w.boatClass) : t('Kaptan teknesi gerekiyor.')),
      },
    });
  }
  for (const site of DIG_SITES) {
    const have = site.pieces.filter((p) => x.items.has(p)).length;
    if (have === 0 && !x.isDug(site.map)) continue;
    rows.push({
      title: `🗺 ${t('Hazine haritası {n}', { n: site.map.slice(3) })}`,
      sub: x.isDug(site.map) ? t('Kazıldı.') : have < 3 ? t('{n}/3 parça. Eksik parçalar batıklarda ve kıyılarda.', { n: have }) : t('Harita tamam: {x}, {y} civarını kürekle kaz (Bölge {r}).', { x: Math.floor(site.tx), y: Math.floor(site.ty), r: site.region }),
      tone: x.isDug(site.map) ? 'dim' : have === 3 ? 'good' : 'normal',
      right: `${have}/3`,
    });
  }
  for (const p of POIS) {
    if (!x.isFound(p.id)) continue;
    rows.push({ title: `✦ ${pickText(p.nameTr, p.nameEn)}`, sub: pickText(p.textTr, p.textEn), right: p.region, tone: 'dim' });
  }
  return {
    chips: [],
    info: [t('{n}/{total} yer keşfedildi · {season}, {day}. gün · {part}', { n: x.foundCount, total: POIS.length, season: seasonName(seasonOf(d.day())), day: seasonDay(d.day()), part: dayPartName(dayPartAt(d.minute())) })],
    rows,
    empty: t('Henüz keşif yok. Kıyıları dolaş!'),
  };
}

function settingsTab(d: ScreenDeps): Body {
  const st = d.settings;
  const v = st.value;
  const step = (key: 'master' | 'music' | 'sfx' | 'ambience', label: string): RowModel => ({
    title: label,
    bar: v[key],
    right: `${Math.round(v[key] * 100)}%`,
    action: { label: '+', enabled: v[key] < 1, run: () => st.set({ [key]: Math.min(1, v[key] + 0.1) }) },
    alt: { label: '−', enabled: v[key] > 0, run: () => st.set({ [key]: Math.max(0, v[key] - 0.1) }) },
  });
  const tut = d.ext.tutorial;
  return {
    chips: [],
    info: [t('Ayarlar bu cihazda saklanır; oyun kaydından ayrıdır.')],
    rows: [
      {
        title: t('Dil / Language'),
        right: v.lang === 'tr' ? 'Türkçe' : 'English',
        action: { label: 'TR', enabled: v.lang !== 'tr', run: () => st.set({ lang: 'tr' }) },
        alt: { label: 'EN', enabled: v.lang !== 'en', run: () => st.set({ lang: 'en' }) },
      },
      step('master', t('Ana ses')),
      step('music', t('Müzik')),
      step('sfx', t('Efektler')),
      step('ambience', t('Ortam sesi')),
      { title: t('Sessiz'), right: v.muted ? t('Etkin') : t('Kapalı'), action: { label: v.muted ? t('Sesi aç') : t('Sustur'), enabled: true, run: () => st.set({ muted: !v.muted }) } },
      {
        title: t('Eğitim ipuçları'),
        sub: t('{n}/{total} adım', { n: tut.progress.done, total: TUTORIAL_STEPS.length }),
        right: tut.enabled ? t('Etkin') : t('Kapalı'),
        action: { label: tut.enabled ? t('Kapat') : t('Aç'), enabled: true, run: () => tut.setEnabled(!tut.enabled) },
        alt: { label: t('Baştan'), enabled: true, run: () => tut.reset() },
      },
    ],
  };
}

// ── Shipyard (Ferro, GDD 21 §21.8) ───────────────────────────────────────────

const UPGRADE_LABEL: Readonly<Record<UpgradeKind, string>> = { hold: 'Ambar', engine: 'Motor', net: 'Ağ' };

function shipyardScreen(d: ScreenDeps, s: ScreenState): ScreenModel {
  const x = d.ext;
  const boats = d.fleet;
  const title = t('Ferro’nun Tersanesi');
  if (boats.length === 0) return { title, tabs: [], chips: [], info: [t('Henüz filo teknen yok. İskele panosundan bir tekne al.')], rows: [] };
  const b = boats[Math.min(s.chip, boats.length - 1)];
  const e = x.boatOf(b.id);
  const rows: RowModel[] = (['hold', 'engine', 'net'] as UpgradeKind[]).map((k) => {
    const chk = x.upgradeCheck(b.id, k);
    const items = Object.entries(chk.items).map(([id, n]) => `${n} ${itemName(id)}`).join(', ');
    return {
      title: `${t(UPGRADE_LABEL[k])} ${t('Sv.')}${e[k]}/${MAX_UPGRADE}`,
      sub: e[k] >= MAX_UPGRADE ? t('En üst seviyede.') : `${c(chk.cost)}${items ? ` + ${items}` : ''}${chk.reason ? ` — ${chk.reason}` : ''}`,
      bar: e[k] / MAX_UPGRADE,
      action: { label: t('Yükselt'), enabled: chk.ok, run: () => x.upgrade(b.id, k) },
    };
  });
  const cost = repairCost(b.typeId, 100 - e.condition, x.repairDiscount());
  rows.push({
    title: t('Gövde durumu %{n}', { n: Math.round(e.condition) }),
    sub: e.condition < 20 ? t('Denize açılamaz! Tamir gerekli.') : e.condition < 50 ? t('Yıpranmış: av %15 az.') : t('Her sefer gövdeyi biraz yıpratır.'),
    bar: e.condition / 100,
    tone: e.condition < 20 ? 'bad' : e.condition < 50 ? 'gold' : 'good',
    action: { label: `${t('Tamir')} ${c(cost)}`, enabled: e.condition < 100, run: () => x.repair(b.id, false) },
    alt: { label: t('Kit'), enabled: e.condition < 100 && x.items.has('repairKit'), run: () => x.repair(b.id, true) },
  });
  rows.push({
    title: t('Takviye kaplama'),
    sub: e.plated ? t('Takılı: yıpranma yarıya iner.') : t('Takviye Kaplama ile yıpranma yarıya iner.'),
    action: { label: t('Tak'), enabled: !e.plated && x.items.has('reinforcedPlating'), run: () => x.plate(b.id) },
  });
  for (const p of PAINTS) {
    rows.push({
      title: `🎨 ${pick(p.tr, p.en)}`,
      tone: e.paint === p.id ? 'good' : 'normal',
      action: { label: e.paint === p.id ? t('Boyalı') : c(PAINT_PRICE), enabled: e.paint !== p.id, run: () => x.paint(b.id, p.id) },
    });
  }
  return {
    title,
    tabs: [],
    chips: boats.map((bt) => bt.name),
    info: [`${b.name} · ${pick(BOAT_TYPES[b.typeId].nameTr, BOAT_TYPES[b.typeId].nameEn ?? BOAT_TYPES[b.typeId].nameTr)} · ${t('Ambar {n} birim', { n: x.holdUnits(b.id, b.typeId) })}`],
    rows,
  };
}

// ── Trade (GDD 21 §21.12) ───────────────────────────────────────────────────

const PORT_NAME: Readonly<Record<PortId, [string, string]>> = {
  lastHarbor: ['Last Harbor', 'Last Harbor'],
  sandpiper: ['Sandpiper', 'Sandpiper'],
  crowhead: ['Crowhead', 'Crowhead'],
  saltmere: ['Saltmere', 'Saltmere'],
};

export function portName(p: PortId): string {
  return pick(...PORT_NAME[p]);
}

function tradeScreen(d: ScreenDeps, s: ScreenState): ScreenModel {
  const x = d.ext;
  const port = (PORT_ORDER as readonly string[]).includes(s.arg ?? '') ? (s.arg as PortId) : 'lastHarbor';
  const tabs = [t('Sat'), t('Al'), t('Balık'), t('Sözleşmeler')];
  const info = [
    t('{port} · Liman itibarı {lv} ({pts}) · Ücret %{fee} · Bakiye {bal}', {
      port: portName(port),
      lv: x.portRepLevel(port),
      pts: x.portRepPoints(port),
      fee: Math.round(x.portFee() * 100),
      bal: c(d.wallet.balance),
    }),
  ];
  const rows: RowModel[] = [];
  if (s.tab === 1) {
    for (const id of PORT_TRADE[port].sells) {
      const p1 = x.quoteBuy(port, id, 1);
      const p5 = x.quoteBuy(port, id, 5);
      if (p1 === null) continue;
      rows.push({
        title: `${itemName(id)} · ${c(p1)}`,
        sub: `${itemDesc(id)} · ${t('Ambarda {n}', { n: x.items.count(id) })}`,
        action: { label: `${t('Al')} 1`, enabled: d.wallet.balance >= p1, run: () => x.buyItem(port, id, 1) },
        alt: { label: `5: ${formatCoins(p5 ?? 0)}`, enabled: p5 !== null && d.wallet.balance >= p5, run: () => x.buyItem(port, id, 5) },
      });
    }
  } else if (s.tab === 2) {
    if (!PORT_TRADE[port].fish) info.push(t('Last Harbor’da balık tezgâhta satılır. Diğer limanlar balık alır.'));
    else
      for (const sp of ALL_SPECIES) {
        const n = d.depot.count(sp.id);
        if (n <= 0) continue;
        const p = x.fishPrice(port, sp.id);
        rows.push({
          title: `${speciesName(sp.id)} ×${n} · ${c(p)}`,
          sub: t(RARITY_LABEL_TR[sp.rarity]),
          action: { label: `${t('Sat')} 1`, enabled: p > 0, run: () => x.sellFish(port, sp.id, 1) },
          alt: { label: `${t('Sat')} ${Math.min(n, 10)}`, enabled: p > 0, run: () => x.sellFish(port, sp.id, Math.min(n, 10)) },
        });
      }
  } else if (s.tab === 3) {
    for (const k of x.openContracts) {
      rows.push({
        title: `${k.qty} ${itemName(k.item)} → ${portName(k.to)}`,
        sub: t('Ödül {r} · son gün {d} · ambarda {n}', { r: c(k.reward), d: k.until, n: x.items.count(k.item) }),
        tone: k.to === port ? 'gold' : 'normal',
        action: { label: t('Teslim et'), enabled: k.to === port && x.items.has(k.item, k.qty), run: () => x.deliverContract(k.id, port) },
      });
    }
    if (rows.length === 0) info.push(d.ext.hasTradeHouse() ? t('Bugün açık sözleşme yok. Sabah yenileri gelir.') : t('Sözleşmeler için Ticaret Evi kur.'));
  } else {
    for (const it of x.items.list()) {
      const p = x.sellPrice(port, it.id);
      if (p <= 0) continue;
      rows.push({
        title: `${itemName(it.id)} ×${it.count} · ${c(p)}`,
        sub: itemDesc(it.id),
        action: { label: `${t('Sat')} 1`, enabled: true, run: () => x.sellItem(port, it.id, 1) },
        alt: { label: `${t('Sat')} ${Math.min(it.count, 10)}`, enabled: true, run: () => x.sellItem(port, it.id, Math.min(it.count, 10)) },
      });
    }
  }
  return { title: t('Ticaret — {port}', { port: portName(port) }), tabs, chips: [], info, rows, empty: t('Burada satılacak/alınacak bir şey yok.') };
}

// ── Office: workers and rods (GDD 21 §21.10, §21.3) ─────────────────────────

function officeScreen(d: ScreenDeps, s: ScreenState): ScreenModel {
  const x = d.ext;
  const tab = s.arg === 'staff' && s.tab === 0 ? 1 : s.tab;
  const tabs = [t('Adaylar'), t('Çalışanlar'), t('Olta Dükkânı')];
  const rows: RowModel[] = [];
  const info = [t('Barakada yer: {n}/{cap} · Bakiye {bal}', { n: x.staff.length, cap: x.staffCapacity, bal: c(d.wallet.balance) })];
  if (tab === 0) {
    for (const w of x.offers) {
      rows.push({
        title: `${w.name} · ${roleName(w.role)} ${t('Sv.')}${w.level}`,
        sub: `${roleEffect(w.role, w.level)} · ${t('Maaş {w}/gün', { w: c(WORKER_ROLE_DEFS[w.role].wages[w.level - 1]) })}`,
        action: { label: `${t('İşe al')} ${c(x.hireFee(w))}`, enabled: true, run: () => x.hire(w.id) },
      });
    }
    if (x.offers.length === 0) info.push(t('Adaylar her sabah Liman Ofisi’ne gelir (Ofis gerekli).'));
  } else if (tab === 1) {
    for (const w of x.staff) {
      const def = WORKER_ROLE_DEFS[w.role];
      const boatName = w.boatId ? (d.fleet.find((b) => b.id === w.boatId)?.name ?? '—') : null;
      const idle = w.idleUntil > d.day() ? t('maaş alamadı, dinleniyor') : w.trainingDay > 0 ? t('eğitimde') : t('çalışıyor');
      rows.push({
        title: `${w.name} · ${roleName(w.role)} ${t('Sv.')}${w.level}`,
        sub: `${roleEffect(w.role, w.level)} · ${idle}${def.boat ? ` · ${boatName ? t('Tekne: {b}', { b: boatName }) : t('Tekneye atanmadı')}` : ''}`,
        action: def.boat
          ? { label: t('Tekne ›'), enabled: d.fleet.length > 0, run: () => x.assign(w.id, nextBoat(d, w.boatId)) }
          : { label: `${t('Eğit')} ${w.level < 5 ? c(x.trainCost(w)) : ''}`, enabled: w.level < 5 && w.trainingDay === 0, run: () => x.train(w.id) },
        alt: { label: t('Çıkar'), enabled: true, run: () => x.fire(w.id) },
      });
    }
  } else {
    for (const r of ROD_ORDER) {
      const def = RODS[r];
      const owned = x.ownedRods.includes(r);
      rows.push({
        title: `🎣 ${rodName(r)}${def.price !== null ? ` · ${c(def.price)}` : ''}`,
        sub: `${pick(def.descTr, def.descEn)} · ${t('Liman Sv.{n}', { n: def.unlockHarborLevel })}`,
        tone: owned ? 'good' : 'normal',
        action: owned
          ? { label: x.rod === r ? t('Elde') : t('Kuşan'), enabled: x.rod !== r, run: () => (x.equipRod(r) ? null : '') }
          : { label: def.price === null ? t('Üretilir') : t('Satın al'), enabled: def.price !== null, run: () => x.buyRod(r) },
      });
    }
  }
  return { title: t('Liman Ofisi'), tabs, chips: [], info, rows, empty: t('Kimse yok.') };
}

function nextBoat(d: ScreenDeps, current: string | null): string | null {
  const ids = d.fleet.map((b) => b.id);
  if (ids.length === 0) return null;
  const i = current ? ids.indexOf(current) : -1;
  return i + 1 < ids.length ? ids[i + 1] : null;
}

export function roleEffect(role: keyof typeof WORKER_ROLE_DEFS, level: number): string {
  const e = WORKER_ROLE_DEFS[role].effect[level - 1];
  const pct = (v: number): string => `%${Math.round(v * 100)}`;
  switch (role) {
    case 'fisher':
      return t('Ambar +{p}, nadir şansı artar', { p: pct(e) });
    case 'crew':
      return t('Sefer {p} kısa, yakıt %10 az', { p: pct(e) });
    case 'seller':
      return t('Tezgâh kapasitesi +{p}', { p: pct(e) });
    case 'porter':
      return t('Depo +{n} birim', { n: e });
    case 'artisan':
      return t('Üretim ve işleme {p} hızlı', { p: pct(e) });
    case 'trader':
      return t('Ticaret fiyatı +{p}', { p: pct(e) });
  }
}

// ── Workshop (GDD 21 §21.15) ─────────────────────────────────────────────────

const CRAFT_CATS = ['fishing', 'nets', 'boat', 'harbor', 'explore', 'collection'] as const;
const CAT_LABEL: Readonly<Record<(typeof CRAFT_CATS)[number], string>> = {
  fishing: 'Balıkçılık',
  nets: 'Ağlar',
  boat: 'Tekne',
  harbor: 'Liman',
  explore: 'Keşif',
  collection: 'Koleksiyon',
};

function queueLines(d: ScreenDeps, kind: 'craft' | 'process'): string {
  const q = d.ext.queue.filter((j) => j.kind === kind);
  if (q.length === 0) return t('Kuyruk boş.');
  return q
    .map((j) => `${kind === 'craft' ? d.ext.recipeName(j.what) : jobName(j.what)} ${Math.round(d.ext.jobProgress(j) * 100)}% (${d.ext.jobSecondsLeft(j)} sn)`)
    .join(' · ');
}

function jobName(what: string): string {
  const [m, sp, n] = what.split(':');
  return `${n} × ${speciesName(sp)} (${pick(METHOD_NAME[m as ProcessMethod].tr, METHOD_NAME[m as ProcessMethod].en)})`;
}

function workshopScreen(d: ScreenDeps, s: ScreenState): ScreenModel {
  const x = d.ext;
  const cat = CRAFT_CATS[Math.min(s.chip, CRAFT_CATS.length - 1)];
  const rows: RowModel[] = [];
  for (const r of RECIPES.filter((rc) => rc.category === cat)) {
    const known = x.knowsRecipe(r.id);
    const err = x.craftCheck(r.id);
    const inputs = Object.entries(r.inputs)
      .map(([id, n]) => (n === 0 ? `${itemName(id)} (${t('gerekli, harcanmaz')})` : `${n} ${itemName(id)} (${x.items.count(id)})`))
      .join(', ');
    rows.push({
      title: known ? `${x.recipeName(r.id)}${r.qty > 1 ? ` ×${r.qty}` : ''}` : `🔒 ${t('Bilinmeyen tarif')}`,
      sub: known ? `${inputs} + ${c(r.coins)} · ${x.craftMinutes(r)} ${t('oyun dk')}${err ? ` — ${err}` : ''}` : t('Kasabalıların görevleriyle öğrenilir.'),
      tone: known ? (err ? 'normal' : 'good') : 'dim',
      action: { label: t('Üret'), enabled: known && err === null, run: () => x.craft(r.id) },
    });
  }
  const jobs = x.queue.filter((j) => j.kind === 'craft');
  for (const j of jobs) rows.unshift({ title: `⏳ ${x.recipeName(j.what)}`, bar: x.jobProgress(j), right: `${x.jobSecondsLeft(j)} sn`, action: { label: t('İptal'), enabled: true, run: () => x.cancel(j.id) } });
  return {
    title: t('Zanaat Atölyesi'),
    tabs: [],
    chips: CRAFT_CATS.map((k) => t(CAT_LABEL[k])),
    info: [t('Yuva {n}/{cap} · {q}', { n: jobs.length, cap: x.craftSlots(), q: queueLines(d, 'craft') })],
    rows,
  };
}

// ── Processing plant (GDD 21 §21.16) ─────────────────────────────────────────

const METHODS: readonly ProcessMethod[] = ['clean', 'fillet', 'dried', 'salted', 'smoked', 'canned'];

function plantScreen(d: ScreenDeps, s: ScreenState): ScreenModel {
  const x = d.ext;
  const m = METHODS[Math.min(s.chip, METHODS.length - 1)];
  const rows: RowModel[] = [];
  const jobs = x.queue.filter((j) => j.kind === 'process');
  for (const j of jobs) rows.push({ title: `⏳ ${jobName(j.what)}`, bar: x.jobProgress(j), right: `${x.jobSecondsLeft(j)} sn`, action: { label: t('İptal'), enabled: true, run: () => x.cancel(j.id) } });
  for (const sp of ALL_SPECIES) {
    const have = d.depot.count(sp.id);
    if (have <= 0 || sp.rarity === 'legendary') continue;
    const n = Math.min(10, have);
    const err = x.processCheck(m, sp.id, n);
    const mats = Object.entries(processMaterials(m, sp, n))
      .map(([id, k]) => `${k} ${itemName(id)}`)
      .join(', ');
    rows.push({
      title: `${speciesName(sp.id)} ×${have}`,
      sub: `${t('Ürün değeri ~{v}/adet', { v: c(productValue(m, sp)) })}${mats ? ` · ${mats}` : ''} · ${PROCESS_MINUTES[m]} ${t('oyun dk')}${err ? ` — ${err}` : ''}`,
      tone: err ? 'dim' : 'normal',
      action: { label: `${t('İşle')} ×${n}`, enabled: err === null, run: () => x.process(m, sp.id, n) },
    });
  }
  return {
    title: t('Balık İşleme Tesisi'),
    tabs: [],
    chips: METHODS.map((k) => pick(METHOD_NAME[k].tr, METHOD_NAME[k].en)),
    info: [t('Ürünler ambara gider ve limanlarda satılır. Yuva {n}/{cap}.', { n: jobs.length, cap: x.plantSlots() })],
    rows,
    empty: t('Depoda işlenecek balık yok.'),
  };
}
