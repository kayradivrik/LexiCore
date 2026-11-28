import Dexie, { type Table } from 'dexie';
import type {
  CachedDictionaryEntry,
  Deck,
  LexiCoreBackup,
  NoteCategory,
  PracticeLog,
  QuizMistake,
  ReviewLog,
  ReviewRating,
  ReviewUndoSnapshot,
  StudyNote,
  UserSettings,
  WordCard,
} from '../types';
import { calculateSM2, createInitialSM2Fields } from '../utils/sm2';
import { buildSeedCards, SEED_DECKS, SEED_VERSION } from './seedDecks';

export type {
  CachedDictionaryEntry,
  Deck,
  LexiCoreBackup,
  NoteCategory,
  PracticeLog,
  QuizMistake,
  ReviewLog,
  ReviewRating,
  ReviewUndoSnapshot,
  StudyNote,
  UserSettings,
  WordCard,
};

export const DEFAULT_SETTINGS: UserSettings = {
  id: 'main',
  dailyGoal: 20,
  ttsRate: 1.0,
  ttsVoiceName: '',
  showTranslationByDefault: false,
  autoPlayAudio: false,
  streakCount: 0,
  longestStreak: 0,
  lastStudyDate: null,
  seedVersion: SEED_VERSION,
};

export function getLocalDateKey(timestamp: number = Date.now()): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getYesterdayDateKey(timestamp: number = Date.now()): string {
  const d = new Date(timestamp);
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d.getTime());
}

export class LexiCoreDB extends Dexie {
  decks!: Table<Deck, string>;
  cards!: Table<WordCard, string>;
  reviewLogs!: Table<ReviewLog, number>;
  practiceLogs!: Table<PracticeLog, number>;
  quizMistakes!: Table<QuizMistake, string>;
  notes!: Table<StudyNote, string>;
  dictionaryCache!: Table<CachedDictionaryEntry, string>;
  settings!: Table<UserSettings, string>;

  constructor() {
    super('LexiCoreDB');
    this.version(1).stores({
      decks: 'id, category, createdAt',
      cards: 'id, deckId, word, nextReviewDate, state, createdAt',
      reviewLogs: '++id, cardId, deckId, dateKey, reviewedAt',
      settings: 'id',
    });
    this.version(2).stores({
      decks: 'id, category, createdAt',
      cards: 'id, deckId, word, nextReviewDate, state, createdAt',
      reviewLogs: '++id, cardId, deckId, dateKey, reviewedAt',
      practiceLogs: '++id, type, cardId, dateKey, practicedAt',
      dictionaryCache: 'word, cachedAt',
      settings: 'id',
    });
    this.version(3).stores({
      decks: 'id, category, createdAt',
      cards: 'id, deckId, word, nextReviewDate, state, createdAt',
      reviewLogs: '++id, cardId, deckId, dateKey, reviewedAt',
      practiceLogs: '++id, type, cardId, dateKey, practicedAt',
      quizMistakes: 'id, word, source, lastMissedAt',
      dictionaryCache: 'word, cachedAt',
      settings: 'id',
    });
    this.version(4).stores({
      decks: 'id, category, createdAt',
      cards: 'id, deckId, word, nextReviewDate, state, createdAt',
      reviewLogs: '++id, cardId, deckId, dateKey, reviewedAt',
      practiceLogs: '++id, type, cardId, dateKey, practicedAt',
      quizMistakes: 'id, word, source, lastMissedAt',
      notes: 'id, category, isPinned, updatedAt, createdAt',
      dictionaryCache: 'word, cachedAt',
      settings: 'id',
    });
  }
}

export const db = new LexiCoreDB();

let initPromise: Promise<void> | null = null;

/**
 * Initializes IndexedDB on startup. Seeds built-in offline starter decks & settings
 * idempotently if the database is fresh, without overwriting user progress.
 */
export function initializeDatabase(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await db.open();
      await db.transaction('rw', db.decks, db.cards, db.settings, async () => {
        const existingSettings = await db.settings.get('main');
        const deckCount = await db.decks.count();

        if (!existingSettings) {
          await db.settings.put({ ...DEFAULT_SETTINGS });
        }

        if (deckCount === 0) {
          await db.decks.bulkPut(SEED_DECKS);
          const seedCards = buildSeedCards(Date.now());
          await db.cards.bulkPut(seedCards);
        } else {
          // Ensure all system decks exist & upgrade seed decks when SEED_VERSION increases
          const currentSeedVersion = existingSettings?.seedVersion ?? 1;
          if (currentSeedVersion < SEED_VERSION) {
            const existingCardIds = new Set(await db.cards.toCollection().primaryKeys());
            await db.decks.bulkPut(SEED_DECKS);
            const newSeedCards = buildSeedCards(Date.now()).filter(
              (c) => !existingCardIds.has(c.id)
            );
            if (newSeedCards.length > 0) {
              await db.cards.bulkPut(newSeedCards);
            }
            await db.settings.put({
              ...(existingSettings ?? DEFAULT_SETTINGS),
              seedVersion: SEED_VERSION,
              id: 'main',
            });
          } else {
            const minedDeck = await db.decks.get('deck-context-mined');
            if (!minedDeck) {
              const seedMined = SEED_DECKS.find((d) => d.id === 'deck-context-mined');
              if (seedMined) await db.decks.put(seedMined);
            }
          }
        }
      });
    })();
  }
  return initPromise;
}

async function touchDailyStreakInTx(now: number): Promise<UserSettings> {
  const todayKey = getLocalDateKey(now);
  const yesterdayKey = getYesterdayDateKey(now);
  const currentSettings = (await db.settings.get('main')) ?? { ...DEFAULT_SETTINGS };
  let nextStreak = currentSettings.streakCount;

  if (currentSettings.lastStudyDate === todayKey) {
    nextStreak = Math.max(1, nextStreak);
  } else if (currentSettings.lastStudyDate === yesterdayKey) {
    nextStreak = nextStreak + 1;
  } else {
    nextStreak = 1;
  }

  const nextSettings: UserSettings = {
    ...currentSettings,
    streakCount: nextStreak,
    longestStreak: Math.max(currentSettings.longestStreak, nextStreak),
    lastStudyDate: todayKey,
  };
  await db.settings.put(nextSettings);
  return currentSettings;
}

/**
 * Records a spaced repetition review using SM-2, logs daily activity, updates streak,
 * and returns an undo snapshot so the user can revert an accidental tap.
 */
export async function recordCardReview(
  cardId: string,
  rating: ReviewRating
): Promise<{ updatedCard: WordCard; undo: ReviewUndoSnapshot } | null> {
  const now = Date.now();
  const todayKey = getLocalDateKey(now);

  return db.transaction('rw', db.cards, db.reviewLogs, db.settings, async () => {
    const card = await db.cards.get(cardId);
    if (!card) return null;

    const previousCard: WordCard = { ...card };
    const sm2 = calculateSM2(card, rating, now);
    const updatedCard: WordCard = {
      ...card,
      interval: sm2.interval,
      repetition: sm2.repetition,
      easeFactor: sm2.easeFactor,
      lapses: sm2.lapses,
      state: sm2.state,
      nextReviewDate: sm2.nextReviewDate,
      lastReviewDate: now,
    };

    await db.cards.put(updatedCard);

    const reviewLogId = await db.reviewLogs.add({
      cardId: card.id,
      deckId: card.deckId,
      rating,
      reviewedAt: now,
      dateKey: todayKey,
      previousInterval: card.interval,
      newInterval: sm2.interval,
    });

    const previousSettings = await touchDailyStreakInTx(now);

    return {
      updatedCard,
      undo: {
        previousCard,
        reviewLogId: Number(reviewLogId),
        previousSettings,
      },
    };
  });
}

/**
 * Reverts the most recent SM-2 card rating atomically.
 */
export async function undoCardReview(snapshot: ReviewUndoSnapshot): Promise<void> {
  await db.transaction('rw', db.cards, db.reviewLogs, db.settings, async () => {
    await db.cards.put(snapshot.previousCard);
    await db.reviewLogs.delete(snapshot.reviewLogId);
    await db.settings.put(snapshot.previousSettings);
  });
}

/**
 * Records a Cloze, Shadowing, or A-B-C-D Quiz practice attempt and keeps daily streak alive.
 */
export async function recordPracticeActivity(input: {
  type: 'cloze' | 'shadowing' | 'quiz';
  accuracy: number;
  cardId?: string;
}): Promise<void> {
  const now = Date.now();
  const todayKey = getLocalDateKey(now);

  await db.transaction('rw', db.practiceLogs, db.settings, async () => {
    await db.practiceLogs.add({
      type: input.type,
      cardId: input.cardId,
      accuracy: Math.max(0, Math.min(100, Math.round(input.accuracy))),
      practicedAt: now,
      dateKey: todayKey,
    });
    await touchDailyStreakInTx(now);
  });
}

/**
 * Adds or increments a missed word in the persistent Quiz Mistake Bank.
 */
export async function recordQuizMistake(input: {
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  correctAnswer: string;
  contextSentence?: string;
  source: 'cards' | 'lexicon';
  deckId?: string;
}): Promise<QuizMistake> {
  const id = `word:${input.word.trim().toLowerCase()}`;
  const now = Date.now();
  const existing = await db.quizMistakes.get(id);
  const record: QuizMistake = {
    id,
    word: input.word.trim(),
    phonetic: input.phonetic ?? existing?.phonetic,
    partOfSpeech: input.partOfSpeech ?? existing?.partOfSpeech,
    correctAnswer: input.correctAnswer.trim(),
    contextSentence: input.contextSentence ?? existing?.contextSentence,
    source: input.source,
    deckId: input.deckId ?? existing?.deckId,
    wrongCount: (existing?.wrongCount ?? 0) + 1,
    lastMissedAt: now,
  };
  await db.quizMistakes.put(record);
  return record;
}

/**
 * Removes a word from the Quiz Mistake Bank once answered correctly during retry.
 */
export async function resolveQuizMistake(wordOrId: string): Promise<void> {
  const id = wordOrId.startsWith('word:') ? wordOrId : `word:${wordOrId.trim().toLowerCase()}`;
  await db.quizMistakes.delete(id);
}

/**
 * Clears all stored quiz mistakes.
 */
export async function clearAllQuizMistakes(): Promise<void> {
  await db.quizMistakes.clear();
}

/**
 * Study Notes CRUD (Offline-First IndexedDB + Synced to VPS SQLite)
 */
export async function createStudyNote(input?: {
  title?: string;
  content?: string;
  category?: NoteCategory;
  tags?: string[];
  attachments?: StudyNote['attachments'];
}): Promise<StudyNote> {
  const now = Date.now();
  const note: StudyNote = {
    id: `note-${now}-${Math.random().toString(36).slice(2, 7)}`,
    title: input?.title?.trim() || 'Yeni Ders Notu',
    content: input?.content || '',
    category: input?.category || 'grammar',
    tags: input?.tags || [],
    attachments: input?.attachments || [],
    isPinned: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.notes.put(note);
  return note;
}

export async function updateStudyNote(
  noteId: string,
  patch: Partial<
    Pick<StudyNote, 'title' | 'content' | 'category' | 'tags' | 'attachments' | 'isPinned'>
  >
): Promise<void> {
  const existing = await db.notes.get(noteId);
  if (!existing) return;
  await db.notes.put({
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  });
}

export async function deleteStudyNote(noteId: string): Promise<void> {
  await db.notes.delete(noteId);
}

/**
 * Creates a custom user deck.
 */
export async function createDeck(input: {
  name: string;
  description: string;
  color: string;
}): Promise<Deck> {
  const now = Date.now();
  const deck: Deck = {
    id: `deck-custom-${now}-${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim(),
    description: input.description.trim() || 'Özel çalışma destesi',
    category: 'custom',
    color: input.color || '#FF4D00',
    isSystem: false,
    createdAt: now,
  };
  await db.decks.put(deck);
  return deck;
}

/**
 * Deletes a custom deck and its cards (or moves cards if specified).
 */
export async function deleteDeck(deckId: string): Promise<void> {
  const deck = await db.decks.get(deckId);
  if (!deck || deck.isSystem) return;
  await db.transaction('rw', db.decks, db.cards, async () => {
    await db.cards.where('deckId').equals(deckId).delete();
    await db.decks.delete(deckId);
  });
}

/**
 * Adds a new word card (from Context Studio, Vault, or Settings) to IndexedDB.
 */
export async function addWordCard(input: {
  deckId?: string;
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  definition: string;
  translation: string;
  contextSentence: string;
  audioUrl?: string;
  notes?: string;
  source?: 'context-studio' | 'manual' | 'lexicon';
}): Promise<WordCard> {
  const now = Date.now();
  const id = `card-${now}-${Math.random().toString(36).slice(2, 8)}`;
  const card: WordCard = {
    id,
    deckId: input.deckId || 'deck-context-mined',
    word: input.word.trim(),
    phonetic: input.phonetic?.trim() || undefined,
    partOfSpeech: input.partOfSpeech?.trim() || undefined,
    definition: input.definition.trim(),
    translation: input.translation.trim(),
    contextSentence: input.contextSentence.trim(),
    audioUrl: input.audioUrl,
    notes: input.notes?.trim() || undefined,
    source: input.source || 'context-studio',
    ...createInitialSM2Fields(now),
    createdAt: now,
  };
  await db.cards.put(card);
  return card;
}

/**
 * Adds a batch of cards (e.g., +10 / +25 / +50 from the 45,000-word offline lexicon)
 * in a single atomic IndexedDB transaction.
 */
export async function bulkAddWordCards(
  items: Array<{
    deckId: string;
    word: string;
    phonetic?: string;
    partOfSpeech?: string;
    definition: string;
    translation: string;
    contextSentence: string;
    source?: 'lexicon' | 'manual';
  }>
): Promise<number> {
  if (items.length === 0) return 0;
  const now = Date.now();
  const cards: WordCard[] = items.map((item, idx) => ({
    id: `card-lex-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    deckId: item.deckId,
    word: item.word.trim(),
    phonetic: item.phonetic?.trim() || undefined,
    partOfSpeech: item.partOfSpeech?.trim() || undefined,
    definition: item.definition.trim(),
    translation: item.translation.trim(),
    contextSentence: item.contextSentence.trim(),
    source: item.source || 'lexicon',
    ...createInitialSM2Fields(now - (items.length - idx) * 10),
    createdAt: now - (items.length - idx) * 10,
  }));
  await db.cards.bulkPut(cards);
  return cards.length;
}

/**
 * Updates an existing card's content fields without losing its SM-2 schedule.
 */
export async function updateWordCard(
  cardId: string,
  patch: Partial<
    Pick<
      WordCard,
      'word' | 'phonetic' | 'partOfSpeech' | 'definition' | 'translation' | 'contextSentence' | 'deckId' | 'notes'
    >
  >
): Promise<void> {
  const existing = await db.cards.get(cardId);
  if (!existing) return;
  await db.cards.put({
    ...existing,
    ...patch,
    word: patch.word !== undefined ? patch.word.trim() : existing.word,
    translation: patch.translation !== undefined ? patch.translation.trim() : existing.translation,
    definition: patch.definition !== undefined ? patch.definition.trim() : existing.definition,
    contextSentence:
      patch.contextSentence !== undefined ? patch.contextSentence.trim() : existing.contextSentence,
  });
}

/**
 * Resets a card's SM-2 progress back to "new" so it becomes due immediately.
 */
export async function resetCardProgress(cardId: string): Promise<void> {
  const existing = await db.cards.get(cardId);
  if (!existing) return;
  await db.cards.put({
    ...existing,
    ...createInitialSM2Fields(Date.now()),
    lastReviewDate: undefined,
  });
}

export async function deleteWordCard(cardId: string): Promise<void> {
  await db.cards.delete(cardId);
}

export async function updateSettings(patch: Partial<Omit<UserSettings, 'id'>>): Promise<void> {
  const existing = (await db.settings.get('main')) ?? { ...DEFAULT_SETTINGS };
  await db.settings.put({ ...existing, ...patch, id: 'main' });
}

/**
 * Exports all IndexedDB tables into a portable JSON backup object.
 */
export async function exportBackupJSON(): Promise<LexiCoreBackup> {
  const [decks, cards, reviewLogs, practiceLogs, quizMistakes, notes, settings] =
    await Promise.all([
      db.decks.toArray(),
      db.cards.toArray(),
      db.reviewLogs.toArray(),
      db.practiceLogs.toArray(),
      db.quizMistakes.toArray(),
      db.notes.toArray(),
      db.settings.get('main'),
    ]);

  return {
    app: 'LexiCore',
    version: 4,
    exportedAt: new Date().toISOString(),
    decks,
    cards,
    reviewLogs,
    practiceLogs,
    quizMistakes,
    notes,
    settings: settings ?? { ...DEFAULT_SETTINGS },
  };
}

/**
 * Validates and imports a LexiCore JSON backup file (v1–v4) into IndexedDB.
 */
export async function importBackupJSON(
  rawJson: string,
  mode: 'replace' | 'merge' = 'replace'
): Promise<{ decks: number; cards: number; reviewLogs: number; practiceLogs: number }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Geçersiz JSON formatı. Lütfen geçerli bir LexiCore yedek dosyası seçin.');
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as LexiCoreBackup).app !== 'LexiCore' ||
    !Array.isArray((parsed as LexiCoreBackup).decks) ||
    !Array.isArray((parsed as LexiCoreBackup).cards)
  ) {
    throw new Error('Bu dosya geçerli bir LexiCore yedek dosyası değil.');
  }

  const backup = parsed as LexiCoreBackup;
  const safeLogs = Array.isArray(backup.reviewLogs) ? backup.reviewLogs : [];
  const safePractice = Array.isArray(backup.practiceLogs) ? backup.practiceLogs : [];
  const safeMistakes = Array.isArray(backup.quizMistakes) ? backup.quizMistakes : [];
  const safeNotes = Array.isArray(backup.notes) ? backup.notes : [];

  await db.transaction(
    'rw',
    [db.decks, db.cards, db.reviewLogs, db.practiceLogs, db.quizMistakes, db.notes, db.settings],
    async () => {
      if (mode === 'replace') {
        await db.decks.clear();
        await db.cards.clear();
        await db.reviewLogs.clear();
        await db.practiceLogs.clear();
        await db.quizMistakes.clear();
        await db.notes.clear();
      }

      if (backup.decks.length > 0) await db.decks.bulkPut(backup.decks);
      if (backup.cards.length > 0) await db.cards.bulkPut(backup.cards);
      if (safeLogs.length > 0) {
        const cleanedLogs = safeLogs.map(({ id: _ignored, ...rest }) => rest);
        await db.reviewLogs.bulkAdd(cleanedLogs);
      }
      if (safePractice.length > 0) {
        const cleanedPractice = safePractice.map(({ id: _ignored, ...rest }) => rest);
        await db.practiceLogs.bulkAdd(cleanedPractice);
      }
      if (safeMistakes.length > 0) await db.quizMistakes.bulkPut(safeMistakes);
      if (safeNotes.length > 0) await db.notes.bulkPut(safeNotes);
      if (backup.settings) {
        await db.settings.put({ ...DEFAULT_SETTINGS, ...backup.settings, id: 'main' });
      }
    }
  );

  return {
    decks: backup.decks.length,
    cards: backup.cards.length,
    reviewLogs: safeLogs.length,
    practiceLogs: safePractice.length,
  };
}

/**
 * Restores the 5 built-in starter decks (and Context Mining deck) without deleting custom cards.
 */
export async function restoreStarterDecks(): Promise<number> {
  const seedCards = buildSeedCards(Date.now());
  await db.transaction('rw', db.decks, db.cards, async () => {
    await db.decks.bulkPut(SEED_DECKS);
    await db.cards.bulkPut(seedCards);
  });
  return seedCards.length;
}

/**
 * Resets local IndexedDB completely to a clean starter state (used when switching accounts).
 */
export async function resetDatabaseToStarter(): Promise<void> {
  const seedCards = buildSeedCards(Date.now());
  await db.transaction(
    'rw',
    [db.decks, db.cards, db.reviewLogs, db.practiceLogs, db.quizMistakes, db.notes, db.settings],
    async () => {
      await db.decks.clear();
      await db.cards.clear();
      await db.reviewLogs.clear();
      await db.practiceLogs.clear();
      await db.quizMistakes.clear();
      await db.notes.clear();
      await db.decks.bulkPut(SEED_DECKS);
      await db.cards.bulkPut(seedCards);
      await db.settings.put({ ...DEFAULT_SETTINGS });
    }
  );
}
