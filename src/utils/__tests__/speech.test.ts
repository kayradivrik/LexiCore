import { describe, expect, it } from 'vitest';
import { comparePronunciation, getSpeechErrorMessageTr } from '../speech';

describe('Shadowing Pronunciation LCS Comparison', () => {
  it('scores 100% when target and spoken sentence match ignoring punctuation and case', () => {
    const res = comparePronunciation(
      'Let us wrap up the discussion today!',
      'let us wrap up the discussion today'
    );
    expect(res.accuracy).toBe(100);
    expect(res.matchedCount).toBe(7);
    expect(res.items.every((i) => i.matched)).toBe(true);
    expect(res.extraWords).toEqual([]);
  });

  it('aligns skipped words accurately via LCS without breaking subsequent matches', () => {
    const res = comparePronunciation(
      'Let us wrap up the discussion today.',
      'Let us wrap up discussion today'
    );
    expect(res.matchedCount).toBe(6);
    expect(res.totalCount).toBe(7);
    expect(res.accuracy).toBe(86);
    expect(res.items.find((i) => i.normalized === 'the')?.matched).toBe(false);
    expect(res.items.find((i) => i.normalized === 'today')?.matched).toBe(true);
  });

  it('handles contractions gracefully (do not <-> don’t)', () => {
    const res = comparePronunciation(
      'Do not put off your review.',
      "don't put off your review"
    );
    expect(res.accuracy).toBe(100);
  });

  it('maps speech recognition error codes to clear Turkish messages', () => {
    expect(getSpeechErrorMessageTr('not-allowed')).toContain('Mikrofon');
    expect(getSpeechErrorMessageTr('no-speech')).toContain('Ses algılanamadı');
  });
});
