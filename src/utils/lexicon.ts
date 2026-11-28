export type LexiconLevel = 'a1a2' | 'b1b2' | 'c1' | 'c2';
export type LexiconPOS = 'n' | 'v' | 'a' | 'r';

export interface LexiconWord {
  word: string;
  pos: LexiconPOS;
  posLabel: string;
  posTr: string;
  level: LexiconLevel;
  levelLabel: string;
  ipa: string;
  definition: string;
  example: string;
  rank: number;
}

type RawTuple = [string, LexiconPOS, string, string, string?];

interface ShardSpec {
  id: string;
  level: LexiconLevel;
  levelLabel: string;
  file: string;
}

export const LEXICON_SHARDS: ShardSpec[] = [
  { id: 'a1a2', level: 'a1a2', levelLabel: 'A1–A2 Temel', file: '/data/lexicon-a1a2.json' },
  { id: 'b1b2', level: 'b1b2', levelLabel: 'B1–B2 Orta', file: '/data/lexicon-b1b2.json' },
  { id: 'c1', level: 'c1', levelLabel: 'C1 İleri', file: '/data/lexicon-c1.json' },
  { id: 'c2a', level: 'c2', levelLabel: 'C2 Akademik', file: '/data/lexicon-c2a.json' },
  { id: 'c2b', level: 'c2', levelLabel: 'C2 Akademik', file: '/data/lexicon-c2b.json' },
];

export const POS_INFO: Record<LexiconPOS, { en: string; tr: string }> = {
  n: { en: 'noun', tr: 'İsim' },
  v: { en: 'verb', tr: 'Fiil' },
  a: { en: 'adjective', tr: 'Sıfat' },
  r: { en: 'adverb', tr: 'Zarf' },
};

export const LEVEL_OPTIONS: Array<{ id: 'all' | LexiconLevel; label: string; desc: string }> = [
  { id: 'all', label: 'Tümü (45.000)', desc: 'Tüm İngilizce sözlük' },
  { id: 'a1a2', label: 'A1–A2 Temel', desc: 'En sık 3.000 kelime' },
  { id: 'b1b2', label: 'B1–B2 Orta', desc: '8.000 günlük & iş kelimesi' },
  { id: 'c1', label: 'C1 İleri', desc: '11.000 ileri seviye kelime' },
  { id: 'c2', label: 'C2 Akademik', desc: '23.000 teknik & akademik kelime' },
];

let cachedList: LexiconWord[] | null = null;
let cachedMap: Map<string, LexiconWord> | null = null;
let loadPromise: Promise<LexiconWord[]> | null = null;

/**
 * Loads all 45,000 offline lexicon words from Workbox-precached JSON shards.
 * Parsed once and memoized in memory for instant (<15ms) search & O(1) lookup.
 */
export async function loadOfflineLexicon(
  onProgress?: (loadedShards: number, totalShards: number) => void
): Promise<LexiconWord[]> {
  if (cachedList) {
    onProgress?.(LEXICON_SHARDS.length, LEXICON_SHARDS.length);
    return cachedList;
  }

  if (!loadPromise) {
    loadPromise = (async () => {
      let completed = 0;
      const results = await Promise.all(
        LEXICON_SHARDS.map(async (shard) => {
          const resp = await fetch(shard.file);
          if (!resp.ok) {
            throw new Error(`Sözlük paketi yüklenemedi: ${shard.file}`);
          }
          const tuples = (await resp.json()) as RawTuple[];
          completed++;
          onProgress?.(completed, LEXICON_SHARDS.length);
          return { shard, tuples };
        })
      );

      const list: LexiconWord[] = [];
      const map = new Map<string, LexiconWord>();
      let rank = 1;

      for (const { shard, tuples } of results) {
        for (const t of tuples) {
          const posMeta = POS_INFO[t[1]] ?? POS_INFO.n;
          const entry: LexiconWord = {
            word: t[0],
            pos: t[1],
            posLabel: posMeta.en,
            posTr: posMeta.tr,
            level: shard.level,
            levelLabel: shard.levelLabel,
            ipa: t[2] || '',
            definition: t[3] || '',
            example: t[4] || '',
            rank: rank++,
          };
          list.push(entry);
          if (!map.has(entry.word)) {
            map.set(entry.word, entry);
          }
        }
      }

      cachedList = list;
      cachedMap = map;
      return list;
    })();
  }

  return loadPromise;
}

/**
 * O(1) lookup of any word in the 45,000-word offline lexicon.
 * Loads shards lazily if not yet initialized.
 */
export async function lookupInOfflineLexicon(word: string): Promise<LexiconWord | null> {
  const key = word.trim().toLowerCase();
  if (!key) return null;
  if (!cachedMap) {
    try {
      await loadOfflineLexicon();
    } catch {
      return null;
    }
  }
  return cachedMap?.get(key) ?? null;
}

export interface LexiconFilterOptions {
  query?: string;
  level?: 'all' | LexiconLevel;
  pos?: 'all' | LexiconPOS;
  letter?: string; // 'all' or 'a'..'z'
  onlyWithExample?: boolean;
}

/**
 * Fast client-side filtering across all 45,000 offline lexicon entries.
 * Prioritizes exact and prefix matches when a search query is entered.
 */
export function filterLexicon(
  words: LexiconWord[],
  opts: LexiconFilterOptions
): LexiconWord[] {
  const q = (opts.query || '').trim().toLowerCase();
  const level = opts.level || 'all';
  const pos = opts.pos || 'all';
  const letter = (opts.letter || 'all').toLowerCase();
  const onlyEx = Boolean(opts.onlyWithExample);

  const exactMatches: LexiconWord[] = [];
  const prefixMatches: LexiconWord[] = [];
  const otherMatches: LexiconWord[] = [];

  for (let i = 0; i < words.length; i++) {
    const item = words[i];
    if (level !== 'all' && item.level !== level) continue;
    if (pos !== 'all' && item.pos !== pos) continue;
    if (letter !== 'all' && !item.word.startsWith(letter)) continue;
    if (onlyEx && !item.example) continue;

    if (!q) {
      otherMatches.push(item);
      continue;
    }

    if (item.word === q) {
      exactMatches.push(item);
    } else if (item.word.startsWith(q)) {
      prefixMatches.push(item);
    } else if (item.word.includes(q) || item.definition.toLowerCase().includes(q)) {
      otherMatches.push(item);
    }
  }

  return q ? [...exactMatches, ...prefixMatches, ...otherMatches] : otherMatches;
}

/**
 * Builds a clean context sentence for a lexicon entry (uses genuine WordNet example when present).
 */
export function getLexiconContextSentence(entry: LexiconWord): string {
  if (entry.example && entry.example.trim().length > 0) {
    const ex = entry.example.trim();
    const capitalized = ex.charAt(0).toUpperCase() + ex.slice(1);
    return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
  }
  return `In English, "${entry.word}" (${entry.posLabel}) means: ${entry.definition}.`;
}

/**
 * Selects N unique words from the filtered lexicon that are not already in the user's deck pool,
 * prioritizing words with authentic example sentences.
 */
export function pickBatchFromLexicon(
  pool: LexiconWord[],
  count: number,
  existingWords: Set<string>,
  mode: 'frequency' | 'random' = 'frequency'
): LexiconWord[] {
  const candidates = pool.filter((w) => !existingWords.has(w.word.toLowerCase()));
  if (candidates.length === 0) return [];

  if (mode === 'frequency') {
    const withEx = candidates.filter((w) => Boolean(w.example));
    const chosen = withEx.length >= count ? withEx.slice(0, count) : candidates.slice(0, count);
    return chosen;
  }

  // Fisher-Yates partial shuffle prioritizing entries with examples
  const withEx = candidates.filter((w) => Boolean(w.example));
  const source = withEx.length >= count ? [...withEx] : [...candidates];
  const limit = Math.min(count, source.length);
  for (let i = 0; i < limit; i++) {
    const j = i + Math.floor(Math.random() * (source.length - i));
    const tmp = source[i];
    source[i] = source[j];
    source[j] = tmp;
  }
  return source.slice(0, limit);
}
