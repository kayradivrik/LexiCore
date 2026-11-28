import { describe, expect, it } from 'vitest';
import { buildQuizQuestions, type QuizItemSeed } from '../quiz';

const POOL: QuizItemSeed[] = [
  { id: '1', word: 'resilient', partOfSpeech: 'adjective', answer: 'dayanıklı, hata toleranslı', source: 'cards' },
  { id: '2', word: 'pragmatic', partOfSpeech: 'adjective', answer: 'gerçekçi, çözüm odaklı', source: 'cards' },
  { id: '3', word: 'coherent', partOfSpeech: 'adjective', answer: 'tutarlı, bütünlüklü', source: 'cards' },
  { id: '4', word: 'ambiguous', partOfSpeech: 'adjective', answer: 'muğlak, belirsiz', source: 'cards' },
  { id: '5', word: 'mitigate', partOfSpeech: 'verb', answer: 'etkisini azaltmak', source: 'cards' },
  { id: '6', word: 'escalate', partOfSpeech: 'verb', answer: 'üst seviyeye aktarmak', source: 'cards' },
];

describe('A-B-C-D Multiple-Choice Quiz Generator', () => {
  it('generates 4 unique A/B/C/D options with exactly 1 correct answer per question', () => {
    const questions = buildQuizQuestions(POOL, POOL, 5, false);
    expect(questions).toHaveLength(5);

    for (const q of questions) {
      expect(q.options).toHaveLength(4);
      expect(q.options.map((o) => o.letter)).toEqual(['A', 'B', 'C', 'D']);

      const correctOpts = q.options.filter((o) => o.isCorrect);
      expect(correctOpts).toHaveLength(1);
      expect(correctOpts[0].text).toBe(q.correctAnswer);

      const uniqueTexts = new Set(q.options.map((o) => o.text.toLowerCase()));
      expect(uniqueTexts.size).toBe(4);
    }
  });

  it('still builds valid 4-option mistake retry questions even from a single missed word', () => {
    const singleMistake = [POOL[0]];
    const questions = buildQuizQuestions(singleMistake, POOL, 10, true);
    expect(questions).toHaveLength(1);
    expect(questions[0].isMistakeRetry).toBe(true);
    expect(questions[0].options).toHaveLength(4);
    expect(questions[0].options.filter((o) => o.isCorrect)).toHaveLength(1);
  });
});
