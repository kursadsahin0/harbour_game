import { EN_CORE } from './enCore';
import { EN_EXT } from './enExt';

/**
 * Translation at the text boundary (GDD 21 §21.19). The core screens (P01–P13) build Turkish text
 * at run time from data and numbers, so instead of rewriting every one of them, each text drawn on
 * screen goes through `renderText`. With Turkish on it returns the text as it is. In English it
 * tries, in order:
 *
 * 1. the whole text in the tables;
 * 2. line by line;
 * 3. number patterns: every number becomes `#` (`Depo: 3/60` → `Depo: #/#` → `Depot: 3/60`);
 * 4. patterns with `{}` for a nested text, translated by itself (`⛵ {} döndü: # balık …`);
 * 5. pieces between separators (` · `, ` — `, `: `) one by one;
 * 6. a leading icon or mark kept as it is.
 *
 * A text it cannot translate stays Turkish (never empty); `i18n.test.ts` checks that every screen
 * comes out without Turkish. Results are cached.
 */
const NUM_SRC = '(\\d+(?:[.,]\\d+)*)';
const ANY_SRC = '(.+?)';

const EXACT = new Map<string, string>();
interface Pattern {
  readonly re: RegExp;
  /** For each capture: true = a nested text ({}), false = a number (#). */
  readonly kinds: readonly boolean[];
  readonly en: string;
  readonly literal: number;
}
const PATTERNS: Pattern[] = [];

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function addTable(table: Readonly<Record<string, string>>): void {
  for (const [tr, en] of Object.entries(table)) {
    if (!tr.includes('#') && !tr.includes('{}')) {
      EXACT.set(tr, en);
      continue;
    }
    const kinds: boolean[] = [];
    let src = '';
    for (const part of tr.split(/(#|\{\})/)) {
      if (part === '#') {
        src += NUM_SRC;
        kinds.push(false);
      } else if (part === '{}') {
        src += ANY_SRC;
        kinds.push(true);
      } else src += escape(part);
    }
    PATTERNS.push({ re: new RegExp(`^${src}$`, 'u'), kinds, en, literal: tr.replace(/#|\{\}/g, '').length });
  }
}

addTable(EN_CORE);
addTable(EN_EXT);
// Most specific first: more fixed text wins over a looser pattern.
PATTERNS.sort((a, b) => b.literal - a.literal);

/** The English entry for a t() key, or undefined. */
export function englishOf(source: string): string | undefined {
  return EXACT.get(source) ?? EN_EXT[source];
}

const SEPARATORS = ['  ·  ', ' · ', ' — ', ' – ', ': ', ' → ', ', '];
const cache = new Map<string, string>();

export function translateToEnglish(text: string): string {
  if (!text) return text;
  const hit = cache.get(text);
  if (hit !== undefined) return hit;
  const out = translate(text, 0);
  if (cache.size > 4000) cache.clear();
  cache.set(text, out);
  return out;
}

function fillPattern(p: Pattern, caps: readonly string[], depth: number): string {
  const values = caps.map((c, i) => (p.kinds[i] ? translate(c, depth + 1) : c.replace(',', '.')));
  let n = 0;
  return p.en.replace(/\{(\d)\}|#|\{\}/g, (m, idx: string | undefined) => {
    if (idx !== undefined) return values[Number(idx) - 1] ?? m;
    return values[n++] ?? m;
  });
}

function translate(text: string, depth: number): string {
  if (depth > 6) return text;
  const exact = EXACT.get(text);
  if (exact !== undefined) return exact;
  if (text.includes('\n')) return text.split('\n').map((l) => translate(l, depth + 1)).join('\n');
  if (/\p{L}/u.test(text)) {
    for (const p of PATTERNS) {
      if (p.literal === 0) continue;
      const m = p.re.exec(text);
      if (m) return fillPattern(p, m.slice(1), depth);
    }
  }
  for (const sep of SEPARATORS) {
    if (!text.includes(sep)) continue;
    const parts = text.split(sep);
    const done = parts.map((part) => translate(part, depth + 1));
    if (done.some((d, i) => d !== parts[i])) return done.join(sep);
  }
  // A quoted line: the words inside.
  const quoted = /^([“"])([\s\S]+)([”"])$/u.exec(text);
  if (quoted) {
    const inner = translate(quoted[2], depth + 1);
    if (inner !== quoted[2]) return `“${inner}”`;
  }
  // Leading icon or mark, or trailing mark / punctuation.
  const lead = /^([^\p{L}\p{N}"“(]+)(.+)$/u.exec(text);
  if (lead) {
    const rest = translate(lead[2], depth + 1);
    if (rest !== lead[2]) return lead[1] + rest;
  }
  const trail = /^(.+?)([\s.!?:…•)]+)$/u.exec(text);
  if (trail) {
    const head = translate(trail[1], depth + 1);
    if (head !== trail[1]) return head + trail[2];
  }
  return text;
}

/** True when the text still has letters only Turkish uses (the coverage tests' check). */
export function looksTurkish(text: string): boolean {
  return /[çğıöşüÇĞİÖŞÜ]/.test(text.replace(/Türkçe/g, ''));
}
