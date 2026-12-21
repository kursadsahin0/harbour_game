import { DEFAULT_LANGUAGE, isLang, setLanguage, type Lang } from '../i18n';

/**
 * Player settings (GDD 21 §21.18–21.20, decision D-P15-10): language, volumes, mute and the
 * tutorial. Kept apart from the game save, in their own localStorage key, so a reset save keeps
 * the language and a broken settings entry never touches the game. Unknown or broken values fall
 * back to the defaults one by one.
 */
export const SETTINGS_KEY = 'lastharbor.settings.v1';

export interface SettingsData {
  readonly lang: Lang;
  /** 0–1 each. */
  readonly master: number;
  readonly music: number;
  readonly sfx: number;
  readonly ambience: number;
  readonly muted: boolean;
}

export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEFAULT_SETTINGS: Omit<SettingsData, 'lang'> = { master: 0.8, music: 0.5, sfx: 0.8, ambience: 0.6, muted: false };

const clamp01 = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, Math.round(v * 10) / 10)) : d);

export function readSettings(raw: string | null): SettingsData {
  let o: Record<string, unknown> = {};
  try {
    const p = raw ? JSON.parse(raw) : null;
    if (p && typeof p === 'object' && !Array.isArray(p)) o = p as Record<string, unknown>;
  } catch {
    o = {};
  }
  return {
    lang: isLang(o.lang) ? o.lang : DEFAULT_LANGUAGE,
    master: clamp01(o.master, DEFAULT_SETTINGS.master),
    music: clamp01(o.music, DEFAULT_SETTINGS.music),
    sfx: clamp01(o.sfx, DEFAULT_SETTINGS.sfx),
    ambience: clamp01(o.ambience, DEFAULT_SETTINGS.ambience),
    muted: o.muted === true,
  };
}

export class Settings {
  private data: SettingsData;
  private readonly listeners = new Set<(s: SettingsData) => void>();

  constructor(private readonly store: KeyValue | null) {
    let raw: string | null = null;
    try {
      raw = store?.getItem(SETTINGS_KEY) ?? null;
    } catch {
      raw = null;
    }
    this.data = readSettings(raw);
    setLanguage(this.data.lang);
  }

  get value(): SettingsData {
    return this.data;
  }

  onChange(l: (s: SettingsData) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  set(patch: Partial<SettingsData>): void {
    this.data = readSettings(JSON.stringify({ ...this.data, ...patch }));
    if (patch.lang) setLanguage(this.data.lang);
    try {
      this.store?.setItem(SETTINGS_KEY, JSON.stringify(this.data));
    } catch {
      // Storage full or blocked: the settings still apply for this session.
    }
    for (const l of [...this.listeners]) l(this.data);
  }

  /** Volume 0–1 of a channel after master and mute. */
  gain(channel: 'music' | 'sfx' | 'ambience'): number {
    return this.data.muted ? 0 : this.data.master * this.data[channel];
  }
}

let shared: Settings | null = null;

/** The game's settings (one per page). */
export function gameSettings(): Settings {
  if (!shared) {
    let store: KeyValue | null = null;
    try {
      store = typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
      store = null;
    }
    shared = new Settings(store);
  }
  return shared;
}
