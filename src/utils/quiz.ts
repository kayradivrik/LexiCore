import type { QuizMistake, WordCard } from '../types';
import { getLexiconContextSentence, type LexiconWord } from './lexicon';

export type QuizOptionLetter = 'A' | 'B' | 'C' | 'D';

export interface QuizOption {
  letter: QuizOptionLetter;
  text: string;
  isCorrect: boolean;
}

export interface QuizQuestion {
  id: string;
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  correctAnswer: string;
  contextSentence?: string;
  source: 'cards' | 'lexicon';
  deckId?: string;
  cardId?: string;
  options: QuizOption[];
  isMistakeRetry: boolean;
}

export interface QuizItemSeed {
  id: string;
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  answer: string;
  contextSentence?: string;
  source: 'cards' | 'lexicon';
  deckId?: string;
  cardId?: string;
}

const LETTERS: QuizOptionLetter[] = ['A', 'B', 'C', 'D'];

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function cardToQuizSeed(card: WordCard): QuizItemSeed {
  return {
    id: card.id,
    word: card.word,
    phonetic: card.phonetic,
    partOfSpeech: card.partOfSpeech,
    answer: (card.translation || card.definition || card.word).trim(),
    contextSentence: card.contextSentence,
    source: 'cards',
    deckId: card.deckId,
    cardId: card.id,
  };
}

export function lexiconToQuizSeed(entry: LexiconWord): QuizItemSeed {
  return {
    id: `lex-${entry.word}-${entry.rank}`,
    word: entry.word,
    phonetic: entry.ipa,
    partOfSpeech: entry.posLabel,
    answer: entry.definition.trim(),
    contextSentence: getLexiconContextSentence(entry),
    source: 'lexicon',
  };
}

export function mistakeToQuizSeed(m: QuizMistake): QuizItemSeed {
  return {
    id: m.id,
    word: m.word,
    phonetic: m.phonetic,
    partOfSpeech: m.partOfSpeech,
    answer: m.correctAnswer.trim(),
    contextSentence: m.contextSentence,
    source: m.source,
    deckId: m.deckId,
  };
}

const FALLBACK_DISTRACTORS = [
  'geçici olarak ertelemek veya durdurmak',
  'beklenmedik bir şekilde hızla artmak',
  'bir süreci basitleştirip düzenlemek',
  'karşılıklı uzlaşma ve uyum sağlamak',
];

/**
 * Generates A / B / C / D multiple-choice questions for the given targets.
 * Guarantees 4 unique choices per question with exactly 1 correct option.
 */
export function buildQuizQuestions(
  targets: QuizItemSeed[],
  distractorPool: QuizItemSeed[],
  count: number,
  isMistakeRetry: boolean = false
): QuizQuestion[] {
  if (targets.length === 0) return [];

  const shuffledTargets = shuffleInPlace([...targets]).slice(0, Math.min(count, targets.length));
  const combinedPool = distractorPool.length >= 4 ? distractorPool : [...targets, ...distractorPool];

  return shuffledTargets.map((target) => {
    const correctNorm = target.answer.toLowerCase();
    const usedTexts = new Set<string>([correctNorm]);
    const distractorTexts: string[] = [];

    // Prefer distractors with the same part of speech & same source for realistic challenge
    const samePos = combinedPool.filter(
      (item) =>
        item.word.toLowerCase() !== target.word.toLowerCase() &&
        item.partOfSpeech &&
        item.partOfSpeech === target.partOfSpeech
    );
    const others = combinedPool.filter(
      (item) => item.word.toLowerCase() !== target.word.toLowerCase()
    );

    const pickFrom = (list: QuizItemSeed[]) => {
      const sample = shuffleInPlace([...list]);
      for (const item of sample) {
        if (distractorTexts.length >= 3) break;
        const norm = item.answer.toLowerCase();
        if (!norm || usedTexts.has(norm)) continue;
        usedTexts.add(norm);
        distractorTexts.push(item.answer);
      }
    };

    pickFrom(samePos);
    if (distractorTexts.length < 3) {
      pickFrom(others);
    }

    // Safety fallback if pool is tiny (<4 cards)
    for (const fb of FALLBACK_DISTRACTORS) {
      if (distractorTexts.length >= 3) break;
      if (!usedTexts.has(fb.toLowerCase())) {
        usedTexts.add(fb.toLowerCase());
        distractorTexts.push(fb);
      }
    }

    const rawOptions = shuffleInPlace([
      { text: target.answer, isCorrect: true },
      ...distractorTexts.slice(0, 3).map((text) => ({ text, isCorrect: false })),
    ]);

    const options: QuizOption[] = rawOptions.map((opt, idx) => ({
      letter: LETTERS[idx],
      text: opt.text,
      isCorrect: opt.isCorrect,
    }));

    return {
      id: `${target.id}-${Math.random().toString(36).slice(2, 6)}`,
      word: target.word,
      phonetic: target.phonetic,
      partOfSpeech: target.partOfSpeech,
      correctAnswer: target.answer,
      contextSentence: target.contextSentence,
      source: target.source,
      deckId: target.deckId,
      cardId: target.cardId,
      options,
      isMistakeRetry,
    };
  });
}
