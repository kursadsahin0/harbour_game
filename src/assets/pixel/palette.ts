/**
 * LAST HARBOR colour palette.
 *
 * Materials with a ramp get three tones: `name` (base), `name+` (lit, top/left
 * edges) and `name-` (shade, bottom/right edges). The light always comes from the
 * top-left, so every sprite shades the same way. Flat colours (water, shadows,
 * glows) have no ramp and are never bevelled.
 *
 * Palette is muted and slightly warm, with saturated accents (boat paint, fish, awnings).
 */

type Ramp = readonly [base: string, lit: string, shade: string];

const RAMPS = {
  hullRed: ['#b8402a', '#e07048', '#7a2519'],
  hullRedDark: ['#7a2519', '#9a3a28', '#4d160f'],
  hullBlue: ['#2f6f94', '#5a9cc2', '#1d4a66'],
  hullBlueDark: ['#1d4a66', '#2b5f80', '#122f42'],
  hullGreen: ['#3f7a4a', '#6aa572', '#285032'],
  hullGreenDark: ['#285032', '#356640', '#1a3620'],
  deck: ['#a8764a', '#cc9a64', '#6e4a2c'],
  cabin: ['#ece2cc', '#fbf5e6', '#b7aa90'],
  roof: ['#3a5a6e', '#5c7f94', '#243a48'],
  roofTile: ['#5b4a3e', '#7a6553', '#3a2e27'],
  glass: ['#2c4f63', '#6ba9c4', '#17303e'],
  rope: ['#c9b48a', '#e8d7a8', '#8f7b55'],
  metal: ['#7c8794', '#b8c3cc', '#4b5560'],
  wood: ['#7c5030', '#a06a3e', '#4f321d'],
  woodDark: ['#5c3a20', '#7d5230', '#3a2213'],
  plank: ['#8a5c34', '#b07c4c', '#5c3b20'],
  pile: ['#4a3322', '#6b4c33', '#2c1e14'],
  stone: ['#7d7364', '#9c9180', '#544c41'],
  sand: ['#c8a86c', '#dcc08a', '#9f8150'],
  /** Greybox ground (P13.3): coastal meadow and the grey cliffs of the Grey Coast. */
  grass: ['#5f7d45', '#7a9a58', '#45602f'],
  cliff: ['#6c7378', '#8d959a', '#4b5156'],
  /** Region looks (P13.7): Sandpiper's pale sand and lush meadow, Grey Wind's shingle, dark
   * basalt and cold heath, the Far Waters' moss. */
  sandPale: ['#dcc596', '#ecdcb4', '#b49f72'],
  shingle: ['#8f8574', '#aaa08c', '#6a6254'],
  basalt: ['#4d5359', '#6a7177', '#33383d'],
  heath: ['#5d6a45', '#76805a', '#434d31'],
  grassLush: ['#5f8a42', '#7ba856', '#44682e'],
  moss: ['#4f7450', '#6a8f66', '#385638'],
  /** Ambience details (P13.7): heather on the cold heath, lagoon coral, and the jetty woods of
   * the island ports (sun-bleached at Sandpiper, tarred and weathered at Crowhead). */
  heather: ['#7d5a86', '#9c78a4', '#5a3f62'],
  coral: ['#d0705a', '#ec9a80', '#9a4a3a'],
  bleach: ['#b8a585', '#d4c4a2', '#8a7a5e'],
  tarred: ['#5e4a3a', '#76604c', '#3e3026'],
  cloth: ['#c4452e', '#e8705a', '#82291b'],
  cloth2: ['#efe6d2', '#fffaf0', '#b9ad96'],
  skin: ['#e0a882', '#f2c9a8', '#b07c5c'],
  hair: ['#8a2a1c', '#b8482e', '#5a1810'],
  net: ['#3a4a4a', '#5b6e6c', '#24302f'],
  buoy: ['#d0502f', '#f08a5a', '#8a2e1a'],
  fish: ['#b9c7cf', '#e4eef3', '#7d8d96'],
  fishOrange: ['#e7893a', '#f6b273', '#a25a1f'],
  fishBlue: ['#4a86ad', '#7fb4d2', '#2c5a78'],
  fishRed: ['#d9603f', '#f09070', '#8f3420'],
  fishGold: ['#f0c24a', '#ffe28a', '#b88a26'],
  fishGrey: ['#6f7c78', '#9aa6a1', '#444f4c'],
} satisfies Record<string, Ramp>;

export type RampName = keyof typeof RAMPS;

const FLAT = {
  outline: '#241a16',
  shadow: 'rgba(6,32,42,0.45)',
  shadowSoft: 'rgba(6,32,42,0.22)',
  glow1: 'rgba(255,224,140,0.75)',
  glow2: 'rgba(255,200,100,0.35)',
  glow3: 'rgba(255,190,90,0.12)',
  vignette: 'rgba(8,20,28,0.6)',
  vignetteSoft: 'rgba(8,20,28,0.28)',
  water0: '#0e4d5e',
  water1: '#11607a',
  water2: '#17748a',
  water3: '#1f8c9c',
  water4: '#2fa6a8',
  /** Deep water (P13.3): the open sea beyond the shallows, darker than the harbor water. */
  deep0: '#082f3e',
  deep1: '#0b3a4d',
  deep2: '#0f475c',
  deep3: '#14556a',
  deep4: '#1c6577',
  /** Region shallows (P13.7): Sandpiper's turquoise lagoon, Grey Wind's cold grey-green,
   * the Far Waters' clear blue. Same five-band order as water0..4. */
  lagoon0: '#12606a',
  lagoon1: '#177a84',
  lagoon2: '#1f949a',
  lagoon3: '#2cadaa',
  lagoon4: '#45c6b8',
  cold0: '#123f4c',
  cold1: '#184e5e',
  cold2: '#215e6c',
  cold3: '#2d6e7a',
  cold4: '#3f8088',
  far0: '#0c3f5c',
  far1: '#105070',
  far2: '#176384',
  far3: '#207494',
  far4: '#2f86a2',
  /** Rain streaks and the dark seaweed of the shallows (P13.7). */
  rain: '#b9d2e0',
  /** Cloud shadow (P13.7): drawn at low alpha over the world, so only its shape matters. */
  cloud: '#141e30',
  weed: '#1f5a3e',
  crest: '#8ff0e0',
  foam: '#f0fff8',
} as const;

/** Every colour the art can reference, by material name. */
export const PALETTE: Readonly<Record<string, string>> = (() => {
  const out: Record<string, string> = { ...FLAT };
  for (const name of Object.keys(RAMPS) as RampName[]) {
    const [base, lit, shade] = RAMPS[name];
    out[name] = base;
    out[`${name}+`] = lit;
    out[`${name}-`] = shade;
  }
  return out;
})();

/** Materials that receive automatic light/shade edges. */
export const BEVELABLE: ReadonlySet<string> = new Set(Object.keys(RAMPS));
