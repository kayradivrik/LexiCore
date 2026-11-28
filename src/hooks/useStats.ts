import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, getLocalDateKey, getYesterdayDateKey } from '../db/db';
import type { Deck, UserSettings, WordCard } from '../types';

export interface DeckSummary {
  deck: Deck;
  totalCards: number;
  dueCards: number;
  learnedCards: number;
  newCards: number;
}

export interface DayActivity {
  dateKey: string;
  label: string;
  count: number;
  isToday: boolean;
}

export interface DashboardStats {
  settings: UserSettings;
  activeStreak: number;
  totalCards: number;
  learnedCards: number;
  masteredCards: number;
  dueTodayCount: number;
  reviewsTodayCount: number;
  practiceTodayCount: number;
  totalActivityToday: number;
  shadowingAvgAccuracy: number | null;
  shadowingSessionsCount: number;
  quizMistakesCount: number;
  notesCount: number;
  notesLatestUpdatedAt: number;
  dailyGoal: number;
  dailyGoalPercent: number;
  deckSummaries: DeckSummary[];
  weeklyActivity: DayActivity[];
  allCards: WordCard[];
}

const TR_SHORT_DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

export function useStats(): DashboardStats | undefined {
  return useLiveQuery(async () => {
    const now = Date.now();
    const todayKey = getLocalDateKey(now);
    const yesterdayKey = getYesterdayDateKey(now);

    const [decks, cards, logs, practiceLogs, quizMistakesCount, notes, rawSettings] =
      await Promise.all([
        db.decks.orderBy('createdAt').toArray(),
        db.cards.toArray(),
        db.reviewLogs.toArray(),
        db.practiceLogs.toArray(),
        db.quizMistakes.count(),
        db.notes.toArray(),
        db.settings.get('main'),
      ]);

    const settings = rawSettings ?? DEFAULT_SETTINGS;

    const activeStreak =
      settings.lastStudyDate === todayKey || settings.lastStudyDate === yesterdayKey
        ? settings.streakCount
        : 0;

    const dueTodayCount = cards.filter((c) => c.nextReviewDate <= now).length;
    const learnedCards = cards.filter((c) => c.repetition >= 1).length;
    const masteredCards = cards.filter((c) => c.interval >= 7).length;

    const activityByDate = new Map<string, number>();
    let reviewsTodayCount = 0;
    for (const log of logs) {
      activityByDate.set(log.dateKey, (activityByDate.get(log.dateKey) || 0) + 1);
      if (log.dateKey === todayKey) reviewsTodayCount++;
    }

    let practiceTodayCount = 0;
    let shadowingSum = 0;
    let shadowingCount = 0;
    for (const p of practiceLogs) {
      activityByDate.set(p.dateKey, (activityByDate.get(p.dateKey) || 0) + 1);
      if (p.dateKey === todayKey) practiceTodayCount++;
      if (p.type === 'shadowing') {
        shadowingSum += p.accuracy;
        shadowingCount++;
      }
    }

    const totalActivityToday = reviewsTodayCount + practiceTodayCount;
    const dailyGoal = Math.max(1, settings.dailyGoal);
    const dailyGoalPercent = Math.min(100, Math.round((totalActivityToday / dailyGoal) * 100));

    const weeklyActivity: DayActivity[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now);
      d.setDate(d.getDate() - offset);
      const key = getLocalDateKey(d.getTime());
      weeklyActivity.push({
        dateKey: key,
        label: TR_SHORT_DAYS[d.getDay()],
        count: activityByDate.get(key) || 0,
        isToday: offset === 0,
      });
    }

    const deckSummaries: DeckSummary[] = decks.map((deck) => {
      const deckCards = cards.filter((c) => c.deckId === deck.id);
      return {
        deck,
        totalCards: deckCards.length,
        dueCards: deckCards.filter((c) => c.nextReviewDate <= now).length,
        learnedCards: deckCards.filter((c) => c.repetition >= 1).length,
        newCards: deckCards.filter((c) => c.repetition === 0).length,
      };
    });

    return {
      settings,
      activeStreak,
      totalCards: cards.length,
      learnedCards,
      masteredCards,
      dueTodayCount,
      reviewsTodayCount,
      practiceTodayCount,
      totalActivityToday,
      shadowingAvgAccuracy:
        shadowingCount > 0 ? Math.round(shadowingSum / shadowingCount) : null,
      shadowingSessionsCount: shadowingCount,
      quizMistakesCount,
      notesCount: notes.length,
      notesLatestUpdatedAt: notes.reduce((max, n) => Math.max(max, n.updatedAt), 0),
      dailyGoal,
      dailyGoalPercent,
      deckSummaries,
      weeklyActivity,
      allCards: cards,
    };
  }, []);
}
