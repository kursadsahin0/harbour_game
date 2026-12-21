import type { BuildingId } from '../data/buildings';
import { STORY_QUESTS, type QuestStatus, type StoryQuestDef } from '../data/quests';
import type { GameEvent } from './gameEvents';
import { advance, allMet, type QuestWorld } from './questProgress';
import type { GrantFailure, RewardService } from './RewardService';

/**
 * The story chain (GDD 16.1–16.3): Tobias gives one quest at a time, in the GDD's order.
 * Pure TypeScript; it listens to game events and never calls the other systems, except to pay
 * a claimed reward through RewardService and to open a repair a quest is about.
 *
 * Locked → Yeni (Tobias offers it) → Devam ediyor (accepted) → Tamamlandı → Ödül alındı.
 * Counted objectives grow only while the quest runs; each event key counts once.
 */
export interface QuestUnlocker {
  allowQuestRepair(id: BuildingId): void;
}

export interface StoryQuestView {
  readonly def: StoryQuestDef;
  readonly status: QuestStatus;
  readonly progress: readonly number[];
  /** Why a locked quest is locked, for the UI. */
  readonly lockReason: string | null;
}

export type QuestNotice =
  | { readonly kind: 'completed'; readonly id: string; readonly titleTr: string; readonly questType: 'story' | 'daily' }
  | { readonly kind: 'available'; readonly id: string; readonly titleTr: string; readonly questType: 'story' };

export type AcceptResult = { readonly ok: true } | { readonly ok: false; readonly reason: 'not-available' | 'unknown-quest' };

export type ClaimResult =
  | { readonly ok: true; readonly coins: number; readonly stars: number; readonly next: StoryQuestDef | null }
  | { readonly ok: false; readonly reason: 'not-completed' | 'unknown-quest' | GrantFailure };

export interface StoryQuestSave {
  readonly id: string;
  readonly status: QuestStatus;
  readonly progress: readonly number[];
}

export interface StorySave {
  /** Index of the current quest in the chain (GDD 13: storyIndex), the first one not claimed. */
  readonly storyIndex: number;
  readonly quests: readonly StoryQuestSave[];
}

interface State {
  status: QuestStatus;
  progress: number[];
}

export class QuestSystem {
  private readonly states = new Map<string, State>();
  private readonly handled = new Set<string>();
  private readonly listeners = new Set<(notice: QuestNotice) => void>();
  private changes = 0;

  constructor(
    private readonly world: QuestWorld,
    private readonly rewards: RewardService,
    private readonly unlocker: QuestUnlocker | null = null,
    private readonly defs: readonly StoryQuestDef[] = STORY_QUESTS,
  ) {
    for (const def of defs) {
      this.states.set(def.id, { status: 'locked', progress: def.objectives.map(() => 0) });
    }
    this.refresh();
  }

  /** Grows on every change, so screens redraw only when needed. */
  get version(): number {
    return this.changes;
  }

  get all(): StoryQuestView[] {
    return this.defs.map((def) => this.view(def));
  }

  /** The quest Tobias is about now: the first one not claimed, or null when the chain is done. */
  get current(): StoryQuestView | null {
    const def = this.defs.find((d) => this.state(d.id).status !== 'claimed');
    return def ? this.view(def) : null;
  }

  get claimedCount(): number {
    return this.defs.filter((d) => this.state(d.id).status === 'claimed').length;
  }

  get(id: string): StoryQuestView | null {
    const def = this.defs.find((d) => d.id === id);
    return def ? this.view(def) : null;
  }

  onNotice(listener: (notice: QuestNotice) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** A game event. Each event key is taken once. */
  handle(event: GameEvent): void {
    const id = `${event.type}|${event.key}`;
    if (event.key === '' || this.handled.has(id)) {
      return;
    }
    this.handled.add(id);
    this.step(event);
  }

  /** Re-reads the harbor: level locks and state objectives (a building, a boat, a license). */
  refresh(): void {
    this.step(null);
  }

  /** Tobias hands the quest over. */
  accept(id: string): AcceptResult {
    const def = this.defs.find((d) => d.id === id);
    if (!def) return { ok: false, reason: 'unknown-quest' };
    this.refresh();
    const s = this.state(id);
    if (s.status !== 'available') return { ok: false, reason: 'not-available' };
    s.status = 'in-progress';
    s.progress = def.objectives.map(() => 0);
    if (def.unlocksOnAccept) {
      this.unlocker?.allowQuestRepair(def.unlocksOnAccept.repair);
    }
    this.changes++;
    // State objectives may already be met (a building that already stands).
    this.step(null);
    return { ok: true };
  }

  /** Tobias takes a finished quest back and pays its reward, once. */
  claim(id: string): ClaimResult {
    const def = this.defs.find((d) => d.id === id);
    if (!def) return { ok: false, reason: 'unknown-quest' };
    const s = this.state(id);
    if (s.status !== 'completed') return { ok: false, reason: 'not-completed' };
    const paid = this.rewards.grant(`quest:story:${id}`, def.reward);
    if (!paid.ok) return { ok: false, reason: paid.reason };
    s.status = 'claimed';
    this.changes++;
    this.step(null);
    const next = this.current;
    return { ok: true, coins: paid.coins, stars: paid.stars, next: next ? next.def : null };
  }

  serialize(): StorySave {
    const index = this.defs.findIndex((d) => this.state(d.id).status !== 'claimed');
    return {
      storyIndex: index < 0 ? this.defs.length : index,
      quests: this.defs.map((d) => ({ id: d.id, status: this.state(d.id).status, progress: [...this.state(d.id).progress] })),
    };
  }

  /** Loads saved states. Unknown ids are skipped; repairs opened by accepted quests are opened again. */
  restore(save: StorySave): void {
    for (const q of save.quests) {
      const def = this.defs.find((d) => d.id === q.id);
      const s = this.states.get(q.id);
      if (!def || !s) continue;
      s.status = q.status;
      s.progress = def.objectives.map((o, i) => Math.max(0, Math.min(o.amount, Math.floor(q.progress[i] ?? 0))));
      if (def.unlocksOnAccept && q.status !== 'locked' && q.status !== 'available') {
        this.unlocker?.allowQuestRepair(def.unlocksOnAccept.repair);
      }
      // Claimed rewards stay claimed.
      if (q.status === 'claimed') this.rewards.restorePaid([`quest:story:${q.id}`]);
    }
    this.changes++;
    this.refresh();
  }

  private step(event: GameEvent | null): void {
    let changed = false;
    for (const def of this.defs) {
      const s = this.state(def.id);
      if (s.status === 'locked' || s.status === 'available') {
        const open = this.lockReason(def) === null;
        const next: QuestStatus = open ? 'available' : 'locked';
        if (next !== s.status) {
          s.status = next;
          changed = true;
          if (next === 'available') this.notify({ kind: 'available', id: def.id, titleTr: def.titleTr, questType: 'story' });
        }
      }
      if (s.status === 'in-progress') {
        const progress = advance(def.objectives, s.progress, event, this.world);
        if (progress.some((p, i) => p !== s.progress[i])) {
          s.progress = progress;
          changed = true;
        }
        if (allMet(def.objectives, s.progress)) {
          s.status = 'completed';
          changed = true;
          this.notify({ kind: 'completed', id: def.id, titleTr: def.titleTr, questType: 'story' });
        }
      }
    }
    if (changed) this.changes++;
  }

  private lockReason(def: StoryQuestDef): string | null {
    for (const pre of def.prerequisites) {
      if (this.state(pre).status !== 'claimed') {
        const p = this.defs.find((d) => d.id === pre);
        return `Önce: ${p?.titleTr ?? pre}`;
      }
    }
    if (this.world.harborLevel() < def.minHarborLevel) {
      return `Liman Sv.${def.minHarborLevel} gerekli`;
    }
    return null;
  }

  private view(def: StoryQuestDef): StoryQuestView {
    const s = this.state(def.id);
    return { def, status: s.status, progress: [...s.progress], lockReason: s.status === 'locked' ? this.lockReason(def) : null };
  }

  private state(id: string): State {
    const s = this.states.get(id);
    if (!s) throw new Error(`Unknown quest "${id}"`);
    return s;
  }

  private notify(notice: QuestNotice): void {
    for (const l of [...this.listeners]) l(notice);
  }
}
