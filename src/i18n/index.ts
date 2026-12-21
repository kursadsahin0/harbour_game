import { englishOf, translateToEnglish } from './render';

/**
 * Localization (GDD 21 §21.19). The source text is Turkish: `t('Depo dolu')` returns it as it is in
 * Turkish and looks it up in the English table otherwise. Placeholders are written `{name}` and
 * filled from `params`. A missing English entry falls back to the Turkish text (never an empty
 * string) and is reported once in development; `i18n.test.ts` keeps the table complete.
 *
 * Pure TypeScript, no Phaser: rules and data can call it, and tests can switch the language.
 */
export type Lang = 'tr' | 'en';
export const LANGUAGES: readonly Lang[] = ['tr', 'en'];

let current: Lang = 'tr';
const listeners = new Set<(lang: Lang) => void>();
const reported = new Set<string>();

export function getLanguage(): Lang {
  return current;
}

export function isLang(value: unknown): value is Lang {
  return value === 'tr' || value === 'en';
}

/** Changes the language and tells the listeners (the UI scene redraws itself). */
export function setLanguage(lang: Lang): void {
  if (!isLang(lang) || lang === current) return;
  current = lang;
  for (const l of [...listeners]) l(lang);
}

export function onLanguageChange(listener: (lang: Lang) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The language of a new player: always Turkish (D-P15-17), whatever the browser language. English
 * is the player's own choice in Journal → Settings, and that choice is kept (settings key).
 */
export const DEFAULT_LANGUAGE: Lang = 'tr';

export type Params = Readonly<Record<string, string | number>>;

/** Translates a Turkish source text and fills `{placeholders}`. */
export function t(source: string, params?: Params): string {
  let text = source;
  if (current === 'en') {
    const en = englishOf(source);
    if (en !== undefined) text = en;
    else if (source !== '' && !reported.has(source)) {
      reported.add(source);
      if (import.meta.env?.DEV) console.warn('[i18n] missing EN:', source);
    }
  }
  return params ? fill(text, params) : text;
}

/** A text about to be drawn: as it is in Turkish, through the English tables otherwise (render.ts). */
export function renderText(text: string): string {
  return current === 'en' ? translateToEnglish(text) : text;
}

/** Picks one of two given texts (data that already carries both languages, e.g. fish names). */
export function pick(tr: string, en: string): string {
  return current === 'en' ? en : tr;
}

export function fill(text: string, params: Params): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => (key in params ? String(params[key]) : whole));
}

