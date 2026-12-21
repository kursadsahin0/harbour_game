import { ALL_SPECIES_EXT, speciesName } from './species';
import { pick } from '../../i18n';

/**
 * Items of the expansion (GDD 21 §21.12–21.16): trade goods and materials, tools, gear,
 * consumables, boat parts, relics, map fragments and processed products. Tuning v1: numbers here.
 *
 * `units` is the room one piece takes in the item hold; key items (tools, relics, fragments,
 * fleet parts) take none and are unique. Processed products have ids `p:<method>:<speciesId>`.
 */
export type ItemCategory = 'material' | 'tool' | 'gear' | 'consumable' | 'part' | 'relic' | 'fragment' | 'product';

export interface ItemDef {
  readonly id: string;
  readonly nameTr: string;
  readonly nameEn: string;
  readonly category: ItemCategory;
  /** Reference value, ₵ per piece: trade prices and rewards are worked out from it. */
  readonly value: number;
  readonly units: number;
  /** Key items are unique: owning one is enough, a second is never given. */
  readonly unique: boolean;
  readonly descTr: string;
  readonly descEn: string;
}

function item(
  id: string,
  nameTr: string,
  nameEn: string,
  category: ItemCategory,
  value: number,
  units: number,
  descTr: string,
  descEn: string,
): ItemDef {
  const unique = category === 'tool' || category === 'relic' || category === 'fragment' || category === 'gear';
  return { id, nameTr, nameEn, category, value, units: unique ? 0 : units, unique, descTr, descEn };
}

export const ITEMS: readonly ItemDef[] = [
  // Trade goods and materials.
  item('timber', 'Kereste', 'Timber', 'material', 8, 1, 'Tekne ve bina işleri için düzgün tahta.', 'Planed boards for boats and buildings.'),
  item('rope', 'Halat', 'Rope', 'material', 6, 1, 'Kenevir halat. Ağ ve donanımın temeli.', 'Hemp rope, the start of every net and rig.'),
  item('tar', 'Katran', 'Tar', 'material', 10, 1, 'Gövde kaplamak ve ipleri korumak için.', 'Seals hulls and protects ropes.'),
  item('shell', 'Deniz Kabuğu', 'Seashell', 'material', 4, 1, 'Sandpiper sahillerinden renkli kabuklar.', 'Bright shells from the Sandpiper beaches.'),
  item('glassFloat', 'Cam Şamandıra', 'Glass Float', 'material', 12, 1, 'Ağları yüzdüren eski cam toplar.', 'Old glass balls that keep nets afloat.'),
  item('metalScrap', 'Hurda Metal', 'Scrap Metal', 'material', 9, 1, 'Kayalıklarda ve batıklarda bulunan demir parçaları.', 'Iron bits from the rocks and the wrecks.'),
  item('ice', 'Buz', 'Ice', 'material', 5, 1, 'Crowhead mağaralarından kesilmiş buz.', 'Ice cut from the Crowhead caves.'),
  item('salt', 'Tuz', 'Salt', 'material', 3, 1, 'Saltmere tuzlalarından. Tuzlama için şart.', 'From the Saltmere pans. Needed for salting.'),
  item('tin', 'Teneke', 'Tin', 'material', 7, 1, 'Konserve kutuları için ince levha.', 'Thin sheet for canning.'),
  item('cloth', 'Yelken Bezi', 'Sailcloth', 'material', 9, 1, 'Sağlam dokuma bez.', 'Tough woven cloth.'),
  item('driftwood', 'Dalgaodunu', 'Driftwood', 'material', 3, 1, 'Kıyıya vuran tuzlu odun.', 'Salt-cured wood washed ashore.'),
  item('fishOil', 'Balık Yağı', 'Fish Oil', 'material', 14, 1, 'İşleme artığından süzülür.', 'Pressed from processing leftovers.'),
  item('pearl', 'İnci', 'Pearl', 'material', 90, 1, 'Nadir bir istiridyeden çıkmış.', 'From a rare oyster.'),
  // Tools (key items).
  item('grapple', 'Kanca', 'Grapple Hook', 'tool', 60, 0, 'Sığ batıklardan eşya çeker.', 'Pulls things out of shallow wrecks.'),
  item('divingGear', 'Dalış Takımı', 'Diving Gear', 'tool', 400, 0, 'Derin batıklara inmek için.', 'For diving to the deep wrecks.'),
  item('shovel', 'Kürek', 'Shovel', 'tool', 80, 0, 'Hazine kazmak için.', 'For digging up treasure.'),
  item('spyglass', 'Dürbün', 'Spyglass', 'tool', 220, 0, 'Keşif noktalarını iki kat uzaktan görür.', 'Spots points of interest from twice as far.'),
  // Gear (permanent).
  item('sturdyLine', 'Sağlam Misina', 'Sturdy Line', 'gear', 150, 0, 'Mücadelede bir vuruş az gerekir.', 'One tap fewer in every fight.'),
  // Consumables.
  item('luxuryBait', 'Lüks Yem', 'Fancy Bait', 'consumable', 25, 1, 'Sonraki 10 atışta Rare+ ×1,25.', 'Rare+ ×1.25 on the next 10 casts.'),
  item('repairKit', 'Tamir Kiti', 'Repair Kit', 'consumable', 60, 1, 'Bir teknenin dayanıklılığına +%40.', '+40% condition to one boat.'),
  // Boat and harbor parts.
  item('netBundle', 'Ağ Takımı', 'Net Bundle', 'part', 120, 1, 'Ağ yükseltmesi Sv.2 ve Sv.3 için.', 'Needed for net upgrades level 2 and 3.'),
  item('reinforcedPlating', 'Takviye Kaplama', 'Reinforced Plating', 'part', 180, 1, 'Bir teknenin sefer aşınmasını yarıya indirir.', 'Halves one boat’s wear per trip.'),
  item('brassPropeller', 'Pirinç Pervane', 'Brass Propeller', 'part', 450, 1, 'Motor yükseltmesi Sv.3 için.', 'Needed for engine upgrade level 3.'),
  item('barrel', 'Fıçı', 'Barrel', 'part', 30, 1, 'İşleme Tesisi Sv.2 için.', 'Needed for Processing Plant level 2.'),
  item('iceChest', 'Buz Sandığı', 'Ice Chest', 'part', 70, 1, 'Ticaret Merkezi Sv.2 için.', 'Needed for Trade House level 2.'),
  item('stormSail', 'Fırtına Yelkeni', 'Storm Sail', 'relic', 0, 0, 'Filo: yağmurda sefer süresi −%10.', 'Fleet: trips 10% shorter in rain.'),
  item('goldenNet', 'Altın Ağ', 'Golden Net', 'relic', 0, 0, 'Filo nadirliği ×1,05.', 'Fleet rarity ×1.05.'),
  item('goldenHook', 'Altın Olta Kancası', 'Golden Hook', 'relic', 0, 0, 'Bütün nadir balıkları yakalayana verilir.', 'Awarded for catching every rare fish.'),
  item('fishTrophy', 'Balık Trofesi', 'Fish Trophy', 'relic', 0, 0, 'Rekor bir balığın tahta kalkan üstünde hatırası.', 'A record catch mounted on an oak shield.'),
  // Relics: wrecks, points of interest, treasure (collection).
  item('relicCompass', 'Eski Pusula', 'Old Compass', 'relic', 0, 0, 'Hâlâ kuzeyi gösteriyor, ama hangi kuzeyi?', 'Still points north — but which north?'),
  item('relicBell', 'Gemi Çanı', 'Ship’s Bell', 'relic', 0, 0, '“Marigold” yazıyor. Pas tutmuş ama çalıyor.', 'It reads “Marigold”. Rusty, but it rings.'),
  item('relicFigurehead', 'Pruva Heykeli', 'Figurehead', 'relic', 0, 0, 'Tahta bir deniz kızı, gözleri hâlâ parlak.', 'A wooden mermaid whose eyes still shine.'),
  item('relicLogbook', 'Kaptan Defteri', 'Captain’s Log', 'relic', 0, 0, 'Son sayfada bir koordinat ve bir çarpı var.', 'The last page shows a bearing and a cross.'),
  item('relicLantern', 'Pirinç Fener', 'Brass Lantern', 'relic', 0, 0, 'Fenerci ailesinin armasını taşıyor.', 'It bears the lighthouse keepers’ crest.'),
  item('relicCoin', 'Gümüş Sikke', 'Silver Coin', 'relic', 0, 0, 'Saltmere darphanesinin eski bir sikkesi.', 'An old coin from the Saltmere mint.'),
  item('relicAmulet', 'Kabuk Muska', 'Shell Amulet', 'relic', 0, 0, 'Sandpiper balıkçılarının uğuru.', 'A Sandpiper fishers’ charm.'),
  item('relicSpyglass', 'Kırık Dürbün', 'Cracked Spyglass', 'relic', 0, 0, 'Merceği kırık, gövdesi gümüş.', 'Its lens is cracked, its body is silver.'),
  item('relicAnchor', 'Minyatür Çapa', 'Tiny Anchor', 'relic', 0, 0, 'Bir çocuğun oyuncağı olabilir mi?', 'Could it have been a child’s toy?'),
  item('relicMap', 'Deri Harita', 'Leather Chart', 'relic', 0, 0, 'Kıyı çizgileri bugünkünden farklı.', 'The coastlines are not the ones we know.'),
  item('relicCrown', 'Tuz Kralı Tacı', 'Salt King’s Crown', 'relic', 0, 0, 'Tuz kristallerinden örülmüş bir taç.', 'A crown woven from salt crystals.'),
  item('relicPearlBox', 'İnci Kutusu', 'Pearl Casket', 'relic', 0, 0, 'Sedef kaplı küçük bir kutu.', 'A small mother-of-pearl box.'),
  item('relicIdol', 'Fırtına Tılsımı', 'Storm Idol', 'relic', 0, 0, 'Grey Wind denizcilerinin taş tılsımı.', 'A Grey Wind sailors’ stone charm.'),
  item('relicLetter', 'Şişedeki Mektup', 'Letter in a Bottle', 'relic', 0, 0, '“Hazinemi bulan, ona iyi baksın.”', '“Whoever finds my treasure, look after it.”'),
  item('relicFeather', 'Kuzgun Tüyü Kalem', 'Raven Quill', 'relic', 0, 0, 'Crowhead’in eski kâtibinden.', 'From Crowhead’s old scribe.'),
  // Treasure map fragments.
  ...[1, 2, 3].flatMap((m) =>
    ['a', 'b', 'c'].map((p) =>
      item(`map${m}${p}`, `Harita ${m} · Parça ${p.toUpperCase()}`, `Map ${m} · Piece ${p.toUpperCase()}`, 'fragment', 0, 0, 'Üç parça bir araya gelince yer belli olur.', 'Three pieces together show the place.'),
    ),
  ),
];

const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));

/** Processing methods (GDD 21 §21.16). */
export type ProcessMethod = 'clean' | 'fillet' | 'dried' | 'salted' | 'smoked' | 'canned';
export const PROCESS_METHODS: readonly ProcessMethod[] = ['clean', 'fillet', 'dried', 'salted', 'smoked', 'canned'];

export const METHOD_NAME: Readonly<Record<ProcessMethod, { readonly tr: string; readonly en: string }>> = {
  clean: { tr: 'Temizlenmiş', en: 'Cleaned' },
  fillet: { tr: 'Fileto', en: 'Fillet' },
  dried: { tr: 'Kurutulmuş', en: 'Dried' },
  salted: { tr: 'Tuzlanmış', en: 'Salted' },
  smoked: { tr: 'Tütsülenmiş', en: 'Smoked' },
  canned: { tr: 'Konserve', en: 'Canned' },
};

/** Value of one product piece per fish unit, × the species' base price. */
export const METHOD_FACTOR: Readonly<Record<ProcessMethod, number>> = {
  clean: 1.15,
  fillet: 1.35,
  dried: 1.45,
  salted: 1.7,
  smoked: 1.85,
  canned: 2.0,
};

export function productId(method: ProcessMethod, speciesId: string): string {
  return `p:${method}:${speciesId}`;
}

export function parseProduct(id: string): { readonly method: ProcessMethod; readonly speciesId: string } | null {
  const m = /^p:([a-z]+):(.+)$/.exec(id);
  if (!m || !(PROCESS_METHODS as readonly string[]).includes(m[1])) return null;
  if (!ALL_SPECIES_EXT.some((s) => s.id === m[2])) return null;
  return { method: m[1] as ProcessMethod, speciesId: m[2] };
}

/** The definition of any item id, products included; undefined for an unknown id. */
export function itemDef(id: string): ItemDef | undefined {
  const known = BY_ID.get(id);
  if (known) return known;
  const p = parseProduct(id);
  if (!p) return undefined;
  const s = ALL_SPECIES_EXT.find((x) => x.id === p.speciesId);
  if (!s) return undefined;
  const name = METHOD_NAME[p.method];
  return {
    id,
    nameTr: p.method === 'fillet' ? `${s.nameTr} ${name.tr}` : `${name.tr} ${s.nameTr}`,
    nameEn: p.method === 'fillet' ? `${s.nameEn} ${name.en}` : `${name.en} ${s.nameEn}`,
    category: 'product',
    value: Math.round(s.baseValue * s.units * METHOD_FACTOR[p.method]),
    units: s.units,
    unique: false,
    descTr: 'İşlenmiş ürün. Ticaret noktalarında satılır.',
    descEn: 'A processed product. Sold at trade posts.',
  };
}

export function isKnownItem(id: string): boolean {
  return itemDef(id) !== undefined;
}

export function itemName(id: string): string {
  const d = itemDef(id);
  return d ? pick(d.nameTr, d.nameEn) : id;
}

export function itemDesc(id: string): string {
  const d = itemDef(id);
  return d ? pick(d.descTr, d.descEn) : '';
}

/** Species name helper re-exported for product lists. */
export { speciesName };
