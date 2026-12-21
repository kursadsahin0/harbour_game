import type { NpcId } from './npcs';

/**
 * Dialogue texts of the NPCs (GDD 21 §21.6): the first meeting with a choice whose answer is saved
 * as a flag and changes later talk, a short backstory in pages, and small talk that depends on the
 * relationship tier and the season. Quest texts live in data/ext/quests.ts.
 */
export interface Line {
  readonly tr: string;
  readonly en: string;
}

export interface IntroChoice {
  readonly label: Line;
  readonly reply: Line;
  /** Saved decision flag. */
  readonly flag: string;
  readonly rel: number;
}

export interface NpcDialogue {
  readonly intro: Line;
  readonly choices: readonly [IntroChoice, IntroChoice];
  readonly backstory: readonly Line[];
  /** Small talk by tier: low (0–1), mid (2–3), high (4–5). */
  readonly chatter: readonly [readonly Line[], readonly Line[], readonly Line[]];
  /** Said when the player's saved intro decision was the first / second choice (one line each). */
  readonly remember: readonly [Line, Line];
  readonly giftThanks: Line;
}

const L = (tr: string, en: string): Line => ({ tr, en });

export const DIALOGUE: Readonly<Record<NpcId, NpcDialogue>> = {
  tobias: {
    intro: L('Ha, sen misin? Torun gelmiş. Hoş geldin.', 'Ha, is that you? The grandchild came. Welcome.'),
    choices: [
      { label: L('Dedemi anlat.', 'Tell me about my grandfather.'), reply: L('Uzun hikâye. Önce bir balık tut, sonra anlatırım.', 'Long story. Catch a fish first, then I’ll tell you.'), flag: 'tobias:curious', rel: 5 },
      { label: L('İşe koyulalım.', 'Let’s get to work.'), reply: L('Hah! Aynı dedesi. Çalışkan.', 'Hah! Just like him. A hard worker.'), flag: 'tobias:worker', rel: 3 },
    ],
    backstory: [
      L('Kırk yıl bu sularda ağ attım. Deden ve ben aynı teknede büyüdük.', 'I cast nets in these waters for forty years. Your grandfather and I grew up on the same boat.'),
      L('Bir fırtınada teknemizi kaybettik. O gün Yaşlı Boz’u gördüm — sonra bir daha hiç.', 'We lost our boat in a storm. That day I saw the Old Gray — and never again.'),
      L('Liman ölünce ben de çekildim. Sen geldin ya… belki yeniden doğar.', 'When the harbor died I gave up too. But now you’re here… maybe it can live again.'),
    ],
    chatter: [
      [L('Rüzgâr dönüyor. Yağmur gelecek.', 'The wind is turning. Rain’s coming.'), L('Ağır ol. Balık acele edeni sevmez.', 'Take it slow. Fish don’t like a hurry.')],
      [L('Tezgâhın kokusu iskeleye kadar geliyor. İyi işaret.', 'I can smell the stall from the pier. A good sign.'), L('Gece mendireğe in. Mığrılar konuşur.', 'Go down to the breakwater at night. The conger talk.')],
      [L('Deden seninle gurur duyardı. Ben duyuyorum.', 'Your grandfather would be proud. I am.'), L('Fener yanarsa… bu liman yeniden yaşar.', 'If the lighthouse burns again… this harbor will live.')],
    ],
    remember: [L('Deden de hep soru sorardı, biliyor musun?', 'Your grandfather always asked questions too, you know?'), L('Çalışkanlık kandan gelir, dedim ya.', 'Hard work runs in the blood, I told you.')],
    giftThanks: L('Bunu bana mı getirdin? Eh… sağ ol, evlat.', 'You brought this for me? Well… thank you, kid.'),
  },
  mira: {
    intro: L('Taze balık! Ah, yeni yüz! Ben Mira — bu tezgâhta pazarlık sanattır!', 'Fresh fish! Oh, a new face! I’m Mira — at this stall, haggling is an art!'),
    choices: [
      { label: L('O zaman pazarlık edelim!', 'Then let’s haggle!'), reply: L('Hah! Sevdim seni. Ama kazanan hep ben olurum.', 'Hah! I like you. But I always win.'), flag: 'mira:haggler', rel: 6 },
      { label: L('Fiyatın neyse o.', 'Whatever your price is.'), reply: L('Ne kibar! Ama burada kibarlık para etmez, tatlım.', 'How polite! But politeness doesn’t pay here, dear.'), flag: 'mira:polite', rel: 2 },
    ],
    backstory: [
      L('Annem bu tezgâhı kurdu. Ben üç yaşında balık tartıyordum.', 'My mother built this stall. I was weighing fish at three.'),
      L('Liman boşalınca köydekiler şehre gitti. Ben gitmedim. Tezgâh kapanmaz!', 'When the harbor emptied, people left for the city. Not me. The stall never closes!'),
      L('Bir gün Saltmere’e kadar giden bir dükkân zinciri kuracağım. Gülme!', 'One day I’ll run a chain of shops all the way to Saltmere. Don’t laugh!'),
    ],
    chatter: [
      [L('Hamsi ucuz, barbunya pahalı. Hayat böyle.', 'Anchovy’s cheap, red mullet’s dear. That’s life.'), L('Günün balığını kaçırma, iki kat satar!', 'Don’t miss the fish of the day — it sells for more!')],
      [L('Köyde senden bahsediyorlar. İyi şeyler, merak etme.', 'The village talks about you. Good things, don’t worry.'), L('Yazın sardalya, kışın hamsi. Mevsime göre sat!', 'Sardines in summer, anchovies in winter. Sell with the seasons!')],
      [L('Ortak olsak mı? Şaka şaka… ya da değil.', 'Shall we be partners? Kidding… or not.'), L('Senin sayende tezgâhın önünde kuyruk var!', 'Thanks to you there’s a queue at the stall!')],
    ],
    remember: [L('Bugün pazarlık var mı, kaptan?', 'Any haggling today, captain?'), L('Hâlâ o kibar kaptan mısın?', 'Still the polite captain?')],
    giftThanks: L('Bana mı? Ooo, bunu akşam yemeğine pişiririm!', 'For me? Ooh, I’ll cook this for dinner!'),
  },
  pell: {
    intro: L('Ah! Pardon, oltam takıldı… Ben Pell! Sen yeni kaptan mısın? Vay!', 'Oh! Sorry, my line’s tangled… I’m Pell! Are you the new captain? Wow!'),
    choices: [
      { label: L('Sana yardım edeyim.', 'Let me help you.'), reply: L('Gerçekten mi? Kimse yardım etmez! Teşekkürler!', 'Really? Nobody ever helps! Thanks!'), flag: 'pell:helped', rel: 8 },
      { label: L('Dikkatli ol.', 'Be careful.'), reply: L('Olurum, olurum! …Galiba.', 'I will, I will! …Probably.'), flag: 'pell:warned', rel: 2 },
    ],
    backstory: [
      L('Babam balıkçıydı. Ben küçükken denize açıldı, dönmedi.', 'My dad was a fisher. He sailed out when I was little and never came back.'),
      L('O yüzden herkesten iyi balıkçı olacağım. Belki bir gün onu bulurum.', 'So I’ll be the best fisher of all. Maybe one day I’ll find him.'),
    ],
    chatter: [
      [L('Bugün üç kere suya düştüm. Rekor değil!', 'I fell in the water three times today. Not a record!'), L('Martılar yemimi çalıyor. Hep!', 'The gulls steal my bait. Always!')],
      [L('Şafakta zargana çıkıyor, biliyor muydun?', 'Garfish come up at dawn, did you know?'), L('Bir gün senin gibi teknem olacak.', 'One day I’ll have a boat like yours.')],
      [L('Sen benim kahramanımsın, kaptan. Ciddiyim.', 'You’re my hero, captain. I mean it.'), L('Babam görse… seninle çalıştığımı görse.', 'If my dad saw me… working with you.')],
    ],
    remember: [L('Geçen sefer yardım etmiştin, unutmadım!', 'You helped me last time, I haven’t forgotten!'), L('Bak, dikkatliyim! Gördün mü?', 'Look, I’m being careful! See?')],
    giftThanks: L('Bu benim için mi?! En güzel hediye!', 'Is this for me?! Best present ever!'),
  },
  ferro: {
    intro: L('…Ferro. Tekne ustası. Teknen varsa getir. Yoksa vaktimi alma.', '…Ferro. Boatwright. Bring your boat if you have one. If not, don’t waste my time.'),
    choices: [
      { label: L('Ustalığını öğrenmek isterim.', 'I’d like to learn your craft.'), reply: L('Hm. Sabır ister. Görürüz.', 'Hm. It takes patience. We’ll see.'), flag: 'ferro:apprentice', rel: 6 },
      { label: L('Sadece tamir yeter.', 'Just repairs will do.'), reply: L('Parasını verirsen yaparım.', 'Pay and I’ll do it.'), flag: 'ferro:customer', rel: 1 },
    ],
    backstory: [
      L('Babamın babası bu kıyıda kırk tekne yaptı. Ben on iki.', 'My father’s father built forty boats on this shore. I’ve built twelve.'),
      L('Çivi değil, sabır tutar tekneyi. Bunu unutma.', 'Patience holds a boat together, not nails. Remember that.'),
    ],
    chatter: [
      [L('Gövde temiz mi? Pas düşmanıdır.', 'Hull clean? Rust is the enemy.'), L('Tamir kiti taşı. Deniz affetmez.', 'Carry a repair kit. The sea doesn’t forgive.')],
      [L('Motor iyiyse yol kısalır. Ağ iyiyse ambar dolar.', 'A good engine shortens the trip. A good net fills the hold.'), L('Katran kokusu… en güzel koku.', 'The smell of tar… the best smell there is.')],
      [L('Elin alışıyor. Bir gün kendi teknen olur — kendi yaptığın.', 'Your hands are learning. One day you’ll own a boat you built.'), L('Sana güveniyorum. Bunu çok kişiye söylemem.', 'I trust you. I don’t say that to many.')],
    ],
    remember: [L('Çırak, bugün ne öğreneceğiz?', 'Apprentice, what shall we learn today?'), L('Müşteri, ne lazım?', 'Customer, what do you need?')],
    giftThanks: L('…Sağ ol. Akşam ızgara yaparım.', '…Thanks. I’ll grill it tonight.'),
  },
  nell: {
    intro: L('Kıpırdama! …Şu yengeci çiziyordum. Ben Nell. Koleksiyoncuyum — balık, kabuk, ne bulursam!', 'Don’t move! …I was drawing that crab. I’m Nell. A collector — fish, shells, anything!'),
    choices: [
      { label: L('Koleksiyonunu görebilir miyim?', 'May I see your collection?'), reply: L('Elbette! Ama ellerini yıka, lütfen.', 'Of course! But wash your hands, please.'), flag: 'nell:fan', rel: 7 },
      { label: L('Balıklarımı satmayı tercih ederim.', 'I’d rather sell my fish.'), reply: L('Hmm, pratik biri. Yine de kataloğa yardım edersin, değil mi?', 'Hmm, a practical one. You’ll still help with the catalogue, won’t you?'), flag: 'nell:trader', rel: 2 },
    ],
    backstory: [
      L('Üniversiteden kaçtım, doğru. Kitaplar balık kokmuyordu.', 'Yes, I ran away from university. The books didn’t smell of fish.'),
      L('Sandpiper’da her şeyin bir adı var. Sadece kimse yazmamış.', 'Everything on Sandpiper has a name. Nobody wrote them down, that’s all.'),
    ],
    chatter: [
      [L('Gece kaplumbağalar sahile çıkar. Sessiz ol.', 'Turtles come ashore at night. Be quiet.'), L('Bu kabuğun içinde okyanus sesi var.', 'There’s an ocean inside this shell.')],
      [L('Ansiklopedin nasıl gidiyor? Yüzdeyi söyle!', 'How’s your encyclopedia? Tell me the percentage!'), L('Cam Vatoz’u gören yok. Belki yaz gecesi…', 'Nobody has seen the Glass Ray. Maybe on a summer night…')],
      [L('Kataloğun ikinci yazarı sen olmalısın.', 'You should be the catalogue’s second author.'), L('Seninle keşif yapmak çok eğlenceli!', 'Exploring with you is so much fun!')],
    ],
    remember: [L('Koleksiyonuma yeni şeyler ekledim, bak!', 'I added new things to my collection, look!'), L('Pratik kaptan! Ne sattın bugün?', 'Practical captain! What did you sell today?')],
    giftThanks: L('Bunu kataloğa ekliyorum! Teşekkürler!', 'Adding this to the catalogue! Thank you!'),
  },
  bram: {
    intro: L('…', '…'),
    choices: [
      { label: L('(Yanına otur, sus.)', '(Sit beside him, say nothing.)'), reply: L('…İyi. Konuşmayan adam iyidir. Bram.', '…Good. A quiet one is a good one. Bram.'), flag: 'bram:quiet', rel: 8 },
      { label: L('Merhaba! Ben yeni kaptanım!', 'Hello! I’m the new captain!'), reply: L('…Biliyorum. Bağırma.', '…I know. Don’t shout.'), flag: 'bram:loud', rel: 1 },
    ],
    backstory: [
      L('Otuz yıl dalış. Kırk batık. Bir kardeş.', 'Thirty years diving. Forty wrecks. One brother.'),
      L('Kardeşim “Marigold”la battı. Çanı hâlâ aşağıda.', 'My brother went down with the “Marigold”. Her bell is still below.'),
    ],
    chatter: [
      [L('Deniz soğuk.', 'Sea’s cold.'), L('Kalkan derinde.', 'Halibut’s deep.')],
      [L('Batık var. Kuzeyde. Sığ.', 'There’s a wreck. North. Shallow.'), L('Dalış takımı olmadan inme.', 'Don’t dive without gear.')],
      [L('Sen iyi birisin, kaptan.', 'You’re a good one, captain.'), L('Çanı bulursan… getir.', 'If you find the bell… bring it.')],
    ],
    remember: [L('…Otur.', '…Sit.'), L('…Yine mi sen.', '…You again.')],
    giftThanks: L('…Sağ ol.', '…Thanks.'),
  },
  corvin: {
    intro: L('Kaptan. Corvin Hale, Saltmere Ticaret Evi. Fırsatlar konuşmayı sever.', 'Captain. Corvin Hale, Saltmere Trading House. Opportunities like to talk.'),
    choices: [
      { label: L('Ortaklık mı öneriyorsun?', 'Are you proposing a partnership?'), reply: L('Erken. Ama fikri beğendim.', 'Too soon. But I like the idea.'), flag: 'corvin:partner', rel: 6 },
      { label: L('Sana güvenmiyorum.', 'I don’t trust you.'), reply: L('Akıllıca. Güven kazanılır — ve satılır.', 'Wise. Trust is earned — and sold.'), flag: 'corvin:wary', rel: 3 },
    ],
    backstory: [
      L('Hale ailesi üç kuşaktır tuz satar. Ben ilk kez balık sattım; ailem hâlâ kızgın.', 'The Hales have sold salt for three generations. I was the first to sell fish; my family is still upset.'),
      L('Dedem Tuz Kralı’nın hazinesine inanırdı. Ben rakamlara inanırım.', 'My grandfather believed in the Salt King’s treasure. I believe in numbers.'),
    ],
    chatter: [
      [L('Tuz ucuz, konserve pahalı. Aradaki fark senin kârın.', 'Salt is cheap, tins are dear. The difference is your profit.'), L('Aynı limanda al-sat yapma; fark seni yer.', 'Don’t buy and sell at one port; the spread eats you.')],
      [L('Sandpiper tütsüye bayılır. Not et.', 'Sandpiper adores smoked fish. Make a note.'), L('Endeks düşükse bekle. Sabır kârdır.', 'If the index is low, wait. Patience is profit.')],
      [L('Seninle iş yapmak bir zevk, ortak.', 'Doing business with you is a pleasure, partner.'), L('Saltmere sana kapılarını açtı. Ben de.', 'Saltmere opened its doors to you. So did I.')],
    ],
    remember: [L('Ortaklık teklifim hâlâ geçerli.', 'My partnership offer still stands.'), L('Hâlâ temkinli misin? İyi.', 'Still wary? Good.')],
    giftThanks: L('Ne nazik. Bunu kayda geçiriyorum — iyilik hanesine.', 'How kind. I’ll record this — under favours.'),
  },
};
