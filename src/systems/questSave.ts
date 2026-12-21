import type { DailySave } from './DailyQuestSystem';
import type { OrderBoardSave } from './OrderBoardSystem';
import type { StorySave } from './QuestSystem';

/**
 * The quest part of the save (GDD 13: `quests: { storyIndex, storyProgress, daily[], orders[] }`).
 * Plain data with an integer version, JSON-safe, so the full save system (a later phase) can
 * put it under `quests` as it is. Derived values (rewards on screen, progress bars) are not saved.
 */
export const QUEST_SAVE_VERSION = 1;

export interface QuestSaveV1 {
  readonly v: 1;
  readonly day: number;
  readonly story: StorySave;
  readonly daily: DailySave;
  readonly orders: OrderBoardSave;
  /** Reward transaction ids already paid. */
  readonly paid: readonly string[];
}

export type QuestSave = QuestSaveV1;

/** Older versions → current. Empty for now; each new version adds one step (GDD 13). */
const MIGRATIONS: Readonly<Record<number, (data: Record<string, unknown>) => Record<string, unknown>>> = {};

/** Reads a saved blob. Null for anything that is not a quest save this build can read. */
export function readQuestSave(raw: unknown): QuestSave | null {
  if (typeof raw !== 'object' || raw === null) return null;
  let data = raw as Record<string, unknown>;
  let v = data.v;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > QUEST_SAVE_VERSION) return null;
  while (v < QUEST_SAVE_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) return null;
    data = step(data);
    v += 1;
  }
  const ok =
    typeof data.day === 'number' &&
    typeof data.story === 'object' &&
    data.story !== null &&
    Array.isArray((data.story as StorySave).quests) &&
    typeof data.daily === 'object' &&
    data.daily !== null &&
    Array.isArray((data.daily as DailySave).quests) &&
    typeof data.orders === 'object' &&
    data.orders !== null &&
    Array.isArray((data.orders as OrderBoardSave).orders) &&
    Array.isArray(data.paid);
  return ok ? (data as unknown as QuestSave) : null;
}
