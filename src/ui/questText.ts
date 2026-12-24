import { DAILY_TIER_TR, QUEST_STATUS_TR, type ObjectiveDef, type QuestReward } from '../data/quests';
import type { DailyQuestView } from '../systems/DailyQuestSystem';
import { speciesOf } from '../systems/FishInventory';
import type { BoardOrder, OrderQuote } from '../systems/OrderBoardSystem';
import { fractionDone } from '../systems/questProgress';
import type { StoryQuestView } from '../systems/QuestSystem';
import { formatCoins, formatMultiplier } from './format';

/**
 * Words for the quest screens, as pure functions (tested without Phaser). Turkish UI text.
 */
export function rewardText(r: QuestReward): string {
  const parts: string[] = [];
  if (r.coins > 0) parts.push(`${formatCoins(r.coins)} ₵`);
  if (r.stars > 0) parts.push(`${formatCoins(r.stars)} ★`);
  return parts.length > 0 ? parts.join(' · ') : '—';
}

export interface ObjectiveLine {
  readonly text: string;
  readonly count: string;
  readonly fraction: number;
  readonly done: boolean;
}

export function objectiveLine(o: ObjectiveDef, progress: number): ObjectiveLine {
  const p = Math.max(0, Math.min(o.amount, progress));
  const done = p >= o.amount;
  let count: string;
  if (o.kind === 'reachLevel') count = `Sv.${p}/${o.amount}`;
  else if (o.kind === 'earn') count = `${formatCoins(p)}/${formatCoins(o.amount)} ₵`;
  else if (o.kind === 'build' || o.kind === 'license' || (o.kind === 'buy' && o.amount === 1)) count = done ? '✓' : '—';
  else if (o.kind === 'upgrade') count = `Sv.${p}/${o.amount}`;
  else count = `${p}/${o.amount}`;
  return { text: o.labelTr, count, fraction: o.amount > 0 ? p / o.amount : 1, done };
}

export type TobiasAction = 'accept' | 'claim' | 'close';

export interface TobiasScreen {
  readonly speech: string;
  readonly title: string | null;
  readonly status: string | null;
  readonly description: string | null;
  /** Directions while the quest is still to do, in the free second objective row. */
  readonly howTo: string | null;
  readonly objectives: readonly ObjectiveLine[];
  readonly reward: string | null;
  readonly unlock: string | null;
  readonly button: string;
  readonly action: TobiasAction;
}

/** The quest's directions, until its objective is done. */
export function howToLine(view: StoryQuestView): string | null {
  const todo = view.status === 'available' || view.status === 'in-progress';
  return todo && view.def.objectives.length === 1 ? (view.def.howToTr ?? null) : null;
}

/** What Tobias says and offers for the current story quest. */
export function tobiasScreen(view: StoryQuestView | null): TobiasScreen {
  if (!view) {
    return {
      speech: 'Fener yanıyor. Gerisi senin elinde, evlat.',
      title: null,
      status: null,
      description: null,
      howTo: null,
      objectives: [],
      reward: null,
      unlock: null,
      button: 'Kapat',
      action: 'close',
    };
  }
  const def = view.def;
  const objectives = def.objectives.map((o, i) => objectiveLine(o, view.progress[i] ?? 0));
  const base = {
    title: `${def.step}. ${def.titleTr}`,
    status: QUEST_STATUS_TR[view.status],
    description: def.descTr,
    howTo: howToLine(view),
    objectives,
    reward: `Ödül: ${rewardText(def.reward)}`,
    unlock: def.unlockTr ? `Açılır: ${def.unlockTr}` : null,
  };
  switch (view.status) {
    case 'available':
      return { ...base, speech: def.offerTr, button: 'Görevi al', action: 'accept' };
    case 'in-progress':
      return { ...base, speech: 'İşin bitince gel. Liman bekler.', button: 'Tamam', action: 'close' };
    case 'completed':
      return { ...base, speech: def.doneTr, button: `Ödülü al · ${rewardText(def.reward)}`, action: 'claim' };
    case 'locked':
      return { ...base, speech: `Liman biraz daha büyümeli. ${view.lockReason ?? ''}`.trim(), button: 'Tamam', action: 'close' };
    default:
      return { ...base, speech: def.doneTr, button: 'Kapat', action: 'close' };
  }
}

export interface DailyRow {
  readonly tier: string;
  readonly text: string;
  readonly count: string;
  readonly fraction: number;
  readonly reward: string;
  readonly button: string;
  readonly canClaim: boolean;
}

export function dailyRow(q: DailyQuestView): DailyRow {
  const line = objectiveLine(q.def.objective, q.progress);
  return {
    tier: DAILY_TIER_TR[q.tier],
    text: q.def.objective.labelTr,
    count: line.count,
    fraction: line.fraction,
    reward: rewardText(q.reward),
    button: q.status === 'claimed' ? 'Alındı' : q.status === 'completed' ? 'Topla' : `${Math.round(line.fraction * 100)}%`,
    canClaim: q.status === 'completed',
  };
}

/** Short HUD lines: the story quest and the dailies done today. */
export function trackerLines(story: StoryQuestView | null, dailies: readonly DailyQuestView[]): { story: string; storyFraction: number; daily: string | null } {
  let storyLine: string;
  let fraction = 0;
  if (!story) {
    storyLine = 'Hikâye tamamlandı';
    fraction = 1;
  } else if (story.status === 'available') {
    storyLine = `! ${story.def.titleTr} — Tobias'la konuş`;
  } else if (story.status === 'completed') {
    storyLine = `✓ ${story.def.titleTr} — Tobias'a dön`;
    fraction = 1;
  } else if (story.status === 'locked') {
    storyLine = `${story.def.titleTr} — ${story.lockReason ?? 'kilitli'}`;
  } else {
    const first = story.def.objectives.findIndex((o, i) => (story.progress[i] ?? 0) < o.amount);
    const i = first < 0 ? 0 : first;
    storyLine = `${story.def.titleTr} · ${objectiveLine(story.def.objectives[i], story.progress[i] ?? 0).count}`;
    fraction = fractionDone(story.def.objectives, story.progress);
  }
  const done = dailies.filter((d) => d.status !== 'in-progress').length;
  const ready = dailies.filter((d) => d.status === 'completed').length;
  const daily = dailies.length === 0 ? null : `Günlük ${done}/${dailies.length}${ready > 0 ? ` · ${ready} Topla` : ''}`;
  return { story: storyLine, storyFraction: fraction, daily };
}

export interface OrderLineText {
  readonly speciesId: string;
  readonly text: string;
  readonly enough: boolean;
}

export interface OrderCardText {
  readonly merchant: string;
  readonly lines: readonly OrderLineText[];
  readonly reward: string;
  readonly days: string;
  readonly button: string;
  readonly canDeliver: boolean;
}

/** One order card: requested fish against the depot, reward and time left. */
export function orderCard(order: BoardOrder, quote: OrderQuote, stock: (speciesId: string) => number, armed: boolean): OrderCardText {
  const lines = order.lines.map((l) => {
    const have = stock(l.speciesId);
    return { speciesId: l.speciesId, text: `${l.quantity} ${speciesOf(l.speciesId).nameTr} · depo ${have}`, enough: have >= l.quantity };
  });
  const reward = `${formatCoins(order.reward)} ₵ · ~${formatCoins(quote.stars)} ★ · ${formatMultiplier(order.premium)}`;
  const days = order.daysLeft <= 1 ? 'Son gün' : `${order.daysLeft} gün kaldı`;
  if (!quote.ok) {
    return { merchant: order.merchant, lines, reward, days, button: quote.reason === 'not-enough-fish' ? 'Balık eksik' : 'Teslim edilemez', canDeliver: false };
  }
  return { merchant: order.merchant, lines, reward, days, button: armed ? `Onayla · ${formatCoins(order.reward)} ₵` : 'Teslim et', canDeliver: true };
}

export function historyLine(order: BoardOrder): string {
  const what = order.lines.map((l) => `${l.quantity} ${speciesOf(l.speciesId).nameTr}`).join(' + ');
  return `✓ ${order.merchant} · ${what} · ${formatCoins(order.reward)} ₵`;
}
