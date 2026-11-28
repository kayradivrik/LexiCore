/**
 * Enforces English-only messaging in LexiCore chat rooms (#english-lounge & DMs).
 * Blocks Cyrillic (Russian), Turkish & German diacritics, and unambiguous ASCII Turkish/German words
 * while permitting valid English text, contractions, numbers, URLs, and punctuation.
 */

const CYRILLIC_RE = /[\u0400-\u04FF]/;
const TURKISH_ONLY_CHAR_RE = /[çğıİşÇĞŞ]/;
const GERMAN_ONLY_CHAR_RE = /[äÄß]/;
const SHARED_DIACRITIC_RE = /[öüÖÜ]/;

// Strictly unambiguous non-English ASCII words (never colliding with valid English words)
const TURKISH_ASCII_WORDS = new Set([
  'merhaba',
  'selam',
  'selamlar',
  'naber',
  'nabersin',
  'nasilsin',
  'nasilsiniz',
  'iyiyim',
  'tesekkur',
  'tesekkurler',
  'sagol',
  'sagolasin',
  'eyvallah',
  'kanka',
  'kardesim',
  'dostum',
  'hocam',
  'abi',
  'abla',
  'tamam',
  'evet',
  'hayir',
  'lutfen',
  'gorusuruz',
  'gunaydin',
  'hosgeldin',
  'hosbulduk',
  'arkadas',
  'arkadaslar',
  'bugun',
  'yarin',
  'cunku',
  'degil',
  'bilmiyorum',
  'biliyorum',
  'anlamadim',
  'anladim',
  'geliyorum',
  'gidiyorum',
  'istiyorum',
  'yapiyorum',
  'calisiyorum',
  'guzel',
  'harika',
  'kesinlikle',
  'nasil',
  'nerede',
  'neden',
  'nicin',
  'olur',
  'olmaz',
  'yok',
  'benim',
  'senin',
  'bizim',
  'sizin',
  'icin',
  'fakat',
  'ancak',
  'cok',
  'biraz',
  'simdi',
  'sonra',
  'once',
  'burada',
  'orada',
  'herkes',
  'kimse',
  'bisey',
  'birsey',
  'ingilizce',
  'turkce',
  'almanca',
  'rusca',
  'kolay',
  'gelsin',
  'basarilar',
  'geceler',
  'aksamlar',
]);

const GERMAN_ASCII_WORDS = new Set([
  'hallo',
  'guten',
  'morgen',
  'abend',
  'nacht',
  'danke',
  'dankeschoen',
  'bitte',
  'tschuss',
  'tschuess',
  'aufwiedersehen',
  'gehts',
  'geht',
  'ich',
  'dich',
  'mich',
  'euch',
  'nicht',
  'nichts',
  'und',
  'oder',
  'aber',
  'warum',
  'weil',
  'heute',
  'freund',
  'freunde',
  'deutsch',
  'englisch',
  'sprechen',
  'sprichst',
  'lernen',
  'lerne',
  'verstehen',
  'verstehe',
  'entschuldigung',
  'genau',
  'naturlich',
  'natuerlich',
  'wirklich',
  'vielleicht',
  'zusammen',
  'arbeit',
  'arbeiten',
  'schule',
  'haus',
  'zeit',
  'sehr',
  'kein',
  'keine',
  'keinen',
  'doch',
  'schon',
  'schoen',
  'jetzt',
  'immer',
  'wieder',
  'alles',
  'etwas',
  'gerne',
  'gern',
  'moechte',
  'kannst',
  'bist',
  'haben',
  'habe',
  'sind',
  'seid',
  'mein',
  'meine',
  'dein',
  'deine',
  'unser',
  'einen',
  'eine',
  'einem',
  'einer',
  'dieser',
  'diese',
  'dieses',
  'wohin',
  'woher',
  'wann',
  'wieso',
  'trotzdem',
]);

const NON_ENGLISH_PHRASES = [
  /\bne\s+haber\b/i,
  /\biyi\s+geceler\b/i,
  /\biyi\s+aksamlar\b/i,
  /\bwie\s+geht/i,
  /\bkein\s+problem\b/i,
  /\bsehr\s+gut\b/i,
  /\bbis\s+bald\b/i,
  /\bbis\s+morgen\b/i,
  /\bprivet\b/i,
  /\bspasibo\b/i,
  /\bkak\s+dela\b/i,
  /\bhorosho\b/i,
  /\bkhorosho\b/i,
  /\bpozhaluysta\b/i,
];

/**
 * @param {string} rawText
 * @returns {{ ok: true } | { ok: false, reason: 'cyrillic' | 'turkish' | 'german' | 'non_english' }}
 */
export function validateEnglishOnlyMessage(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return { ok: true };

  // Strip URLs before checking characters/words
  const cleaned = text.replace(/https?:\/\/\S+/gi, ' ');

  if (CYRILLIC_RE.test(cleaned)) {
    return { ok: false, reason: 'cyrillic' };
  }
  if (TURKISH_ONLY_CHAR_RE.test(cleaned)) {
    return { ok: false, reason: 'turkish' };
  }
  if (GERMAN_ONLY_CHAR_RE.test(cleaned)) {
    return { ok: false, reason: 'german' };
  }

  const tokens = cleaned
    .toLowerCase()
    .replace(/[^a-z'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (const tok of tokens) {
    if (TURKISH_ASCII_WORDS.has(tok)) {
      return { ok: false, reason: 'turkish' };
    }
    if (GERMAN_ASCII_WORDS.has(tok)) {
      return { ok: false, reason: 'german' };
    }
  }

  for (const rx of NON_ENGLISH_PHRASES) {
    if (rx.test(cleaned)) {
      return { ok: false, reason: 'non_english' };
    }
  }

  if (SHARED_DIACRITIC_RE.test(cleaned)) {
    return { ok: false, reason: 'non_english' };
  }

  return { ok: true };
}
