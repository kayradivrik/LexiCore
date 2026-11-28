import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Volume2,
  Eye,
  EyeOff,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Layers,
  BookOpen,
  Headphones,
  Undo2,
  Pencil,
  X,
} from 'lucide-react';
import { db, recordCardReview, undoCardReview, updateWordCard } from '../../db/db';
import type { ReviewRating, ReviewUndoSnapshot, UserSettings, WordCard } from '../../types';
import { getRatingPreviews } from '../../utils/sm2';
import { playPronunciation } from '../../utils/dictionary';
import { speakText, stopSpeaking } from '../../utils/speech';
import { buildClozeSentence } from '../../utils/tokenizer';

interface ReviewSessionProps {
  selectedDeckId: string;
  onSelectDeck: (deckId: string) => void;
  settings: UserSettings;
}

const STATE_LABELS: Record<WordCard['state'], { label: string; cls: string }> = {
  new: { label: 'Yeni', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  learning: { label: 'Öğreniliyor', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  review: { label: 'Tekrar', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  relearning: { label: 'Yeniden', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
};

export const ReviewSession: React.FC<ReviewSessionProps> = ({
  selectedDeckId,
  onSelectDeck,
  settings,
}) => {
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [showAnswer, setShowAnswer] = useState<boolean>(settings.showTranslationByDefault);
  const [clozeMode, setClozeMode] = useState<boolean>(false);
  const [practiceAhead, setPracticeAhead] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [lastUndo, setLastUndo] = useState<{
    snapshot: ReviewUndoSnapshot;
    rating: ReviewRating;
  } | null>(null);

  // Quick edit modal inside review
  const [editing, setEditing] = useState(false);
  const [editTranslation, setEditTranslation] = useState('');
  const [editDefinition, setEditDefinition] = useState('');
  const [editSentence, setEditSentence] = useState('');

  const [sessionStats, setSessionStats] = useState({
    reviewed: 0,
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  });

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const decks = useLiveQuery(() => db.decks.orderBy('createdAt').toArray(), []) ?? [];
  const allCards = useLiveQuery(() => db.cards.toArray(), []) ?? [];

  const filteredCards = useMemo(() => {
    if (selectedDeckId === 'all') return allCards;
    return allCards.filter((c) => c.deckId === selectedDeckId);
  }, [allCards, selectedDeckId]);

  const dueQueue = useMemo(() => {
    const due = filteredCards
      .filter((c) => c.nextReviewDate <= nowTick)
      .sort((a, b) => a.nextReviewDate - b.nextReviewDate);
    if (due.length > 0 || !practiceAhead) return due;
    return [...filteredCards]
      .sort((a, b) => a.nextReviewDate - b.nextReviewDate)
      .slice(0, 10);
  }, [filteredCards, nowTick, practiceAhead]);

  const currentCard = dueQueue[0] ?? null;

  const currentDeckName = useMemo(() => {
    if (!currentCard) return '';
    return decks.find((d) => d.id === currentCard.deckId)?.name ?? 'Deste';
  }, [currentCard, decks]);

  const ratingPreviews = useMemo(
    () => (currentCard ? getRatingPreviews(currentCard) : null),
    [currentCard]
  );

  const clozeParts = useMemo(
    () =>
      currentCard
        ? buildClozeSentence(currentCard.contextSentence, currentCard.word)
        : null,
    [currentCard]
  );

  useEffect(() => {
    setShowAnswer(settings.showTranslationByDefault);
    if (currentCard && settings.autoPlayAudio) {
      playPronunciation(
        currentCard.word,
        currentCard.audioUrl,
        settings.ttsRate,
        settings.ttsVoiceName
      );
    }
  }, [
    currentCard?.id,
    settings.showTranslationByDefault,
    settings.autoPlayAudio,
    settings.ttsRate,
    settings.ttsVoiceName,
  ]);

  const handleGrade = useCallback(
    async (rating: ReviewRating) => {
      if (!currentCard || submitting) return;
      setSubmitting(true);
      stopSpeaking();
      try {
        const res = await recordCardReview(currentCard.id, rating);
        if (res) {
          setLastUndo({ snapshot: res.undo, rating });
        }
        setSessionStats((prev) => ({
          ...prev,
          reviewed: prev.reviewed + 1,
          [rating]: prev[rating] + 1,
        }));
        setNowTick(Date.now());
      } finally {
        setSubmitting(false);
      }
    },
    [currentCard, submitting]
  );

  const handleUndo = useCallback(async () => {
    if (!lastUndo || submitting) return;
    setSubmitting(true);
    try {
      await undoCardReview(lastUndo.snapshot);
      setSessionStats((prev) => ({
        ...prev,
        reviewed: Math.max(0, prev.reviewed - 1),
        [lastUndo.rating]: Math.max(0, prev[lastUndo.rating] - 1),
      }));
      setLastUndo(null);
      setNowTick(Date.now());
    } finally {
      setSubmitting(false);
    }
  }, [lastUndo, submitting]);

  const openQuickEdit = () => {
    if (!currentCard) return;
    setEditTranslation(currentCard.translation);
    setEditDefinition(currentCard.definition);
    setEditSentence(currentCard.contextSentence);
    setEditing(true);
  };

  const handleSaveQuickEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCard) return;
    await updateWordCard(currentCard.id, {
      translation: editTranslation,
      definition: editDefinition,
      contextSentence: editSentence,
    });
    setEditing(false);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        editing ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if ((e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey || !e.altKey)) && lastUndo) {
        e.preventDefault();
        void handleUndo();
        return;
      }

      if (!currentCard) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setShowAnswer((v) => !v);
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        speakText(currentCard.contextSentence, {
          rate: settings.ttsRate,
          voiceName: settings.ttsVoiceName,
        });
      } else if (e.key === '1') {
        void handleGrade('again');
      } else if (e.key === '2') {
        void handleGrade('hard');
      } else if (e.key === '3') {
        void handleGrade('good');
      } else if (e.key === '4') {
        void handleGrade('easy');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentCard, editing, handleGrade, handleUndo, lastUndo, settings.ttsRate, settings.ttsVoiceName]);

  const deckDueCounts = useMemo(() => {
    const map = new Map<string, number>();
    let totalDue = 0;
    for (const c of allCards) {
      if (c.nextReviewDate <= nowTick) {
        totalDue++;
        map.set(c.deckId, (map.get(c.deckId) || 0) + 1);
      }
    }
    return { map, totalDue };
  }, [allCards, nowTick]);

  return (
    <div className="animate-fade-in space-y-5">
      {/* Header & Deck Filter Pills */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-[#FF4D00]">
              SM-2 Aralıklı Tekrar
            </p>
            <h2 className="mt-0.5 text-xl font-extrabold text-white sm:text-2xl">
              Günlük Kart Çalışması
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {lastUndo && (
              <button
                type="button"
                onClick={handleUndo}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#18181B] px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-[#FF4D00] hover:text-white active:scale-95"
                title="Son değerlendirmeyi geri al (Z)"
              >
                <Undo2 className="h-3.5 w-3.5 text-[#FF4D00]" />
                Geri Al
              </button>
            )}
            <button
              type="button"
              onClick={() => setClozeMode((v) => !v)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                clozeMode
                  ? 'border-[#FF4D00]/50 bg-[#FF4D00]/15 text-[#FF4D00]'
                  : 'border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {clozeMode ? 'Bağlam Gizli (Cloze)' : 'Standart Görünüm'}
            </button>
          </div>
        </div>

        {/* Horizontal Scrollable Deck Selector */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              onSelectDeck('all');
              setPracticeAhead(false);
            }}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              selectedDeckId === 'all'
                ? 'border-[#FF4D00] bg-[#FF4D00] text-white'
                : 'border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Tüm Desteler
            <span className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-[10px]">
              {deckDueCounts.totalDue}
            </span>
          </button>

          {decks.map((deck) => {
            const count = deckDueCounts.map.get(deck.id) || 0;
            const active = selectedDeckId === deck.id;
            return (
              <button
                key={deck.id}
                type="button"
                onClick={() => {
                  onSelectDeck(deck.id);
                  setPracticeAhead(false);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
                    : 'border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-white'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: deck.color }} />
                {deck.name}
                <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Flashcard Stage or Completed Screen */}
      {!currentCard ? (
        <div className="card-surface mx-auto max-w-xl rounded-3xl p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-xl font-extrabold text-white">
            Harika! Tekrar Bekleyen Kart Kalmadı
          </h3>
          <p className="mt-2 text-sm text-zinc-400">
            Bu destedeki tüm zamanı gelmiş kartları SM-2 takvimine göre tamamladınız.
          </p>

          {sessionStats.reviewed > 0 && (
            <div className="mt-5 grid grid-cols-4 gap-2 rounded-2xl border border-[#27272A] bg-[#09090B] p-3 font-mono text-xs">
              <div>
                <div className="text-rose-400">{sessionStats.again}</div>
                <div className="mt-0.5 text-[10px] text-zinc-500">Tekrar</div>
              </div>
              <div>
                <div className="text-amber-400">{sessionStats.hard}</div>
                <div className="mt-0.5 text-[10px] text-zinc-500">Zor</div>
              </div>
              <div>
                <div className="text-emerald-400">{sessionStats.good}</div>
                <div className="mt-0.5 text-[10px] text-zinc-500">İyi</div>
              </div>
              <div>
                <div className="text-sky-400">{sessionStats.easy}</div>
                <div className="mt-0.5 text-[10px] text-zinc-500">Kolay</div>
              </div>
            </div>
          )}

          {filteredCards.length > 0 && (
            <button
              type="button"
              onClick={() => setPracticeAhead(true)}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#FF4D00] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#FF621F] active:scale-[0.98]"
            >
              <Sparkles className="h-4 w-4" />
              Erken Tekrar Yap (Sıradaki Kartlar)
            </button>
          )}
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-4">
          {/* Session Meta Strip */}
          <div className="flex items-center justify-between px-1 font-mono text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-[#FF4D00]" />
              {currentDeckName}
            </span>
            <span>
              Kalan: <strong className="text-white">{dueQueue.length}</strong> · Oturum:{' '}
              <strong className="text-[#FF4D00]">{sessionStats.reviewed}</strong>
            </span>
          </div>

          {/* Interactive Study Card */}
          <article className="card-surface overflow-hidden rounded-3xl shadow-2xl shadow-black/40">
            {/* Top Card Badges */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#27272A] px-5 py-3.5 sm:px-6">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${STATE_LABELS[currentCard.state].cls}`}
                >
                  {STATE_LABELS[currentCard.state].label}
                </span>
                {currentCard.partOfSpeech && (
                  <span className="rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
                    {currentCard.partOfSpeech}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-zinc-500">
                  EF {currentCard.easeFactor.toFixed(2)} · Rep {currentCard.repetition}
                </span>
                <button
                  type="button"
                  onClick={openQuickEdit}
                  title="Bu kartı hızlı düzenle"
                  className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-white"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Card Body */}
            <div className="p-5 sm:p-8">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="break-words text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                    {clozeMode && !showAnswer ? '• • • • •' : currentCard.word}
                  </h3>
                  {currentCard.phonetic && (!clozeMode || showAnswer) && (
                    <p className="mt-1.5 font-mono text-sm text-[#FF4D00]">
                      {currentCard.phonetic}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      playPronunciation(
                        currentCard.word,
                        currentCard.audioUrl,
                        settings.ttsRate,
                        settings.ttsVoiceName
                      )
                    }
                    className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FF4D00]/15 text-[#FF4D00] ring-1 ring-[#FF4D00]/35 transition hover:bg-[#FF4D00] hover:text-white active:scale-95"
                    title="Kelimeyi sesli oku"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      speakText(currentCard.contextSentence, {
                        rate: settings.ttsRate,
                        voiceName: settings.ttsVoiceName,
                      })
                    }
                    className="flex h-11 items-center gap-1.5 rounded-2xl border border-[#27272A] bg-[#09090B] px-3 text-xs font-semibold text-zinc-300 transition hover:border-zinc-500 hover:text-white active:scale-95"
                    title="Bağlam cümlesini sesli oku (A)"
                  >
                    <Headphones className="h-4 w-4 text-[#FF4D00]" />
                    <span className="hidden sm:inline">Cümleyi Oku</span>
                  </button>
                </div>
              </div>

              {/* Context Sentence Box */}
              <div className="mt-6 rounded-2xl border border-[#27272A] bg-[#09090B] p-4 sm:p-5">
                <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                  Bağlam Cümlesi
                </div>
                <p className="mt-2 text-base leading-relaxed text-zinc-100 sm:text-lg">
                  {clozeParts && clozeParts.matched ? (
                    <>
                      {clozeParts.before}
                      {clozeMode && !showAnswer ? (
                        <span className="mx-1 inline-block rounded-md border-b-2 border-[#FF4D00] bg-[#FF4D00]/15 px-2.5 py-0.5 font-mono text-sm font-bold text-[#FF4D00]">
                          ______
                        </span>
                      ) : (
                        <span className="rounded bg-[#FF4D00]/20 px-1.5 py-0.5 font-semibold text-[#FF4D00]">
                          {clozeParts.answer}
                        </span>
                      )}
                      {clozeParts.after}
                    </>
                  ) : (
                    currentCard.contextSentence
                  )}
                </p>
              </div>

              {/* Toggleable Translation & Definition Reveal */}
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => setShowAnswer((v) => !v)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#27272A] bg-[#09090B] py-2.5 text-xs font-semibold text-zinc-300 transition hover:border-zinc-600 hover:text-white active:scale-[0.99]"
                >
                  {showAnswer ? (
                    <>
                      <EyeOff className="h-4 w-4 text-zinc-400" />
                      Çeviri ve Tanımı Gizle
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4 text-[#FF4D00]" />
                      Çeviri ve Tanımı Göster
                    </>
                  )}
                </button>

                {showAnswer && (
                  <div className="animate-slide-up mt-3 space-y-2.5 rounded-2xl border border-[#27272A] bg-[#09090B]/80 p-4">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Türkçe Karşılık
                      </span>
                      <p className="mt-0.5 text-base font-bold text-white">
                        {currentCard.translation}
                      </p>
                    </div>
                    {currentCard.definition && (
                      <div className="border-t border-[#27272A]/80 pt-2.5">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          İngilizce Tanım
                        </span>
                        <p className="mt-0.5 text-sm leading-relaxed text-zinc-300">
                          {currentCard.definition}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 4 SM-2 Difficulty Rating Buttons */}
            {ratingPreviews && (
              <div className="border-t border-[#27272A] bg-[#09090B]/60 p-4 sm:px-6 sm:py-5">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleGrade('again')}
                    className="flex flex-col items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3 py-3 transition hover:border-rose-500 hover:bg-rose-500/20 active:scale-[0.97] disabled:opacity-50"
                  >
                    <span className="flex items-center gap-1 text-sm font-bold text-rose-300">
                      <RotateCcw className="h-3.5 w-3.5" />
                      Tekrar
                    </span>
                    <span className="mt-0.5 font-mono text-xs text-rose-400/90">
                      ({ratingPreviews.again})
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleGrade('hard')}
                    className="flex flex-col items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3 py-3 transition hover:border-amber-500 hover:bg-amber-500/20 active:scale-[0.97] disabled:opacity-50"
                  >
                    <span className="text-sm font-bold text-amber-300">Zor</span>
                    <span className="mt-0.5 font-mono text-xs text-amber-400/90">
                      ({ratingPreviews.hard})
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleGrade('good')}
                    className="flex flex-col items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-3 transition hover:border-emerald-500 hover:bg-emerald-500/20 active:scale-[0.97] disabled:opacity-50"
                  >
                    <span className="text-sm font-bold text-emerald-300">İyi</span>
                    <span className="mt-0.5 font-mono text-xs text-emerald-400/90">
                      ({ratingPreviews.good})
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleGrade('easy')}
                    className="flex flex-col items-center justify-center rounded-2xl border border-sky-500/30 bg-sky-500/10 px-3 py-3 transition hover:border-sky-500 hover:bg-sky-500/20 active:scale-[0.97] disabled:opacity-50"
                  >
                    <span className="text-sm font-bold text-sky-300">Kolay</span>
                    <span className="mt-0.5 font-mono text-xs text-sky-400/90">
                      ({ratingPreviews.easy})
                    </span>
                  </button>
                </div>

                <p className="mt-3 hidden text-center font-mono text-[11px] text-zinc-600 md:block">
                  Kısayollar: [Boşluk] Çeviri • [A] Ses • [1–4] Zorluk • [Z] Geri Al
                </p>
              </div>
            )}
          </article>
        </div>
      )}

      {/* Quick Inline Edit Modal */}
      {editing && currentCard && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setEditing(false)}
        >
          <form
            onSubmit={handleSaveQuickEdit}
            onClick={(e) => e.stopPropagation()}
            className="animate-slide-up w-full max-w-md space-y-3 rounded-2xl border border-[#27272A] bg-[#18181B] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Kartı Düzenle: <span className="text-[#FF4D00]">{currentCard.word}</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-zinc-400">Türkçe Karşılık</label>
              <input
                type="text"
                value={editTranslation}
                onChange={(e) => setEditTranslation(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-zinc-400">İngilizce Tanım</label>
              <textarea
                rows={2}
                value={editDefinition}
                onChange={(e) => setEditDefinition(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-zinc-400">Bağlam Cümlesi</label>
              <textarea
                rows={2}
                value={editSentence}
                onChange={(e) => setEditSentence(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#FF4D00] py-2.5 text-xs font-bold text-white transition hover:bg-[#FF621F]"
            >
              Güncelle
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
