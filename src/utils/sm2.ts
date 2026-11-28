import type { CardState, ReviewRating, WordCard } from '../types';

export interface SM2Input {
  interval: number;
  repetition: number;
  easeFactor: number;
  lapses: number;
  state: CardState;
}

export interface SM2Result {
  interval: number; // in days
  repetition: number;
  easeFactor: number;
  lapses: number;
  state: CardState;
  nextReviewDate: number; // epoch ms
  delayMs: number;
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const MIN_EASE_FACTOR = 1.3;
export const DEFAULT_EASE_FACTOR = 2.5;

/**
 * SuperMemo-2 (SM-2) spaced repetition quality mapping:
 * - again -> q = 1 (lapse / reset)
 * - hard  -> q = 3 (difficult recall)
 * - good  -> q = 4 (standard recall)
 * - easy  -> q = 5 (effortless recall)
 */
const QUALITY_MAP: Record<ReviewRating, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
};

/**
 * Core SM-2 ease factor formula:
 * EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
 */
export function computeNewEaseFactor(currentEF: number, quality: number): number {
  const delta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  const next = Number((currentEF + delta).toFixed(2));
  return Math.max(MIN_EASE_FACTOR, next);
}

/**
 * Computes the next SM-2 scheduling state for a card given a user rating.
 * - For brand-new cards (repetition === 0):
 *     again -> 1 minute (1dk)
 *     hard  -> 12 hours (12sa)
 *     good  -> 1 day (1g)
 *     easy  -> 4 days (4g)
 * - For maturing cards (repetition >= 1), uses standard SM-2 exponential intervals.
 */
export function calculateSM2(
  card: Pick<WordCard, 'interval' | 'repetition' | 'easeFactor' | 'lapses' | 'state'>,
  rating: ReviewRating,
  now: number = Date.now()
): SM2Result {
  const quality = QUALITY_MAP[rating];
  const currentEF = card.easeFactor || DEFAULT_EASE_FACTOR;
  const currentRep = card.repetition || 0;
  const currentInterval = card.interval || 0;
  const currentLapses = card.lapses || 0;

  // Rating: Again (Tekrar - 1dk) -> Reset repetition & relearn
  if (rating === 'again') {
    const easeFactor = Math.max(MIN_EASE_FACTOR, Number((currentEF - 0.2).toFixed(2)));
    const delayMs = 1 * MINUTE_MS;
    return {
      interval: 0,
      repetition: 0,
      easeFactor,
      lapses: currentLapses + (currentRep > 0 ? 1 : 0),
      state: currentRep > 0 ? 'relearning' : 'learning',
      delayMs,
      nextReviewDate: now + delayMs,
    };
  }

  const easeFactor = computeNewEaseFactor(currentEF, quality);
  let nextInterval: number;
  let nextRepetition: number;
  let nextState: CardState;

  if (rating === 'hard') {
    if (currentRep === 0) {
      // 12 hours (0.5 day)
      nextInterval = 0.5;
      nextRepetition = 1;
      nextState = 'learning';
    } else if (currentRep === 1) {
      nextInterval = Math.max(1, Math.round(Math.max(1, currentInterval) * 1.2));
      nextRepetition = 2;
      nextState = 'review';
    } else {
      nextInterval = Math.max(currentInterval + 1, Math.round(currentInterval * 1.2));
      nextRepetition = currentRep + 1;
      nextState = 'review';
    }
  } else if (rating === 'good') {
    if (currentRep === 0) {
      nextInterval = 1;
      nextRepetition = 1;
      nextState = 'learning';
    } else if (currentRep === 1) {
      nextInterval = 6;
      nextRepetition = 2;
      nextState = 'review';
    } else {
      nextInterval = Math.max(currentInterval + 1, Math.round(currentInterval * easeFactor));
      nextRepetition = currentRep + 1;
      nextState = 'review';
    }
  } else {
    // easy (q = 5)
    if (currentRep === 0) {
      nextInterval = 4;
      nextRepetition = 1;
      nextState = 'review';
    } else if (currentRep === 1) {
      nextInterval = 10;
      nextRepetition = 2;
      nextState = 'review';
    } else {
      nextInterval = Math.max(
        currentInterval + 2,
        Math.round(currentInterval * easeFactor * 1.3)
      );
      nextRepetition = currentRep + 1;
      nextState = 'review';
    }
  }

  const delayMs = Math.round(nextInterval * DAY_MS);

  return {
    interval: nextInterval,
    repetition: nextRepetition,
    easeFactor,
    lapses: currentLapses,
    state: nextState,
    delayMs,
    nextReviewDate: now + delayMs,
  };
}

/**
 * Formats an SM-2 delay into concise Turkish interval labels (1dk, 12sa, 1g, 4g, 2.1ay).
 */
export function formatIntervalTr(delayMs: number): string {
  const minutes = Math.round(delayMs / MINUTE_MS);
  if (minutes < 60) {
    return `${Math.max(1, minutes)}dk`;
  }
  const hours = delayMs / HOUR_MS;
  if (hours < 24) {
    return `${Math.round(hours)}sa`;
  }
  const days = delayMs / DAY_MS;
  if (days < 30) {
    return `${Math.round(days)}g`;
  }
  if (days < 365) {
    const months = days / 30;
    return months >= 10 ? `${Math.round(months)}ay` : `${months.toFixed(1).replace('.0', '')}ay`;
  }
  const years = days / 365;
  return `${years.toFixed(1).replace('.0', '')}y`;
}

/**
 * Returns preview labels for all 4 SM-2 rating buttons for a given card.
 */
export function getRatingPreviews(
  card: Pick<WordCard, 'interval' | 'repetition' | 'easeFactor' | 'lapses' | 'state'>
): Record<ReviewRating, string> {
  const now = Date.now();
  return {
    again: formatIntervalTr(calculateSM2(card, 'again', now).delayMs),
    hard: formatIntervalTr(calculateSM2(card, 'hard', now).delayMs),
    good: formatIntervalTr(calculateSM2(card, 'good', now).delayMs),
    easy: formatIntervalTr(calculateSM2(card, 'easy', now).delayMs),
  };
}

/**
 * Creates default SM-2 fields for a newly added card so it is immediately ready for study.
 */
export function createInitialSM2Fields(now: number = Date.now()) {
  return {
    interval: 0,
    repetition: 0,
    easeFactor: DEFAULT_EASE_FACTOR,
    nextReviewDate: now,
    lapses: 0,
    state: 'new' as CardState,
  };
}
