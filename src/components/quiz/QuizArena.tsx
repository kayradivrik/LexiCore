import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CheckCircle2,
  XCircle,
  Volume2,
  RotateCcw,
  ArrowRight,
  Trophy,
  AlertCircle,
  Trash2,
  Play,
  Loader2,
  Zap,
  Globe2,
  Layers,
} from 'lucide-react';
import {
  clearAllQuizMistakes,
  db,
  recordPracticeActivity,
  recordQuizMistake,
  resolveQuizMistake,
} from '../../db/db';
import type { QuizMistake } from '../../types';
import {
  buildQuizQuestions,
  cardToQuizSeed,
  lexiconToQuizSeed,
  mistakeToQuizSeed,
  type QuizOption,
  type QuizOptionLetter,
  type QuizQuestion,
} from '../../utils/quiz';
import {
  filterLexicon,
  LEVEL_OPTIONS,
  loadOfflineLexicon,
  type LexiconLevel,
} from '../../utils/lexicon';
import { speakText } from '../../utils/speech';

interface QuizArenaProps {
  ttsRate: number;
  ttsVoiceName: string;
}

const QUESTION_COUNTS = [10, 20, 30] as const;

export const QuizArena: React.FC<QuizArenaProps> = ({ ttsRate, ttsVoiceName }) => {
  const [view, setView] = useState<'setup' | 'mistakes' | 'playing' | 'summary'>('setup');

  // Quiz setup options
  const [sourceType, setSourceType] = useState<'cards' | 'lexicon'>('cards');
  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');
  const [selectedLevel, setSelectedLevel] = useState<'all' | LexiconLevel>('a1a2');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [loadingQuiz, setLoadingQuiz] = useState(false);

  // Active quiz session state
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [chosenLetter, setChosenLetter] = useState<QuizOptionLetter | null>(null);
  const [isMistakeSession, setIsMistakeSession] = useState(false);
  const [sessionResults, setSessionResults] = useState<{
    correct: number;
    wrong: number;
    combo: number;
    bestCombo: number;
    missedWords: Array<{ word: string; correctAnswer: string }>;
  }>({
    correct: 0,
    wrong: 0,
    combo: 0,
    bestCombo: 0,
    missedWords: [],
  });

  const decks = useLiveQuery(() => db.decks.orderBy('createdAt').toArray(), []) ?? [];
  const cards = useLiveQuery(() => db.cards.toArray(), []) ?? [];
  const mistakes =
    useLiveQuery(() => db.quizMistakes.orderBy('lastMissedAt').reverse().toArray(), []) ?? [];

  const filteredCards = useMemo(() => {
    if (selectedDeckId === 'all') return cards;
    return cards.filter((c) => c.deckId === selectedDeckId);
  }, [cards, selectedDeckId]);

  const currentQuestion = questions[currentIndex] ?? null;

  const startNewQuiz = async () => {
    setLoadingQuiz(true);
    try {
      let generated: QuizQuestion[] = [];
      if (sourceType === 'cards') {
        const targets = filteredCards.map(cardToQuizSeed);
        const distractorPool = cards.map(cardToQuizSeed);
        generated = buildQuizQuestions(targets, distractorPool, questionCount, false);
      } else {
        const lexWords = await loadOfflineLexicon();
        const levelFiltered = filterLexicon(lexWords, { level: selectedLevel });
        // Sample a fast slice of up to 400 candidates so shuffling stays instant
        const samplePool =
          levelFiltered.length > 400
            ? levelFiltered.filter((_, idx) => idx % Math.max(1, Math.floor(levelFiltered.length / 400)) === 0)
            : levelFiltered;
        const seeds = samplePool.map(lexiconToQuizSeed);
        generated = buildQuizQuestions(seeds, seeds, questionCount, false);
      }

      if (generated.length === 0) return;

      setQuestions(generated);
      setCurrentIndex(0);
      setChosenLetter(null);
      setIsMistakeSession(false);
      setSessionResults({ correct: 0, wrong: 0, combo: 0, bestCombo: 0, missedWords: [] });
      setView('playing');
    } finally {
      setLoadingQuiz(false);
    }
  };

  const startMistakeRetryQuiz = async (overrideMistakes?: QuizMistake[]) => {
    const activeList = overrideMistakes ?? mistakes;
    if (activeList.length === 0) return;

    setLoadingQuiz(true);
    try {
      const targets = activeList.map(mistakeToQuizSeed);
      const hasLexiconMistakes = activeList.some((m) => m.source === 'lexicon');
      let distractorPool = cards.map(cardToQuizSeed);

      if (hasLexiconMistakes) {
        try {
          const lex = await loadOfflineLexicon();
          distractorPool = [
            ...distractorPool,
            ...lex.slice(0, 600).map(lexiconToQuizSeed),
          ];
        } catch {
          // fallback to cards pool
        }
      }

      const generated = buildQuizQuestions(targets, distractorPool, activeList.length, true);
      if (generated.length === 0) return;

      setQuestions(generated);
      setCurrentIndex(0);
      setChosenLetter(null);
      setIsMistakeSession(true);
      setSessionResults({ correct: 0, wrong: 0, combo: 0, bestCombo: 0, missedWords: [] });
      setView('playing');
    } finally {
      setLoadingQuiz(false);
    }
  };

  const handleSelectOption = useCallback(
    async (option: QuizOption) => {
      if (!currentQuestion || chosenLetter !== null) return;
      setChosenLetter(option.letter);

      if (option.isCorrect) {
        setSessionResults((prev) => {
          const nextCombo = prev.combo + 1;
          return {
            ...prev,
            correct: prev.correct + 1,
            combo: nextCombo,
            bestCombo: Math.max(prev.bestCombo, nextCombo),
          };
        });

        // If retrying a mistake and answered correctly -> clear from Mistake Bank!
        if (currentQuestion.isMistakeRetry) {
          await resolveQuizMistake(currentQuestion.word);
        }

        await recordPracticeActivity({
          type: 'quiz',
          accuracy: 100,
          cardId: currentQuestion.cardId,
        });
      } else {
        setSessionResults((prev) => ({
          ...prev,
          wrong: prev.wrong + 1,
          combo: 0,
          missedWords: [
            ...prev.missedWords,
            { word: currentQuestion.word, correctAnswer: currentQuestion.correctAnswer },
          ],
        }));

        await recordQuizMistake({
          word: currentQuestion.word,
          phonetic: currentQuestion.phonetic,
          partOfSpeech: currentQuestion.partOfSpeech,
          correctAnswer: currentQuestion.correctAnswer,
          contextSentence: currentQuestion.contextSentence,
          source: currentQuestion.source,
          deckId: currentQuestion.deckId,
        });

        await recordPracticeActivity({
          type: 'quiz',
          accuracy: 0,
          cardId: currentQuestion.cardId,
        });
      }
    },
    [currentQuestion, chosenLetter]
  );

  const handleNextQuestion = useCallback(() => {
    if (currentIndex + 1 >= questions.length) {
      setView('summary');
    } else {
      setCurrentIndex((i) => i + 1);
      setChosenLetter(null);
    }
  }, [currentIndex, questions.length]);

  // Keyboard shortcuts during quiz: A/B/C/D or 1/2/3/4 to answer, Enter/Space for next
  useEffect(() => {
    if (view !== 'playing' || !currentQuestion) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const key = e.key.toUpperCase();
      if (chosenLetter === null) {
        const idxMap: Record<string, number> = {
          A: 0,
          B: 1,
          C: 2,
          D: 3,
          '1': 0,
          '2': 1,
          '3': 2,
          '4': 3,
        };
        if (key in idxMap) {
          e.preventDefault();
          const opt = currentQuestion.options[idxMap[key]];
          if (opt) void handleSelectOption(opt);
        }
      } else if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleNextQuestion();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, currentQuestion, chosenLetter, handleSelectOption, handleNextQuestion]);

  const totalAnswered = sessionResults.correct + sessionResults.wrong;
  const accuracyPct =
    totalAnswered > 0 ? Math.round((sessionResults.correct / totalAnswered) * 100) : 0;

  return (
    <div className="animate-fade-in mx-auto max-w-2xl space-y-5">
      {/* Header & Top Switcher (New Quiz vs Mistake Bank) */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#FF4D00]">
            A • B • C • D Quiz Arena
          </p>
          <h2 className="mt-0.5 text-xl font-extrabold text-white sm:text-2xl">
            Kelime Testi & Hatalarımı Tekrar Et
          </h2>
        </div>

        <div className="grid grid-cols-2 rounded-xl border border-[#27272A] bg-[#18181B] p-1">
          <button
            type="button"
            onClick={() => setView('setup')}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              view === 'setup' || (view === 'playing' && !isMistakeSession)
                ? 'bg-[#FF4D00] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Yeni Test
          </button>
          <button
            type="button"
            onClick={() => setView('mistakes')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              view === 'mistakes' || (view === 'playing' && isMistakeSession)
                ? 'bg-[#FF4D00] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Hatalarım
            <span
              className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                mistakes.length > 0
                  ? view === 'mistakes' || (view === 'playing' && isMistakeSession)
                    ? 'bg-black/25 text-white'
                    : 'bg-rose-500/20 text-rose-300'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {mistakes.length}
            </span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* VIEW 1: SETUP NEW A-B-C-D QUIZ                                    */}
      {/* ================================================================= */}
      {view === 'setup' && (
        <div className="space-y-4">
          {/* Quick Mistake Retry Banner if user has pending mistakes */}
          {mistakes.length > 0 && (
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-500/35 bg-gradient-to-r from-rose-500/15 via-[#18181B] to-[#18181B] p-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {mistakes.length} Hatalı Kelime Tekrar Bekliyor
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Bilemediğin kelimeleri doğru cevaplayana kadar buradan tekrar edebilirsin.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={loadingQuiz}
                onClick={() => void startMistakeRetryQuiz()}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-rose-500 active:scale-[0.98]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Hatalarımı Tekrar Et
              </button>
            </div>
          )}

          {/* Setup Card */}
          <div className="card-surface space-y-5 rounded-3xl p-5 sm:p-6">
            {/* Source Type Toggle */}
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                1. Soru Kaynağını Seç
              </label>
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setSourceType('cards')}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    sourceType === 'cards'
                      ? 'border-[#FF4D00] bg-[#FF4D00]/12'
                      : 'border-[#27272A] bg-[#09090B] hover:border-zinc-600'
                  }`}
                >
                  <Layers
                    className={`mt-0.5 h-5 w-5 shrink-0 ${
                      sourceType === 'cards' ? 'text-[#FF4D00]' : 'text-zinc-500'
                    }`}
                  />
                  <div>
                    <div className="text-sm font-bold text-white">Destelerim (Türkçe Şıklar)</div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      Kayıtlı {cards.length} kartından A–B–C–D Türkçe anlam testi.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSourceType('lexicon')}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    sourceType === 'lexicon'
                      ? 'border-[#FF4D00] bg-[#FF4D00]/12'
                      : 'border-[#27272A] bg-[#09090B] hover:border-zinc-600'
                  }`}
                >
                  <Globe2
                    className={`mt-0.5 h-5 w-5 shrink-0 ${
                      sourceType === 'lexicon' ? 'text-[#FF4D00]' : 'text-zinc-500'
                    }`}
                  />
                  <div>
                    <div className="text-sm font-bold text-white">45.000+ Sözlük (Seviye)</div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      A1–C2 seviyelerinden sınırsız İngilizce tanım testi.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Deck or CEFR Level Picker */}
            {sourceType === 'cards' ? (
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  2. Deste Seç
                </label>
                <select
                  value={selectedDeckId}
                  onChange={(e) => setSelectedDeckId(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-3 text-sm font-medium text-white focus:border-[#FF4D00] focus:outline-none"
                >
                  <option value="all">Tüm Desteler ({cards.length} kelime)</option>
                  {decks.map((d) => {
                    const cnt = cards.filter((c) => c.deckId === d.id).length;
                    return (
                      <option key={d.id} value={d.id} disabled={cnt === 0}>
                        {d.name} ({cnt} kelime)
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : (
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  2. Seviye Seç (CEFR)
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {LEVEL_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedLevel(opt.id)}
                      className={`rounded-xl border px-3 py-2.5 text-left transition ${
                        selectedLevel === opt.id
                          ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
                          : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-white'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="font-mono text-[10px] text-zinc-500">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Question Count Picker */}
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                3. Soru Sayısı
              </label>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {QUESTION_COUNTS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setQuestionCount(cnt)}
                    className={`rounded-xl border py-2.5 font-mono text-sm font-bold transition ${
                      questionCount === cnt
                        ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-[#FF4D00]'
                        : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {cnt} Soru
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={loadingQuiz || (sourceType === 'cards' && filteredCards.length === 0)}
              onClick={() => void startNewQuiz()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF4D00] py-3.5 text-sm font-extrabold text-white shadow-lg shadow-[#FF4D00]/20 transition hover:bg-[#FF621F] active:scale-[0.98] disabled:opacity-40"
            >
              {loadingQuiz ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sorular Hazırlanıyor...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  A–B–C–D Testini Başlat
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: MISTAKE BANK (HATALARIMI TEKRAR ET)                       */}
      {/* ================================================================= */}
      {view === 'mistakes' && (
        <div className="space-y-4">
          {mistakes.length === 0 ? (
            <div className="card-surface rounded-3xl p-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                <Trophy className="h-7 w-7" />
              </div>
              <h3 className="mt-4 text-lg font-extrabold text-white">
                Harika! Kayıtlı Hatan Yok
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                A–B–C–D testlerinde bilemediğin kelimeler otomatik olarak burada toplanır. Doğru
                cevapladığında listeden temizlenir.
              </p>
              <button
                type="button"
                onClick={() => setView('setup')}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#FF4D00] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#FF621F]"
              >
                Yeni Test Başlat
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#FF4D00]/40 bg-gradient-to-r from-[#FF4D00]/15 via-[#18181B] to-[#18181B] p-4 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Hatalarımı Tekrar Et ({mistakes.length} kelime)
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Doğru bildiğin kelimeler listeden otomatik silinir; bilemediklerin tekrar kalır.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={loadingQuiz}
                    onClick={() => void startMistakeRetryQuiz()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF4D00] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#FF621F] active:scale-[0.98] sm:flex-none"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Tümünü Tekrar Et
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Tüm hata listesini temizlemek istiyor musunuz?')) {
                        void clearAllQuizMistakes();
                      }
                    }}
                    className="rounded-xl border border-[#27272A] bg-[#09090B] p-2.5 text-zinc-400 transition hover:border-rose-500/50 hover:text-rose-400"
                    title="Hata listesini temizle"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {mistakes.map((m) => (
                  <div
                    key={m.id}
                    className="card-surface flex items-start justify-between gap-3 rounded-2xl p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-extrabold text-white">{m.word}</span>
                        {m.phonetic && (
                          <span className="font-mono text-xs text-[#FF4D00]">{m.phonetic}</span>
                        )}
                        <span className="rounded-md bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                          {m.wrongCount}x hata
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-300">{m.correctAnswer}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          speakText(m.word, { rate: ttsRate, voiceName: ttsVoiceName })
                        }
                        className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-[#FF4D00]"
                        title="Dinle"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void resolveQuizMistake(m.id)}
                        className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-emerald-500/15 hover:text-emerald-400"
                        title="Öğrendim, listeden kaldır"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 3: ACTIVE A / B / C / D QUESTION STAGE                       */}
      {/* ================================================================= */}
      {view === 'playing' && currentQuestion && (
        <div className="space-y-4">
          {/* Progress Bar & Live Counters */}
          <div className="space-y-2">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="text-zinc-400">
                {isMistakeSession && (
                  <span className="mr-2 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                    HATA TEKRARI
                  </span>
                )}
                Soru <strong className="text-white">{currentIndex + 1}</strong> / {questions.length}
              </span>
              <div className="flex items-center gap-3">
                {sessionResults.combo >= 2 && (
                  <span className="inline-flex items-center gap-1 text-[#FF4D00]">
                    <Zap className="h-3.5 w-3.5 fill-current" />
                    {sessionResults.combo} seri
                  </span>
                )}
                <span className="text-emerald-400">✓ {sessionResults.correct}</span>
                <span className="text-rose-400">✗ {sessionResults.wrong}</span>
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#18181B]">
              <div
                className="h-full rounded-full bg-[#FF4D00] transition-all duration-300"
                style={{
                  width: `${Math.round(((currentIndex + (chosenLetter ? 1 : 0)) / questions.length) * 100)}%`,
                }}
              />
            </div>
          </div>

          {/* Word Prompt Card (ONLY the word!) */}
          <section className="card-surface rounded-3xl p-6 text-center sm:p-8">
            <div className="flex items-center justify-center gap-2">
              {currentQuestion.partOfSpeech && (
                <span className="rounded-md bg-zinc-800 px-2.5 py-0.5 font-mono text-[11px] text-zinc-400">
                  {currentQuestion.partOfSpeech}
                </span>
              )}
              {currentQuestion.phonetic && (
                <span className="font-mono text-xs text-[#FF4D00]">
                  {currentQuestion.phonetic}
                </span>
              )}
            </div>

            <h3 className="mt-4 break-words text-2xl font-extrabold tracking-tight text-white sm:text-5xl">
              {currentQuestion.word}
            </h3>

            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() =>
                  speakText(currentQuestion.word, { rate: ttsRate, voiceName: ttsVoiceName })
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[#27272A] bg-[#09090B] px-3.5 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-[#FF4D00] hover:text-white active:scale-95"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#FF4D00]" />
                Telaffuzu Dinle
              </button>
            </div>
          </section>

          {/* 4 Multiple Choice Options: A, B, C, D */}
          <div className="grid gap-2.5">
            {currentQuestion.options.map((option) => {
              const answered = chosenLetter !== null;
              const isChosen = chosenLetter === option.letter;

              let btnStyle =
                'border-[#27272A] bg-[#18181B] text-zinc-100 hover:border-zinc-500 hover:bg-[#222226]';
              let badgeStyle = 'bg-[#09090B] text-zinc-300 border-[#27272A]';

              if (answered) {
                if (option.isCorrect) {
                  btnStyle = 'border-emerald-500 bg-emerald-500/15 text-emerald-100';
                  badgeStyle = 'bg-emerald-500 text-[#09090B] border-emerald-400';
                } else if (isChosen && !option.isCorrect) {
                  btnStyle = 'border-rose-500 bg-rose-500/15 text-rose-200';
                  badgeStyle = 'bg-rose-500 text-white border-rose-400';
                } else {
                  btnStyle = 'border-[#27272A]/60 bg-[#18181B]/50 text-zinc-500 opacity-60';
                }
              }

              return (
                <button
                  key={option.letter}
                  type="button"
                  disabled={answered}
                  onClick={() => void handleSelectOption(option)}
                  className={`flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition active:scale-[0.99] ${btnStyle}`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border font-mono text-sm font-extrabold ${badgeStyle}`}
                  >
                    {option.letter}
                  </span>
                  <span className="flex-1 text-sm font-semibold leading-snug sm:text-base">
                    {option.text}
                  </span>
                  {answered && option.isCorrect && (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                  )}
                  {answered && isChosen && !option.isCorrect && (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Feedback + Context Sentence Reveal + Next Button */}
          {chosenLetter !== null && (
            <div className="animate-slide-up space-y-3 rounded-2xl border border-[#27272A] bg-[#18181B] p-4">
              {currentQuestion.options.find((o) => o.letter === chosenLetter)?.isCorrect ? (
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    {currentQuestion.isMistakeRetry
                      ? 'Doğru! Bu kelime "Hatalarım" listesinden temizlendi.'
                      : 'Doğru cevap!'}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>
                    Yanlış — bu kelime “Hatalarımı Tekrar Et” listesine kaydedildi.
                  </span>
                </div>
              )}

              {currentQuestion.contextSentence && (
                <p className="rounded-xl border border-[#27272A] bg-[#09090B] p-3 text-xs leading-relaxed text-zinc-300">
                  “{currentQuestion.contextSentence}”
                </p>
              )}

              <button
                type="button"
                onClick={handleNextQuestion}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF4D00] py-3 text-sm font-bold text-white transition hover:bg-[#FF621F] active:scale-[0.98]"
              >
                {currentIndex + 1 >= questions.length ? 'Sonuçları Gör' : 'Sonraki Soru'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <p className="hidden text-center font-mono text-[11px] text-zinc-600 md:block">
            Klavye: [A/B/C/D] veya [1–4] Şık Seç • [Enter / Boşluk] Sonraki Soru
          </p>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 4: QUIZ SUMMARY + ONE-TAP MISTAKE RETRY                      */}
      {/* ================================================================= */}
      {view === 'summary' && (
        <div className="card-surface space-y-5 rounded-3xl p-6 text-center sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FF4D00]/15 text-[#FF4D00] ring-1 ring-[#FF4D00]/35">
            <Trophy className="h-8 w-8" />
          </div>

          <div>
            <h3 className="text-2xl font-extrabold text-white">
              {accuracyPct === 100
                ? 'Mükemmel! Tek Hata Yok!'
                : accuracyPct >= 70
                  ? 'Çok İyi Gidiyorsun!'
                  : 'Güzel Antrenman — Şimdi Hataları Kapat!'}
            </h3>
            <p className="mt-1 font-mono text-sm text-zinc-400">
              Başarı Oranı: <strong className="text-[#FF4D00]">%{accuracyPct}</strong> · En Uzun
              Seri: <strong className="text-white">{sessionResults.bestCombo}</strong>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#27272A] bg-[#09090B] p-4 font-mono">
            <div>
              <div className="text-2xl font-bold text-emerald-400">{sessionResults.correct}</div>
              <div className="text-xs text-zinc-500">Doğru</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-rose-400">{sessionResults.wrong}</div>
              <div className="text-xs text-zinc-500">Yanlış</div>
            </div>
          </div>

          {sessionResults.missedWords.length > 0 && (
            <div className="space-y-2 text-left">
              <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
                Bu Turda Bilemediklerin ({sessionResults.missedWords.length})
              </div>
              <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                {sessionResults.missedWords.map((mw, i) => (
                  <div
                    key={`${mw.word}-${i}`}
                    className="rounded-xl border border-rose-500/25 bg-[#09090B] px-3.5 py-2.5 text-xs"
                  >
                    <strong className="text-white">{mw.word}</strong>
                    <span className="text-zinc-500"> — </span>
                    <span className="text-zinc-300">{mw.correctAnswer}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5 sm:flex-row">
            {mistakes.length > 0 && (
              <button
                type="button"
                disabled={loadingQuiz}
                onClick={() => void startMistakeRetryQuiz()}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white transition hover:bg-rose-500 active:scale-[0.98]"
              >
                <RotateCcw className="h-4 w-4" />
                Hatalarımı Tekrar Et ({mistakes.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setView('setup')}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF4D00] py-3 text-sm font-bold text-white transition hover:bg-[#FF621F] active:scale-[0.98]"
            >
              Yeni Test Başlat
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
