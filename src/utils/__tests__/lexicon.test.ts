import { describe, expect, it } from 'vitest';
import meta from '../../../public/data/lexicon-meta.json';
import shardA from '../../../public/data/lexicon-a1a2.json';
import shardB from '../../../public/data/lexicon-b1b2.json';
import shardC1 from '../../../public/data/lexicon-c1.json';
import shardC2a from '../../../public/data/lexicon-c2a.json';
import shardC2b from '../../../public/data/lexicon-c2b.json';
import {
  filterLexicon,
  getLexiconContextSentence,
  pickBatchFromLexicon,
  type LexiconWord,
} from '../lexicon';

const SAMPLE_WORDS: LexiconWord[] = [
  {
    word: 'resilient',
    pos: 'a',
    posLabel: 'adjective',
    posTr: 'Sıfat',
    level: 'b1b2',
    levelLabel: 'B1–B2 Orta',
    ipa: '/rɪˈzɪljənt/',
    definition: 'recovering readily from adversity, depression, or the like',
    example: 'a resilient spirit',
    rank: 4200,
  },
  {
    word: 'resolve',
    pos: 'v',
    posLabel: 'verb',
    posTr: 'Fiil',
    level: 'a1a2',
    levelLabel: 'A1–A2 Temel',
    ipa: '/rɪˈzɑːlv/',
    definition: 'find the solution to a problem or question',
    example: '',
    rank: 1500,
  },
  {
    word: 'algorithm',
    pos: 'n',
    posLabel: 'noun',
    posTr: 'İsim',
    level: 'c1',
    levelLabel: 'C1 İleri',
    ipa: '/ˈælɡərɪðəm/',
    definition: 'a precise rule specifying how to solve some problem',
    example: '',
    rank: 12000,
  },
];

describe('45,000-Word Offline Lexicon Engine', () => {
  it('bundles over 40,000 genuine offline words across all JSON shards', () => {
    expect(meta.totalWords).toBeGreaterThanOrEqual(40_000);
    const actualTotal =
      shardA.length + shardB.length + shardC1.length + shardC2a.length + shardC2b.length;
    expect(actualTotal).toBe(meta.totalWords);
    expect(actualTotal).toBe(45_000);
  });

  it('filters by query, level, POS, and prioritizes exact/prefix matches', () => {
    const byPrefix = filterLexicon(SAMPLE_WORDS, { query: 'res' });
    expect(byPrefix.map((w) => w.word)).toEqual(['resilient', 'resolve']);

    const byLevel = filterLexicon(SAMPLE_WORDS, { level: 'c1' });
    expect(byLevel.map((w) => w.word)).toEqual(['algorithm']);

    const withExamples = filterLexicon(SAMPLE_WORDS, { onlyWithExample: true });
    expect(withExamples.map((w) => w.word)).toEqual(['resilient']);
  });

  it('picks non-duplicate batches and produces clean context sentences', () => {
    const existing = new Set(['resolve']);
    const batch = pickBatchFromLexicon(SAMPLE_WORDS, 2, existing, 'frequency');
    expect(batch.map((w) => w.word)).toEqual(['resilient', 'algorithm']);

    expect(getLexiconContextSentence(SAMPLE_WORDS[0])).toBe('A resilient spirit.');
    expect(getLexiconContextSentence(SAMPLE_WORDS[1])).toContain('"resolve"');
  });
});
