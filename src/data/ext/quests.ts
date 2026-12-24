import type { BuildingId } from '../buildings';
import type { NpcId } from './npcs';
import type { HomeRegion } from './species';
import type { RodId } from './rods';
import type { ProcessMethod } from './items';

/**
 * Character quest chains and the hidden quest (GDD 21 §21.7). Each step: an objective, a reward,
 * and texts for the offer, the reminder and the hand-in. A step with `giver: null` completes by
 * itself when its objective is met (hidden quest).
 */
export type Objective =
  | { readonly kind: 'ownRod'; readonly rod: RodId }
  | { readonly kind: 'catchSpecies'; readonly species: string; readonly n: number }
  | { readonly kind: 'catchAny'; readonly n: number }
  | { readonly kind: 'catchRegion'; readonly region: HomeRegion; readonly n: number }
  | { readonly kind: 'sellStall'; readonly n: number }
  | { readonly kind: 'deliverFish'; readonly species: string; readonly n: number }
  | { readonly kind: 'deliverItem'; readonly items: Readonly<Record<string, number>> }
  | { readonly kind: 'build'; readonly building: BuildingId; readonly level: number }
  | { readonly kind: 'upgradeBoat'; readonly n: number }
  | { readonly kind: 'craft'; readonly item: string; readonly n: number }
  | { readonly kind: 'discoverPoi'; readonly n: number }
  | { readonly kind: 'salvage'; readonly n: number; readonly deep: boolean }
  | { readonly kind: 'tradeSell'; readonly coins: number }
  | { readonly kind: 'process'; readonly method: ProcessMethod | null; readonly n: number }
  | { readonly kind: 'haveItems'; readonly items: Readonly<Record<string, number>> }
  | { readonly kind: 'dig'; readonly map: string };

export interface Reward {
  readonly coins?: number;
  readonly stars?: number;
  readonly items?: Readonly<Record<string, number>>;
  readonly recipe?: string;
  readonly rel?: number;
  readonly flag?: string;
}

export interface QuestStep {
  readonly id: string;
  readonly chain: string;
  readonly giver: NpcId | null;
  readonly titleTr: string;
  readonly titleEn: string;
  readonly objective: Objective;
  readonly reward: Reward;
  readonly offerTr: string;
  readonly offerEn: string;
  readonly hintTr: string;
  readonly hintEn: string;
  readonly doneTr: string;
  readonly doneEn: string;
  /** Harbor level needed before the first step is offered. */
  readonly minLevel?: number;
}

export interface ChainDef {
  readonly id: string;
  readonly giver: NpcId | null;
  readonly titleTr: string;
  readonly titleEn: string;
  readonly hidden: boolean;
  /** Flag that opens a hidden chain. */
  readonly startFlag?: string;
  readonly steps: readonly QuestStep[];
}

function step(chain: string, giver: NpcId | null, n: number, s: Omit<QuestStep, 'id' | 'chain' | 'giver'>): QuestStep {
  return { id: `${chain}:${n}`, chain, giver, ...s };
}

export const CHAINS: readonly ChainDef[] = [
  {
    id: 'tobias',
    giver: 'tobias',
    titleTr: 'Yaşlı Boz’un Peşinde',
    titleEn: 'After the Old Gray',
    hidden: false,
    steps: [
      step('tobias', 'tobias', 1, {
        titleTr: 'Daha iyi bir olta',
        titleEn: 'A better rod',
        objective: { kind: 'ownRod', rod: 'fiberglass' },
        reward: { coins: 60, stars: 10, rel: 10 },
        minLevel: 2,
        offerTr: 'O bambu olta dedenden kalma. Liman Ofisi’nden bir fiberglas al, derin sulara hazır ol.',
        offerEn: 'That bamboo rod was your grandfather’s. Get a fiberglass one at the Harbor Office — the deep water is waiting.',
        hintTr: 'Liman Ofisi’ni kur, oradan Fiberglas Olta al.',
        hintEn: 'Build the Harbor Office and buy a Fiberglass Rod there.',
        doneTr: 'İşte bu! Elinde olta değil, söz var artık.',
        doneEn: 'That’s it! Now you hold a promise, not just a rod.',
      }),
      step('tobias', 'tobias', 2, {
        titleTr: 'Mendirekte gece',
        titleEn: 'Night on the breakwater',
        objective: { kind: 'catchSpecies', species: 'conger', n: 1 },
        reward: { stars: 15, items: { sturdyLine: 1 }, rel: 10 },
        offerTr: 'Mığrı gece çıkar, Dış Mendirek’in taşlarından. Bir tane tut, sana sağlam misina vereyim.',
        offerEn: 'Conger come out at night, from the Outer Breakwater stones. Land one and I’ll give you a proper line.',
        hintTr: 'Gece Dış Mendirek’ten (iskelenin dış kenarı) bir Mığrı yakala.',
        hintEn: 'At night, catch a Conger Eel at the Outer Breakwater (the outer edge of the pier).',
        doneTr: 'Eli çabuk bir kaptan oluyorsun. Al, bu misina kopmaz.',
        doneEn: 'Quick hands, captain. Here — this line won’t snap.',
      }),
      step('tobias', 'tobias', 3, {
        titleTr: 'Yaşlı Boz',
        titleEn: 'The Old Gray',
        objective: { kind: 'catchSpecies', species: 'old-gray', n: 1 },
        reward: { coins: 300, stars: 40, recipe: 'masterRod', rel: 15 },
        offerTr: 'Yağmur yağınca iskeleye in. Yaşlı Boz otuz yıldır kimseye görünmedi… belki sana görünür.',
        offerEn: 'When it rains, go down to the pier. The Old Gray hasn’t shown itself in thirty years… maybe it will to you.',
        hintTr: 'Yağmurlu bir günde Last Harbor İskelesi’nde Yaşlı Boz’u yakala.',
        hintEn: 'On a rainy day, catch the Old Gray at the Last Harbor Pier.',
        doneTr: 'Deden görse… Al, Usta Oltası’nın planı. Artık senin.',
        doneEn: 'If your grandfather could see this… Take the Master Rod plans. They’re yours now.',
      }),
      step('tobias', 'tobias', 4, {
        titleTr: 'Ay ışığında',
        titleEn: 'By moonlight',
        objective: { kind: 'catchSpecies', species: 'moonscale-snapper', n: 1 },
        reward: { coins: 250, stars: 20, rel: 10 },
        offerTr: 'Ninen ay pullu mercanı pek severdi. Gece, derin suda parlar. Bir tane göster bana.',
        offerEn: 'Your grandmother loved the moonscale snapper. It glows at night, in deep water. Show me one.',
        hintTr: 'Gece Dış Mendirek’ten bir Ay Pullu Mercan yakala (Karbon Olta+).',
        hintEn: 'At night, catch a Moonscale Snapper at the Outer Breakwater (Carbon Rod+).',
        doneTr: 'Aynı parıltı… Yıllar geçmiş, o hiç değişmemiş. Sağ ol, evlat.',
        doneEn: 'The same glow… All these years and it hasn’t changed. Thank you, kid.',
      }),
    ],
  },
  {
    id: 'mira',
    giver: 'mira',
    titleTr: 'Tezgâhın Ruhu',
    titleEn: 'Soul of the Stall',
    hidden: false,
    steps: [
      step('mira', 'mira', 1, {
        titleTr: 'Tezgâh ısınsın',
        titleEn: 'Warm up the stall',
        objective: { kind: 'sellStall', n: 40 },
        reward: { coins: 80, rel: 10 },
        offerTr: 'Tezgâh boş kalırsa müşteri unutur! Tezgâhta 40 balık satalım, ne dersin?',
        offerEn: 'An empty stall is a forgotten stall! Let’s sell 40 fish at the stall, what do you say?',
        hintTr: 'Tezgâhta toplam 40 balık sat.',
        hintEn: 'Sell 40 fish at the stall.',
        doneTr: 'Duydun mu? Müşteriler adını konuşuyor!',
        doneEn: 'Hear that? The customers are saying your name!',
      }),
      step('mira', 'mira', 2, {
        titleTr: 'Barbunya şöleni',
        titleEn: 'Red mullet feast',
        objective: { kind: 'deliverFish', species: 'red-mullet', n: 5 },
        reward: { coins: 150, recipe: 'barrel', rel: 10 },
        offerTr: 'Köyde düğün var, 5 barbunya lazım. Getirirsen fıçı yapmayı öğretirim — işlemede çok lazım olur.',
        offerEn: 'There’s a wedding in the village and I need 5 red mullet. Bring them and I’ll teach you to make barrels.',
        hintTr: 'Mira’ya depodan 5 Barbunya getir.',
        hintEn: 'Bring Mira 5 Red Mullet from the depot.',
        doneTr: 'Mükemmel! Düğün senin sayende güzel geçecek.',
        doneEn: 'Perfect! The wedding will be lovely thanks to you.',
      }),
      step('mira', 'mira', 3, {
        titleTr: 'Altın parıltı',
        titleEn: 'A golden flash',
        objective: { kind: 'catchSpecies', species: 'golden-goby', n: 1 },
        reward: { stars: 20, items: { luxuryBait: 5 }, rel: 15 },
        offerTr: 'Annem derdi ki altın kaya balığı tutan bir daha aç kalmaz. Bir tane görmek isterim.',
        offerEn: 'My mother said whoever catches a golden goby never goes hungry again. I’d love to see one.',
        hintTr: 'Bir Altın Kaya Balığı yakala.',
        hintEn: 'Catch a Golden Goby.',
        doneTr: 'Ne kadar parlak! Al, benim özel yemim. Kimseye söyleme.',
        doneEn: 'So shiny! Here, my secret bait. Don’t tell anyone.',
      }),
      step('mira', 'mira', 4, {
        titleTr: 'Bereketli hafta',
        titleEn: 'A week of plenty',
        objective: { kind: 'sellStall', n: 100 },
        reward: { coins: 250, stars: 15, rel: 10 },
        offerTr: 'Artık komşu köylerden bile geliyorlar! 100 balık satarsak tabelayı yenilerim.',
        offerEn: 'People come from the next villages now! If we sell 100 fish, I’ll paint a new sign.',
        hintTr: 'Tezgâhta 100 balık sat.',
        hintEn: 'Sell 100 fish at the stall.',
        doneTr: 'Yüz balık! Tabelaya senin adını da yazacağım.',
        doneEn: 'A hundred fish! I’m putting your name on the sign too.',
      }),
      step('mira', 'mira', 5, {
        titleTr: 'Mira’nın sofrası',
        titleEn: 'Mira’s table',
        objective: { kind: 'deliverFish', species: 'sea-bream', n: 6 },
        reward: { coins: 300, stars: 25, rel: 10 },
        offerTr: 'Bütün limanı yemeğe çağırıyorum! Bana 6 Çipura lazım, sofra senden sorulur.',
        offerEn: 'I’m inviting the whole harbor to dinner! I need 6 Sea Bream — the table depends on you.',
        hintTr: 'Mira’ya depodan 6 Çipura getir.',
        hintEn: 'Bring Mira 6 Sea Bream from the depot.',
        doneTr: 'Herkes geldi, tabaklar boş döndü. Bu liman artık bir aile.',
        doneEn: 'Everyone came and every plate went back empty. This harbor is a family now.',
      }),
    ],
  },
  {
    id: 'pell',
    giver: 'pell',
    titleTr: 'Pell’in Teknesi',
    titleEn: 'Pell’s Boat',
    hidden: false,
    steps: [
      step('pell', 'pell', 1, {
        titleTr: 'Ustadan ders',
        titleEn: 'Lessons from a pro',
        objective: { kind: 'catchAny', n: 15 },
        reward: { coins: 40, rel: 10 },
        offerTr: 'Sen nasıl bu kadar çok balık tutuyorsun? 15 balık tutarken izleyebilir miyim? Söz, sessiz dururum!',
        offerEn: 'How do you catch so many fish? Can I watch you land 15? I promise I’ll be quiet!',
        hintTr: 'Oltayla 15 balık yakala.',
        hintEn: 'Catch 15 fish with your rod.',
        doneTr: 'Vay be! Bileğini şöyle mi çeviriyorsun? Deneyeceğim!',
        doneEn: 'Wow! You flick your wrist like that? I’ll try it!',
      }),
      step('pell', 'pell', 2, {
        titleTr: 'Dalgaodunu',
        titleEn: 'Driftwood',
        objective: { kind: 'deliverItem', items: { driftwood: 5 } },
        reward: { items: { repairKit: 1, rope: 5 }, rel: 10 },
        offerTr: 'Kendi kayığımı yapacağım! Kıyıda dalgaodunu topluyorum ama… sen de 5 tane getirir misin?',
        offerEn: 'I’m building my own boat! I’m gathering driftwood on the shore but… could you bring me 5?',
        hintTr: 'Pell’e 5 Dalgaodunu getir (toplama noktalarından).',
        hintEn: 'Bring Pell 5 Driftwood (from gathering spots).',
        doneTr: 'Harika! Al, tamir kitim fazla geldi, sende dursun.',
        doneEn: 'Great! Here, I made one repair kit too many.',
      }),
      step('pell', 'pell', 3, {
        titleTr: 'Bir yatak, bir iş',
        titleEn: 'A bed and a job',
        objective: { kind: 'build', building: 'shack', level: 1 },
        reward: { stars: 20, rel: 15, flag: 'pellHireable' },
        offerTr: 'Teknemi bitiremedim… Belki senin yanında çalışabilirim? Ama kalacak yer lazım — bir baraka?',
        offerEn: 'I couldn’t finish my boat… Maybe I could work for you? But I’d need somewhere to sleep — a shack?',
        hintTr: 'Köyde bir Baraka kur.',
        hintEn: 'Build a Shack in the village.',
        doneTr: 'Gerçekten mi? Liman Ofisi’nde beni bulursun, patron!',
        doneEn: 'Really? You’ll find me at the Harbor Office, boss!',
      }),
      step('pell', 'pell', 4, {
        titleTr: 'Sabır dersi',
        titleEn: 'A lesson in patience',
        objective: { kind: 'catchAny', n: 40 },
        reward: { coins: 120, stars: 10, rel: 10 },
        offerTr: 'Denedim ama hep erken çekiyorum! 40 balık daha tutsan, sabrı da öğrenirim belki?',
        offerEn: 'I tried, but I always pull too early! If you land 40 more, maybe I’ll learn patience too?',
        hintTr: 'Oltayla 40 balık yakala.',
        hintEn: 'Catch 40 fish with your rod.',
        doneTr: 'Anladım! Önce bekle, sonra çek. Dün iki tane tuttum!',
        doneEn: 'I get it! Wait first, then pull. I caught two yesterday!',
      }),
      step('pell', 'pell', 5, {
        titleTr: 'Pell denize açılıyor',
        titleEn: 'Pell sets sail',
        objective: { kind: 'deliverItem', items: { timber: 8, rope: 4 } },
        reward: { stars: 25, items: { repairKit: 2 }, rel: 10 },
        offerTr: 'Kayığım bitmek üzere! 8 kereste, 4 halat… Sonra gerçekten yüzecek, söz!',
        offerEn: 'My boat is almost done! 8 timber, 4 rope… and then it really will float, I promise!',
        hintTr: 'Pell’e 8 Kereste ve 4 Halat getir.',
        hintEn: 'Bring Pell 8 Timber and 4 Rope.',
        doneTr: 'Yüzüyor! Adını “Kaptan” koydum. Senin şerefine!',
        doneEn: 'It floats! I named it “Captain”. After you!',
      }),
    ],
  },
  {
    id: 'ferro',
    giver: 'ferro',
    titleTr: 'Usta İşi',
    titleEn: 'A Master’s Work',
    hidden: false,
    steps: [
      step('ferro', 'ferro', 1, {
        titleTr: 'İlk yükseltme',
        titleEn: 'First upgrade',
        objective: { kind: 'upgradeBoat', n: 1 },
        reward: { recipe: 'repairKit', rel: 10, stars: 10 },
        offerTr: 'Teknen var, ama tekne bakım ister. Bir yükseltme yap, sana tamir kitini öğreteyim.',
        offerEn: 'You’ve got a boat, but a boat needs care. Do one upgrade and I’ll teach you repair kits.',
        hintTr: 'Tersane’de herhangi bir tekne yükseltmesi yap.',
        hintEn: 'Make any boat upgrade at the Shipyard.',
        doneTr: 'Temiz iş. Kit tarifi atölyende.',
        doneEn: 'Clean work. The kit recipe is at your workshop.',
      }),
      step('ferro', 'ferro', 2, {
        titleTr: 'Kereste ve katran',
        titleEn: 'Timber and tar',
        objective: { kind: 'deliverItem', items: { timber: 6, tar: 3 } },
        reward: { recipe: 'reinforcedPlating', rel: 10, coins: 100 },
        offerTr: 'Takviye kaplama yapacağım ama malzeme yok. 6 kereste, 3 katran. Last Harbor tüccarında bulursun.',
        offerEn: 'I want to make reinforced plating but I’m out of stock. 6 timber, 3 tar. The Last Harbor trader has them.',
        hintTr: 'Ferro’ya 6 Kereste ve 3 Katran getir.',
        hintEn: 'Bring Ferro 6 Timber and 3 Tar.',
        doneTr: 'Al bakalım, kaplamanın sırrı bu tarifte.',
        doneEn: 'There you go — the plating’s secret is in this recipe.',
      }),
      step('ferro', 'ferro', 3, {
        titleTr: 'Kalfalık',
        titleEn: 'Journeyman',
        objective: { kind: 'craft', item: 'reinforcedPlating', n: 1 },
        reward: { coins: 300, recipe: 'brassPropeller', rel: 15, stars: 25 },
        offerTr: 'Şimdi kendin yap. Bir takviye kaplama üret, getir göreyim.',
        offerEn: 'Now make one yourself. Craft a reinforced plating and show me.',
        hintTr: 'Atölyede 1 Takviye Kaplama üret.',
        hintEn: 'Craft 1 Reinforced Plating at the workshop.',
        doneTr: 'Usta elinden çıkmış gibi. Pervane tarifini de hak ettin.',
        doneEn: 'Looks like a master made it. You’ve earned the propeller plans too.',
      }),
      step('ferro', 'ferro', 4, {
        titleTr: 'Yedekli çalış',
        titleEn: 'Always carry spares',
        objective: { kind: 'craft', item: 'repairKit', n: 3 },
        reward: { coins: 150, stars: 10, items: { metalScrap: 6 }, rel: 10 },
        offerTr: 'Fırtına haber vermez. Üç tamir kiti üret, rafta dursun. Yedeksiz usta olmaz.',
        offerEn: 'A storm gives no notice. Make three repair kits for the shelf. No master works without spares.',
        hintTr: 'Atölyede 3 Tamir Kiti üret.',
        hintEn: 'Craft 3 Repair Kits at the workshop.',
        doneTr: 'Raf dolu, gönlüm rahat. Kitler sende kalsın.',
        doneEn: 'Full shelf, easy mind. Keep the kits.',
      }),
      step('ferro', 'ferro', 5, {
        titleTr: 'Ustalık eseri',
        titleEn: 'The masterpiece',
        objective: { kind: 'craft', item: 'brassPropeller', n: 1 },
        reward: { coins: 600, stars: 35, rel: 10 },
        offerTr: 'Son sınav. Pirinç pervane. Eğri olursa denize atarım, haberin olsun.',
        offerEn: 'The last test. A brass propeller. If it’s crooked, I throw it in the sea. Fair warning.',
        hintTr: 'Atölyede 1 Pirinç Pervane üret.',
        hintEn: 'Craft 1 Brass Propeller at the workshop.',
        doneTr: 'Kusursuz. Artık bu limanda iki usta var.',
        doneEn: 'Flawless. This harbor has two masters now.',
      }),
    ],
  },
  {
    id: 'nell',
    giver: 'nell',
    titleTr: 'Kabuk ve Pul',
    titleEn: 'Shells and Scales',
    hidden: false,
    steps: [
      step('nell', 'nell', 1, {
        titleTr: 'Kumdaki türler',
        titleEn: 'Species of the sand',
        objective: { kind: 'catchRegion', region: 'B', n: 10 },
        reward: { coins: 100, items: { shell: 6 }, rel: 10 },
        offerTr: 'Sandpiper’ın balıklarını kataloğa ekliyorum. Buralarda 10 balık tutar mısın? Hepsini not edeceğim.',
        offerEn: 'I’m cataloguing Sandpiper’s fish. Would you catch 10 around here? I’ll note every one.',
        hintTr: 'Sandpiper sularında 10 balık yakala.',
        hintEn: 'Catch 10 fish in Sandpiper waters.',
        doneTr: 'Muhteşem! Bunların üçünü daha önce hiç görmemiştim.',
        doneEn: 'Marvellous! Three of these I had never seen before.',
      }),
      step('nell', 'nell', 2, {
        titleTr: 'Kıyıların sırrı',
        titleEn: 'Secrets of the shores',
        objective: { kind: 'discoverPoi', n: 3 },
        reward: { recipe: 'spyglass', rel: 10, stars: 10 },
        offerTr: 'Adaların gizli köşeleri var. Üç keşif noktası bul, sana dürbün yapmayı göstereyim.',
        offerEn: 'The islands have hidden corners. Find three points of interest and I’ll show you how to make a spyglass.',
        hintTr: 'Herhangi bir yerde 3 keşif noktası bul.',
        hintEn: 'Discover 3 points of interest anywhere.',
        doneTr: 'Gözlerin keskin. Dürbünle daha da keskin olacak.',
        doneEn: 'Sharp eyes. With a spyglass they’ll be sharper.',
      }),
      step('nell', 'nell', 3, {
        titleTr: 'Papağanın rengi',
        titleEn: 'A parrot’s colours',
        objective: { kind: 'catchSpecies', species: 'parrotfish', n: 1 },
        reward: { items: { map1b: 1 }, stars: 30, rel: 15 },
        offerTr: 'Papağan balığı yazın, gündüz mercanların arasında olur. Tutarsan sana eski bir harita parçası veririm.',
        offerEn: 'Parrotfish swim among the corals by day in summer. Catch one and I’ll give you an old map piece.',
        hintTr: 'Bir Papağan Balığı yakala (gündüz, yaz/sonbahar, Fiberglas+).',
        hintEn: 'Catch a Parrotfish (daytime, summer/autumn, Fiberglass+).',
        doneTr: 'Ah, renklerine bak! Al bu parça senin. Gerisini batıklarda ara.',
        doneEn: 'Oh, look at those colours! This piece is yours. Look for the rest in the wrecks.',
      }),
      step('nell', 'nell', 4, {
        titleTr: 'Küçük müze',
        titleEn: 'A small museum',
        objective: { kind: 'deliverItem', items: { shell: 8, glassFloat: 2 } },
        reward: { coins: 200, stars: 15, rel: 10 },
        offerTr: 'Sandpiper’da küçük bir müze açıyorum! 8 deniz kabuğu ve 2 cam şamandıra bulabilir misin?',
        offerEn: 'I’m opening a little museum in Sandpiper! Could you find 8 seashells and 2 glass floats?',
        hintTr: 'Nell’e 8 Deniz Kabuğu ve 2 Cam Şamandıra getir.',
        hintEn: 'Bring Nell 8 Seashells and 2 Glass Floats.',
        doneTr: 'Vitrin ışıl ışıl! Bağışçılar listesinde ilk sıradasın.',
        doneEn: 'The display is sparkling! You’re first on the donors’ list.',
      }),
      step('nell', 'nell', 5, {
        titleTr: 'İnci pullu',
        titleEn: 'Scales of pearl',
        objective: { kind: 'catchSpecies', species: 'sea-turtle-carp', n: 1 },
        reward: { coins: 350, stars: 30, items: { luxuryBait: 1 }, rel: 10 },
        offerTr: 'Kataloğumda tek boş sayfa kaldı: İnci Orfozu. Yalnız alacakaranlıkta kıyıya yaklaşır.',
        offerEn: 'One blank page left in my catalogue: the Pearl Grouper. It only comes near the shore at dusk.',
        hintTr: 'Alacakaranlıkta Sandpiper İskelesi’nden ya da Mercan Koyu’ndan bir İnci Orfozu yakala (Karbon Olta+).',
        hintEn: 'At dusk, catch a Pearl Grouper at the Sandpiper Jetty or Coral Cove (Carbon Rod+).',
        doneTr: 'Son sayfa doldu… Kataloğu sana ithaf ettim.',
        doneEn: 'The last page is full… I dedicated the catalogue to you.',
      }),
    ],
  },
  {
    id: 'bram',
    giver: 'bram',
    titleTr: 'Derinlerin Sesi',
    titleEn: 'Voice of the Deep',
    hidden: false,
    steps: [
      step('bram', 'bram', 1, {
        titleTr: 'Morina çorbası',
        titleEn: 'Cod soup',
        objective: { kind: 'deliverFish', species: 'cod', n: 4 },
        reward: { recipe: 'grapple', rel: 10, coins: 80 },
        offerTr: '…Soğuk. Dört morina getir. Çorba yaparım. Sonra konuşuruz.',
        offerEn: '…Cold. Bring four cod. I’ll make soup. Then we talk.',
        hintTr: 'Bram’a 4 Morina getir.',
        hintEn: 'Bring Bram 4 Cod.',
        doneTr: 'İyi. Kanca yap. Sığ batıklar için.',
        doneEn: 'Good. Make a grapple. For the shallow wrecks.',
      }),
      step('bram', 'bram', 2, {
        titleTr: 'İlk batık',
        titleEn: 'First wreck',
        objective: { kind: 'salvage', n: 1, deep: false },
        reward: { recipe: 'divingGear', items: { map2a: 1 }, rel: 10, stars: 15 },
        offerTr: 'Batık çok. Biri sığda. Kancayla çek. Ne bulursan getir.',
        offerEn: 'Many wrecks. One is shallow. Pull with the grapple. Show me what you find.',
        hintTr: 'Bir batıktan kurtarma yap.',
        hintEn: 'Salvage a wreck.',
        doneTr: 'Hm. Bu harita parçası tanıdık. Dalış takımı yap. Derine in.',
        doneEn: 'Hm. That map piece looks familiar. Make diving gear. Go deeper.',
      }),
      step('bram', 'bram', 3, {
        titleTr: 'Derin batık',
        titleEn: 'The deep wreck',
        objective: { kind: 'salvage', n: 1, deep: true },
        reward: { items: { map2b: 1 }, stars: 40, coins: 250, rel: 15 },
        offerTr: 'Derindeki batık. Ben bir daha inemem. Sen in.',
        offerEn: 'The deep wreck. I can’t dive again. You go.',
        hintTr: 'Derin bir batıktan kurtarma yap (Dalış Takımı + Motorbot sınıfı tekne).',
        hintEn: 'Salvage a deep wreck (Diving Gear + Motor Skiff class boat).',
        doneTr: '…Teşekkürler. Bu parçayı da al. Hazine senin olsun.',
        doneEn: '…Thank you. Take this piece too. Let the treasure be yours.',
      }),
      step('bram', 'bram', 4, {
        titleTr: 'Derindeki fener',
        titleEn: 'The lantern below',
        objective: { kind: 'catchSpecies', species: 'monkfish', n: 2 },
        reward: { coins: 220, stars: 20, rel: 10 },
        offerTr: '…Aşağıda ışık gördüm. Batık değildi. Fener Balığı. İki tane tut, emin olayım.',
        offerEn: '…I saw a light down there. Not a wreck. Monkfish. Catch two, so I’m sure.',
        hintTr: 'Gece Crowhead Basamakları’ndan 2 Fener Balığı yakala (Fiberglas+).',
        hintEn: 'At night, catch 2 Monkfish at the Crowhead Steps (Fiberglass+).',
        doneTr: 'Demek oymuş. İyi. Artık rahat uyurum.',
        doneEn: 'So that’s what it was. Good. I can sleep now.',
      }),
      step('bram', 'bram', 5, {
        titleTr: 'Soğuk suların kaptanı',
        titleEn: 'Captain of the cold',
        objective: { kind: 'catchRegion', region: 'C', n: 30 },
        reward: { coins: 300, stars: 30, items: { ice: 6 }, rel: 10 },
        offerTr: 'Crowhead seni tanısın. Otuz balık. Burada. Acele yok.',
        offerEn: 'Let Crowhead know you. Thirty fish. Here. No hurry.',
        hintTr: 'Crowhead sularında 30 balık yakala.',
        hintEn: 'Catch 30 fish in Crowhead waters.',
        doneTr: 'Tamam. Artık buralısın. …Çorba var.',
        doneEn: 'Right. You belong here now. …There’s soup.',
      }),
    ],
  },
  {
    id: 'corvin',
    giver: 'corvin',
    titleTr: 'Tuz Yolu',
    titleEn: 'The Salt Road',
    hidden: false,
    steps: [
      step('corvin', 'corvin', 1, {
        titleTr: 'Güven meselesi',
        titleEn: 'A matter of trust',
        objective: { kind: 'tradeSell', coins: 300 },
        reward: { items: { salt: 10 }, rel: 10, coins: 50 },
        offerTr: 'Saltmere yabancıya güvenmez, kaptan. Limanlarda toplam 300 ₵’lik mal satın, adın duyulsun.',
        offerEn: 'Saltmere doesn’t trust strangers, captain. Sell 300 ₵ of goods at the trade posts and let your name travel.',
        hintTr: 'Ticaret noktalarında toplam 300 ₵ satış yap.',
        hintEn: 'Sell 300 ₵ of goods at trade posts.',
        doneTr: 'Rakamlar yalan söylemez. Bu tuz, ortaklığımızın tuzu olsun.',
        doneEn: 'Numbers don’t lie. Let this salt seal our partnership.',
      }),
      step('corvin', 'corvin', 2, {
        titleTr: 'Kabuk siparişi',
        titleEn: 'A shell order',
        objective: { kind: 'deliverItem', items: { shell: 10 } },
        reward: { recipe: 'iceChest', coins: 200, rel: 10 },
        offerTr: 'Bir müşterim Sandpiper kabuğu istiyor. 10 tane getir, buz sandığı tarifimi paylaşayım.',
        offerEn: 'A client wants Sandpiper shells. Bring me 10 and I’ll share my ice chest design.',
        hintTr: 'Corvin’e 10 Deniz Kabuğu getir.',
        hintEn: 'Bring Corvin 10 Seashells.',
        doneTr: 'Zarif. İş birliğimiz verimli geçiyor.',
        doneEn: 'Elegant. Our partnership is proving fruitful.',
      }),
      step('corvin', 'corvin', 3, {
        titleTr: 'Tuzlu hazine',
        titleEn: 'Salted treasure',
        objective: { kind: 'process', method: 'salted', n: 10 },
        reward: { items: { map3a: 1 }, coins: 400, stars: 40, rel: 15 },
        offerTr: 'Tuzlanmış balık, Saltmere’in altınıdır. İşleme tesisinde 10 parti tuzla; karşılığında sana bir sır vereceğim.',
        offerEn: 'Salted fish is Saltmere’s gold. Salt 10 batches at the processing plant and I’ll share a secret.',
        hintTr: 'İşleme tesisinde 10 parti tuzlama yap.',
        hintEn: 'Salt 10 batches at the processing plant.',
        doneTr: 'Dedemin haritasından bir parça. Tuz Kralı’nın hazinesi… belki efsane değildir.',
        doneEn: 'A piece of my grandfather’s map. The Salt King’s treasure… perhaps it isn’t a legend.',
      }),
      step('corvin', 'corvin', 4, {
        titleTr: 'Büyük defter',
        titleEn: 'The big ledger',
        objective: { kind: 'tradeSell', coins: 1500 },
        reward: { coins: 250, stars: 20, rel: 10 },
        offerTr: 'Küçük defter doldu, kaptan. 1.500 ₵’lik satış yapın, adınızı büyük deftere yazayım.',
        offerEn: 'The small ledger is full, captain. Sell 1,500 ₵ of goods and I’ll enter you in the big one.',
        hintTr: 'Ticaret noktalarında 1.500 ₵ satış yap.',
        hintEn: 'Sell 1,500 ₵ of goods at trade posts.',
        doneTr: 'Adınız mürekkeple yazıldı. Saltmere’de bundan sağlam söz yoktur.',
        doneEn: 'Your name is in ink. Saltmere knows no firmer promise.',
      }),
      step('corvin', 'corvin', 5, {
        titleTr: 'Dumanlı lezzet',
        titleEn: 'A taste of smoke',
        objective: { kind: 'process', method: 'smoked', n: 8 },
        reward: { coins: 500, stars: 35, items: { tin: 6 }, rel: 10 },
        offerTr: 'Başkentten bir alıcı tütsülenmiş balık soruyor. 8 parti tütsüleyin, gerisini bana bırakın.',
        offerEn: 'A buyer from the capital is asking for smoked fish. Smoke 8 batches and leave the rest to me.',
        hintTr: 'İşleme Tesisi’nde (Sv.2) 8 parti balık tütsüle.',
        hintEn: 'Smoke 8 batches at the Processing Plant (Lv.2).',
        doneTr: 'Alıcı bir lokma aldı, gözlerini kapadı. Anlaşma tamam, ortağım.',
        doneEn: 'The buyer took one bite and closed his eyes. We have a deal, partner.',
      }),
    ],
  },
  {
    id: 'bottle',
    giver: null,
    titleTr: 'Şişedeki Mektup',
    titleEn: 'Letter in a Bottle',
    hidden: true,
    startFlag: 'bottleFound',
    steps: [
      step('bottle', null, 1, {
        titleTr: 'Üç parça',
        titleEn: 'Three pieces',
        objective: { kind: 'haveItems', items: { map1a: 1, map1b: 1, map1c: 1 } },
        reward: { stars: 15 },
        offerTr: '',
        offerEn: '',
        hintTr: 'Harita 1’in üç parçasını topla (kalıntı, Nell, Last Harbor batığı).',
        hintEn: 'Collect the three pieces of Map 1 (relic, Nell, the Last Harbor wreck).',
        doneTr: 'Harita tamamlandı! Kazı yeri haritada işaretlendi.',
        doneEn: 'The map is complete! The dig site is marked on the map.',
      }),
      step('bottle', null, 2, {
        titleTr: 'Çarpı işareti',
        titleEn: 'X marks the spot',
        objective: { kind: 'dig', map: 'map1' },
        reward: { stars: 30 },
        offerTr: '',
        offerEn: '',
        hintTr: 'Kürekle işaretli yeri kaz.',
        hintEn: 'Dig at the marked spot with a shovel.',
        doneTr: 'Mektubun sahibinin hazinesi artık sende.',
        doneEn: 'The letter writer’s treasure is yours now.',
      }),
    ],
  },
];

export const ALL_STEPS: readonly QuestStep[] = CHAINS.flatMap((c) => c.steps);

export function stepById(id: string): QuestStep | undefined {
  return ALL_STEPS.find((s) => s.id === id);
}

export function chainById(id: string): ChainDef | undefined {
  return CHAINS.find((c) => c.id === id);
}
