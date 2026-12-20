import {
  INITIAL_HINDI_PUNCHLINES,
  normalizePunchlineText,
} from '../data/hindiPunchlines';
import { PunchlineCategory, PunchlineDocument } from '../types/vendorease';

export interface CandidatePunchline {
  id?: string;
  text: string;
  normalizedText: string;
  category: PunchlineCategory;
  source: PunchlineDocument['source'];
  fromFirestoreDoc: boolean;
}

export const ALL_PUNCHLINE_CATEGORIES: PunchlineCategory[] = [
  'food_humor',
  'hunger',
  'pizza',
  'cold_drinks',
  'dessert',
  'group_dining',
  'table',
  'chef',
  'checkout',
  'weekend',
  'late_night',
];

const SYNTH_OPENERS: Record<PunchlineCategory, string[]> = {
  food_humor: [
    'आज कैलोरी की छुट्टी है',
    'दिल और प्लेट दोनों खुश हैं',
    'स्वाद की ये बाज़ी पक्की रही',
    'गरमा-गरम प्लेट के आगे सब फ़ेल',
    'आज मज़ा दोगुना तय है',
    'मेन्यू देखकर मुस्कान आ ही गई',
  ],
  hunger: [
    'पेट की अर्ज़ी तुरंत पास हुई',
    'भूख का ये केस दिलचस्प रहा',
    'खाली पेट ने सही फ़ैसला लिया',
    'भूख की रफ़्तार आज रिकॉर्ड तोड़ थी',
    'टाइम पर भूख, टाइम पर ऑर्डर',
    'पेट की घंटी बजी और प्लेट सजी',
  ],
  pizza: [
    'एक्स्ट्रा चीज़ वाला प्यार पक्का है',
    'स्लाइस गिनने की ज़रूरत नहीं आज',
    'ओवन से सीधी ख़ुशी आई है',
    'चीज़ पुल आज बिल्कुल फ़िल्मी है',
    'क्रस्ट क्रिस्पी और मूड बढ़िया',
    'पिज़्ज़ा बॉक्स खुलते ही रौनक आई',
  ],
  cold_drinks: [
    'बर्फ़ और चुस्की का मज़ा अलग है',
    'ठंडी सिप ने दिन ताज़ा किया',
    'कॉफ़ी की खुशबू ने दिल जीता',
    'हर घूँट में ठंडक और सुकून है',
    'चिल ड्रिंक के साथ बात बन गई',
    'झागदार गिलास और मस्त मूड',
  ],
  dessert: [
    'मीठे के बिना अंत अधूरा था',
    'एक चम्मच मिठास सब सुधार देगी',
    'डेज़र्ट की अपनी अलग जगह होती है',
    'मीठा आख़िरी पर सबसे यादगार रहा',
    'मिठाई देखकर डाइट भूलना वाजिब है',
    'थोड़ी चॉकलेट और ढेर सारी मुस्कान',
  ],
  group_dining: [
    'गैंग बैठी हो तो स्वाद बढ़ जाता है',
    'दोस्तों की मेज़ पर मज़ा ही अलग है',
    'सबने मिलकर बढ़िया दावत चुनी',
    'हँसी-ठहाके और फुल प्लेट का मेल',
    'टीम वर्क आज प्लेट साफ़ करने में दिखा',
    'ग्रुप ऑर्डर हमेशा यादगार रहता है',
  ],
  table: [
    'आज की टेबल सबसे लकी साबित हुई',
    'मेज़ सज चुकी है पूरे शान से',
    'सुकून से बैठकर खाने का वक़्त है',
    'इस कोने की सीट ने दिन बनाया',
    'टेबल नंबर यादगार हो गया आज',
    'मेज़ पर बातों और स्वाद का संगम',
  ],
  chef: [
    'शेफ ने आज पूरा दिल लगाया है',
    'रसोई की मेहनत हर बाइट में दिखी',
    'किचन से आज असली जादू निकला',
    'शेफ के तड़के ने कमाल कर दिया',
    'गरम रसोई से सीधे लाजवाब स्वाद',
    'कारीगरी प्लेट में साफ़ झलकती है',
  ],
  checkout: [
    'पेमेंट क्लीन और दिल बिल्कुल खुश',
    'सुकून भरा बिल और बढ़िया स्वाद',
    'पैसे खर्च करके भी चेहरे पर मुस्कान',
    'हिसाब साफ़ और पेट बिल्कुल तृप्त',
    'इस स्वाद के सामने बिल हल्का लगा',
    'बैंक से क्रेडिट, दिल से धन्यवाद',
  ],
  weekend: [
    'छुट्टी वाला मूड और तगड़ी प्लेट',
    'वीकेंड की शुरुआत बढ़िया खाने से हुई',
    'आराम का दिन और लाजवाब डिश',
    'वीकेंड बिना इस स्वाद के अधूरा था',
    'थकान उतारने की सबसे मीठी दवा',
    'आज सिर्फ़ स्वाद और सुकून चलेगा',
  ],
  late_night: [
    'रात की भूख का सही इलाज मिल गया',
    'मिडनाइट क्रेविंग ने सही रास्ता पकड़ा',
    'देर रात का ये ऑर्डर दिल से था',
    'तारों वाली रात और गरम स्नैक',
    'घड़ी देर दिखाए पर स्वाद ताज़ा है',
    'नाइट आउल के लिए परफेक्ट ट्रीट',
  ],
};

const SYNTH_CLOSERS: string[] = [
  'हर बाइट में असली सुकून मिलेगा।',
  'अब मुस्कुराकर पहली बाइट लीजिए।',
  'यह दावत दिन भर याद रहेगी।',
  'मेज़ पर खुशबू और दिल में तसल्ली।',
  'डाइट प्लान को कल तक की छुट्टी मिल गई।',
  'बढ़िया खाने के आगे कोई बहाना नहीं टिकता।',
  'ताज़ा प्लेट तैयार है, बस आनंद लें।',
  'स्वाद का ऐसा सिलसिला चलते रहना चाहिए।',
  'एक बार खाया तो दोबारा मन ज़रूर करेगा।',
  'खाना अच्छा हो तो हर पल त्योहार बनता है।',
  'आज के दिन की बेस्ट चॉइस यही रही।',
  'बिना गिल्ट के मज़े से खाइए साहब!',
  'सीधे किचन से आपके चेहरे की मुस्कान तक।',
  'चम्मच उठाइए और स्वाद का जश्न मनाइए।',
];

const SYNTH_TAGS: string[] = [
  '',
  'बिलकुल ताज़ा अंदाज़ में',
  'ज़ायके के पूरे रंग के साथ',
  'फुल ऑन देसी स्वैग से',
  'बिना किसी समझौते के',
  'सिर्फ़ असली फ़ूडी के लिए',
];

/**
 * Generates original Hindi punchlines deterministically whenever the curated/AI pools run dry.
 * Strictly filters against `excludeNormalized` so previously used lines are never repeated.
 */
export function generateFallbackHindiPunchlines(
  count: number,
  excludeNormalized: Set<string>,
  preferredCategories?: PunchlineCategory[]
): Array<{ text: string; normalizedText: string; category: PunchlineCategory }> {
  const results: Array<{ text: string; normalizedText: string; category: PunchlineCategory }> = [];
  const localSeen = new Set<string>(excludeNormalized);
  const categories =
    preferredCategories && preferredCategories.length > 0
      ? preferredCategories
      : ALL_PUNCHLINE_CATEGORIES;

  const seedBase = Date.now() % 997;

  outer: for (let t = 0; t < SYNTH_TAGS.length; t += 1) {
    for (let cIdx = 0; cIdx < categories.length; cIdx += 1) {
      const cat = categories[(cIdx + seedBase) % categories.length];
      const openers = SYNTH_OPENERS[cat];
      for (let o = 0; o < openers.length; o += 1) {
        for (let k = 0; k < SYNTH_CLOSERS.length; k += 1) {
          const opener = openers[(o + seedBase) % openers.length];
          const closer = SYNTH_CLOSERS[(k + t + cIdx) % SYNTH_CLOSERS.length];
          const tag = SYNTH_TAGS[t];
          const raw = tag ? `${opener} (${tag}) — ${closer}` : `${opener} — ${closer}`;
          const text = raw.trim();
          const normalizedText = normalizePunchlineText(text);
          if (!normalizedText || localSeen.has(normalizedText)) continue;
          localSeen.add(normalizedText);
          results.push({ text, normalizedText, category: cat });
          if (results.length >= count) break outer;
        }
      }
    }
  }

  return results;
}

/**
 * Selects one unused candidate from an array while skipping any normalized lines in `excludeNormalized`.
 */
export function pickUnusedCandidate(
  candidates: CandidatePunchline[],
  excludeNormalized: Set<string>,
  seedKey?: string
): CandidatePunchline | null {
  const filtered = candidates.filter(
    (c) => c.normalizedText && !excludeNormalized.has(c.normalizedText)
  );
  if (filtered.length === 0) return null;
  if (!seedKey) {
    return filtered[Math.floor(Math.random() * filtered.length)];
  }
  let hash = 0;
  for (let i = 0; i < seedKey.length; i += 1) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) >>> 0;
  }
  return filtered[hash % filtered.length];
}

/**
 * Read-only display fallback ONLY for legacy historical orders/sessions created before
 * punchlineText was persisted onto Firestore documents. Never mutates Firestore.
 */
export function getReadOnlyLegacyPunchline(seedKey = 'vendorease-legacy-bill'): {
  text: string;
  category: PunchlineCategory;
} {
  const safeSeed = seedKey || 'vendorease-legacy-bill';
  let hash = 0;
  for (let i = 0; i < safeSeed.length; i += 1) {
    hash = (hash * 33 + safeSeed.charCodeAt(i)) >>> 0;
  }
  const picked = INITIAL_HINDI_PUNCHLINES[hash % INITIAL_HINDI_PUNCHLINES.length];
  return {
    text: picked.text,
    category: picked.category,
  };
}
