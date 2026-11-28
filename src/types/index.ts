export type NavTab =
  | 'dashboard'
  | 'review'
  | 'quiz'
  | 'context'
  | 'shadowing'
  | 'vocab'
  | 'notes'
  | 'social'
  | 'profile'
  | 'admin'
  | 'settings';

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export type CardState = 'new' | 'learning' | 'review' | 'relearning';

export type NoteCategory = 'grammar' | 'vocab' | 'speaking' | 'exam' | 'listening' | 'general';

export interface NoteAttachment {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: number;
}

export interface StudyNote {
  id: string;
  title: string;
  content: string;
  category: NoteCategory;
  tags: string[];
  attachments?: NoteAttachment[];
  isPinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Deck {
  id: string;
  name: string;
  description: string;
  category: 'daily' | 'tech' | 'phrasal' | 'business' | 'academic' | 'mined' | 'custom';
  color: string;
  isSystem: boolean;
  createdAt: number;
}

export interface WordCard {
  id: string;
  deckId: string;
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  definition: string;
  translation: string;
  contextSentence: string;
  audioUrl?: string;
  notes?: string;
  source?: 'seed' | 'context-studio' | 'manual' | 'lexicon';
  interval: number;
  repetition: number;
  easeFactor: number;
  nextReviewDate: number;
  lastReviewDate?: number;
  lapses: number;
  state: CardState;
  createdAt: number;
}

export interface ReviewLog {
  id?: number;
  cardId: string;
  deckId: string;
  rating: ReviewRating;
  reviewedAt: number;
  dateKey: string;
  previousInterval: number;
  newInterval: number;
}

export interface PracticeLog {
  id?: number;
  type: 'cloze' | 'shadowing' | 'quiz';
  cardId?: string;
  accuracy: number;
  practicedAt: number;
  dateKey: string;
}

export interface QuizMistake {
  id: string;
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  correctAnswer: string;
  contextSentence?: string;
  source: 'cards' | 'lexicon';
  deckId?: string;
  wrongCount: number;
  lastMissedAt: number;
}

export interface CachedDictionaryEntry {
  word: string;
  phonetic: string;
  audioUrl?: string;
  definitions: DictionaryDefinition[];
  cachedAt: number;
}

export interface UserSettings {
  id: 'main';
  dailyGoal: number;
  ttsRate: number;
  ttsVoiceName: string;
  showTranslationByDefault: boolean;
  autoPlayAudio: boolean;
  streakCount: number;
  longestStreak: number;
  lastStudyDate: string | null;
  seedVersion: number;
}

export interface LexiCoreBackup {
  app: 'LexiCore';
  version: number;
  exportedAt: string;
  decks: Deck[];
  cards: WordCard[];
  reviewLogs: ReviewLog[];
  practiceLogs?: PracticeLog[];
  quizMistakes?: QuizMistake[];
  notes?: StudyNote[];
  settings: UserSettings;
}

export interface DictionaryDefinition {
  partOfSpeech: string;
  definition: string;
  example?: string;
}

export interface DictionaryLookupResult {
  word: string;
  phonetic: string;
  audioUrl?: string;
  definitions: DictionaryDefinition[];
  source: 'api' | 'indexeddb-cache' | 'offline-lexicon' | 'offline-fallback';
}

export interface ReviewUndoSnapshot {
  previousCard: WordCard;
  reviewLogId: number;
  previousSettings: UserSettings;
}
