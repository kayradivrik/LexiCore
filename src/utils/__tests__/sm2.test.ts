import { describe, expect, it } from 'vitest';
import {
  calculateSM2,
  computeNewEaseFactor,
  createInitialSM2Fields,
  DEFAULT_EASE_FACTOR,
  formatIntervalTr,
  getRatingPreviews,
} from '../sm2';

describe('SM-2 Spaced Repetition Algorithm', () => {
  it('shows exact Turkish initial intervals for new cards (1dk, 12sa, 1g, 4g)', () => {
    const fresh = createInitialSM2Fields(1_000_000);
    const previews = getRatingPreviews(fresh);
    expect(previews).toEqual({
      again: '1dk',
      hard: '12sa',
      good: '1g',
      easy: '4g',
    });
  });

  it('progresses intervals exponentially on consecutive Good ratings (1g -> 6g -> 15g)', () => {
    const t0 = 1_700_000_000_000;
    const fresh = createInitialSM2Fields(t0);

    const step1 = calculateSM2(fresh, 'good', t0);
    expect(step1.interval).toBe(1);
    expect(step1.repetition).toBe(1);
    expect(step1.easeFactor).toBe(DEFAULT_EASE_FACTOR);

    const step2 = calculateSM2(step1, 'good', t0 + 86_400_000);
    expect(step2.interval).toBe(6);
    expect(step2.repetition).toBe(2);
    expect(step2.state).toBe('review');

    const step3 = calculateSM2(step2, 'good', t0 + 7 * 86_400_000);
    expect(step3.interval).toBe(15); // round(6 * 2.5)
    expect(step3.repetition).toBe(3);
  });

  it('resets repetition and increments lapses on Again rating while respecting EF floor 1.3', () => {
    const t0 = 1_700_000_000_000;
    const mature = {
      interval: 15,
      repetition: 3,
      easeFactor: 1.35,
      lapses: 1,
      state: 'review' as const,
    };

    const lapsed = calculateSM2(mature, 'again', t0);
    expect(lapsed.repetition).toBe(0);
    expect(lapsed.interval).toBe(0);
    expect(lapsed.lapses).toBe(2);
    expect(lapsed.state).toBe('relearning');
    expect(lapsed.easeFactor).toBe(1.3);
    expect(lapsed.nextReviewDate - t0).toBe(60_000);
  });

  it('increases ease factor on Easy ratings and clamps low quality at 1.3', () => {
    expect(computeNewEaseFactor(2.5, 5)).toBe(2.6);
    expect(computeNewEaseFactor(2.5, 3)).toBe(2.36);
    expect(computeNewEaseFactor(1.3, 1)).toBe(1.3);
  });

  it('formats durations into concise Turkish labels', () => {
    expect(formatIntervalTr(60_000)).toBe('1dk');
    expect(formatIntervalTr(12 * 3_600_000)).toBe('12sa');
    expect(formatIntervalTr(4 * 86_400_000)).toBe('4g');
    expect(formatIntervalTr(45 * 86_400_000)).toBe('1.5ay');
    expect(formatIntervalTr(400 * 86_400_000)).toBe('1.1y');
  });
});
