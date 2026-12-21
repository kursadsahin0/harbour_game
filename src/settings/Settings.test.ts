import { describe, expect, it } from 'vitest';
import { getLanguage } from '../i18n';
import { MemoryStorage } from '../save/LocalSaveAdapter';
import { readSettings, Settings, SETTINGS_KEY } from './Settings';

describe('settings (GDD 21 §21.18–21.19)', () => {
  it('a new player starts in Turkish (D-P15-17) and an English choice is kept across a reload', () => {
    const store = new MemoryStorage();
    const a = new Settings(store);
    expect(a.value.lang).toBe('tr');
    a.set({ lang: 'en', music: 0.3 });
    expect(getLanguage()).toBe('en');
    const b = new Settings(store);
    expect(b.value.lang).toBe('en');
    expect(b.value.music).toBe(0.3);
    b.set({ lang: 'tr' });
  });

  it('reads broken values one by one and never throws', () => {
    // Broken or unknown values fall back to Turkish, never to the browser language.
    expect(readSettings('{not json').lang).toBe('tr');
    expect(readSettings(null).lang).toBe('tr');
    const s = readSettings(JSON.stringify({ lang: 'xx', master: 7, music: 'loud', muted: 'yes' }));
    expect(s).toMatchObject({ lang: 'tr', master: 1, music: 0.5, muted: false });
    expect(readSettings(JSON.stringify({ lang: 'en' })).lang).toBe('en');
  });

  it('mute silences every channel; master scales them', () => {
    const store = new MemoryStorage();
    const s = new Settings(store);
    s.set({ master: 0.5, sfx: 1 });
    expect(s.gain('sfx')).toBe(0.5);
    s.set({ muted: true });
    expect(s.gain('sfx')).toBe(0);
    expect(JSON.parse(store.getItem(SETTINGS_KEY) as string).muted).toBe(true);
    s.set({ lang: 'tr', muted: false });
  });
});
