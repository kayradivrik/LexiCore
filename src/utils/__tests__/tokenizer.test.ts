import { describe, expect, it } from 'vitest';
import {
  buildClozeSentence,
  isClozeAnswerCorrect,
  normalizeWord,
  tokenizeText,
} from '../tokenizer';

describe('Context Studio Tokenizer & Cloze Generator', () => {
  it('splits paragraphs and strips SRT subtitle numbers/timestamps cleanly', () => {
    const srt = `1
00:01:12,000 --> 00:01:15,500
Look, we cannot put off this decision.

2
00:01:16,000 --> 00:01:20,000
We will figure out what happened!`;

    const sentences = tokenizeText(srt);
    expect(sentences).toHaveLength(2);
    expect(sentences[0].text).toBe('Look, we cannot put off this decision.');
    expect(sentences[1].text).toBe('We will figure out what happened!');
    expect(sentences[0].tokens.filter((t) => t.isWord).map((t) => t.normalized)).toEqual([
      'look',
      'we',
      'cannot',
      'put',
      'off',
      'this',
      'decision',
    ]);
  });

  it('builds exact and inflection-tolerant Cloze blanks', () => {
    const exact = buildClozeSentence(
      'An offline-first architecture makes the app resilient.',
      'resilient'
    );
    expect(exact.matched).toBe(true);
    expect(exact.answer).toBe('resilient');
    expect(exact.before).toBe('An offline-first architecture makes the app ');
    expect(exact.after).toBe('.');

    const inflected = buildClozeSentence(
      'We spent an hour troubleshooting the VPN timeout.',
      'troubleshoot'
    );
    expect(inflected.matched).toBe(true);
    expect(inflected.answer).toBe('troubleshooting');

    const phrase = buildClozeSentence(
      'The team carried out a full load test before launch.',
      'carry out'
    );
    expect(phrase.matched).toBe(true);
    expect(phrase.answer).toBe('carried out');
  });

  it('validates user Cloze inputs case-insensitively against both inflected and base forms', () => {
    expect(isClozeAnswerCorrect('Troubleshooting', 'troubleshooting', 'troubleshoot')).toBe(true);
    expect(isClozeAnswerCorrect('troubleshoot', 'troubleshooting', 'troubleshoot')).toBe(true);
    expect(isClozeAnswerCorrect('rollback', 'troubleshooting', 'troubleshoot')).toBe(false);
  });

  it('normalizes curly apostrophes and surrounding punctuation', () => {
    expect(normalizeWord('“Don’t!”')).toBe("don't");
  });
});
