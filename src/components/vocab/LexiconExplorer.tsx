import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { Swiper, SwiperSlide } from 'swiper/react';
import { EffectCards, FreeMode, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/effect-cards';
import 'swiper/css/free-mode';
import 'swiper/css/pagination';
import {
  Search,
  Volume2,
  Plus,
  Check,
  Sparkles,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  Layers,
  Database,
  SlidersHorizontal,
  LayoutGrid,
  GalleryHorizontalEnd,
  X,
} from 'lucide-react';
import { addWordCard, bulkAddWordCards } from '../../db/db';
import type { Deck } from '../../types';
import {
  filterLexicon,
  getLexiconContextSentence,
  LEVEL_OPTIONS,
  loadOfflineLexicon,
  pickBatchFromLexicon,
  type LexiconLevel,
  type LexiconPOS,
  type LexiconWord,
} from '../../utils/lexicon';
import { speakText } from '../../utils/speech';

interface LexiconExplorerProps {
  decks: Deck[];
  existingWords: Set<string>;
  ttsRate: number;
  ttsVoiceName: string;
  onStartDeckReview: (deckId: string) => void;
}

const POS_FILTERS: Array<{ id: 'all' | LexiconPOS; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'n', label: 'İsim' },
  { id: 'v', label: 'Fiil' },
  { id: 'a', label: 'Sıfat' },
  { id: 'r', label: 'Zarf' },
];

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const PAGE_SIZE = 30;

export const LexiconExplorer: React.FC<LexiconExplorerProps> = ({
  decks,
  existingWords,
  ttsRate,
  ttsVoiceName,
  onStartDeckReview,
}) => {
  const [words, setWords] = useState<LexiconWord[] | null>(null);
  const [loadProgress, setLoadProgress] = useState({ loaded: 0, total: 5 });
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters & Mobile-First View Modes
  const [viewMode, setViewMode] = useState<'list' | 'swipe'>('list');
  const [showFilters, setShowFilters] = useState(false);
  const [showBulkTools, setShowBulkTools] = useState(false);

  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<'all' | LexiconLevel>('a1a2');
  const [pos, setPos] = useState<'all' | LexiconPOS>('all');
  const [letter, setLetter] = useState<string>('all');
  const [onlyWithExample, setOnlyWithExample] = useState<boolean>(false);
  const [page, setPage] = useState<number>(0);

  // Target deck & batch generator
  const [targetDeckId, setTargetDeckId] = useState<string>('deck-context-mined');
  const [batchFeedback, setBatchFeedback] = useState<string | null>(null);
  const [addingBatch, setAddingBatch] = useState(false);

  const gridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    loadOfflineLexicon((loaded, total) => {
      if (active) setLoadProgress({ loaded, total });
    })
      .then((list) => {
        if (active) setWords(list);
      })
      .catch((err) => {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : '45.000 kelimelik çevrimdışı sözlük yüklenemedi.'
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setPage(0);
  }, [query, level, pos, letter, onlyWithExample]);

  const filtered = useMemo(() => {
    if (!words) return [];
    return filterLexicon(words, {
      query,
      level,
      pos,
      letter,
      onlyWithExample,
    });
  }, [words, query, level, pos, letter, onlyWithExample]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = useMemo(
    () => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filtered, safePage]
  );

  // GSAP staggered entrance for word cards on filter/page change
  useEffect(() => {
    if (viewMode !== 'list' || !gridRef.current || pageItems.length === 0) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.lex-word-card',
        { opacity: 0, y: 14, scale: 0.985 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.34,
          stagger: 0.025,
          ease: 'power3.out',
          clearProps: 'transform',
        }
      );
    }, gridRef);
    return () => ctx.revert();
  }, [pageItems, viewMode]);

  const activeFilterCount =
    (pos !== 'all' ? 1 : 0) + (letter !== 'all' ? 1 : 0) + (onlyWithExample ? 1 : 0);

  const handleAddSingle = async (entry: LexiconWord) => {
    await addWordCard({
      deckId: targetDeckId,
      word: entry.word,
      phonetic: entry.ipa,
      partOfSpeech: entry.posLabel,
      definition: entry.definition,
      translation: entry.definition,
      contextSentence: getLexiconContextSentence(entry),
      source: 'lexicon',
    });
    setBatchFeedback(`"${entry.word}" çalışma destesine eklendi.`);
  };

  const handleBulkAdd = async (count: number, mode: 'frequency' | 'random') => {
    if (!words || addingBatch) return;
    setAddingBatch(true);
    setBatchFeedback(null);
    try {
      const batch = pickBatchFromLexicon(filtered, count, existingWords, mode);
      if (batch.length === 0) {
        setBatchFeedback('Bu filtredeki tüm kelimeler zaten kart havuzunuzda mevcut!');
        return;
      }
      const inserted = await bulkAddWordCards(
        batch.map((entry) => ({
          deckId: targetDeckId,
          word: entry.word,
          phonetic: entry.ipa,
          partOfSpeech: entry.posLabel,
          definition: entry.definition,
          translation: entry.definition,
          contextSentence: getLexiconContextSentence(entry),
          source: 'lexicon',
        }))
      );
      const deckName = decks.find((d) => d.id === targetDeckId)?.name ?? 'seçili deste';
      setBatchFeedback(`${inserted} yeni kelime "${deckName}" destesine eklendi!`);
    } finally {
      setAddingBatch(false);
    }
  };

  if (loadError) {
    return (
      <div className="card-surface rounded-2xl p-6 text-center text-sm text-rose-300">
        {loadError}
      </div>
    );
  }

  if (!words) {
    return (
      <div className="card-surface flex flex-col items-center justify-center gap-3 rounded-3xl p-10 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#FF4D00]" />
        <p className="text-sm font-bold text-white">
          45.000+ Çevrimdışı Sözlük Yükleniyor...
        </p>
        <p className="font-mono text-xs text-zinc-500">
          Paket {loadProgress.loaded} / {loadProgress.total} (WordNet 3.1 + CMU IPA)
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Compact Sticky-Friendly Search + Mode & Drawer Controls */}
      <div className="card-surface space-y-2.5 rounded-2xl p-3">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="45.000 kelimede anlık ara..."
              className="w-full rounded-xl border border-[#27272A] bg-[#09090B] py-2.5 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#FF4D00] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`relative flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              showFilters || activeFilterCount > 0
                ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-[#FF4D00]'
                : 'border-[#27272A] bg-[#09090B] text-zinc-300 hover:text-white'
            }`}
            aria-label="Filtreler"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Filtre</span>
            {activeFilterCount > 0 && (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF4D00] px-1 font-mono text-[10px] text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowBulkTools((v) => !v)}
            className={`flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              showBulkTools
                ? 'border-[#FF4D00] bg-[#FF4D00] text-white'
                : 'border-[#27272A] bg-[#09090B] text-zinc-300 hover:border-[#FF4D00]/50 hover:text-white'
            }`}
            title="Toplu SM-2 Kart Paketi Üret"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#FF4D00]" style={showBulkTools ? { color: '#fff' } : undefined} />
            <span className="hidden sm:inline">Toplu Ekle</span>
          </button>
        </div>

        {/* Swiper Touch-Scrollable CEFR Level Pills (Zero Wrapping, Buttery Mobile UX) */}
        <div className="overflow-hidden">
          <Swiper
            modules={[FreeMode]}
            freeMode
            slidesPerView="auto"
            spaceBetween={8}
            className="w-full"
          >
            {LEVEL_OPTIONS.map((opt) => {
              const active = level === opt.id;
              return (
                <SwiperSlide key={opt.id} className="!w-auto">
                  <button
                    type="button"
                    onClick={() => setLevel(opt.id)}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left transition ${
                      active
                        ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
                        : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className="text-xs font-bold">{opt.label}</span>
                    <span className="font-mono text-[10px] opacity-65">{opt.desc}</span>
                  </button>
                </SwiperSlide>
              );
            })}
          </Swiper>
        </div>

        {/* Expandable Clean Filter Drawer (POS + Swiper A-Z Strip + Example Toggle) */}
        {showFilters && (
          <div className="animate-slide-up space-y-3 border-t border-[#27272A] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {POS_FILTERS.map((pf) => (
                  <button
                    key={pf.id}
                    type="button"
                    onClick={() => setPos(pf.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      pos === pf.id
                        ? 'bg-[#FF4D00] text-white'
                        : 'border border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {pf.label}
                  </button>
                ))}
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-zinc-300">
                <input
                  type="checkbox"
                  checked={onlyWithExample}
                  onChange={(e) => setOnlyWithExample(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#FF4D00]"
                />
                Örnek cümleliler
              </label>
            </div>

            {/* Single-Row Swiper A-Z Picker (No messy 3-row mobile wrap!) */}
            <div className="overflow-hidden">
              <Swiper
                modules={[FreeMode]}
                freeMode
                slidesPerView="auto"
                spaceBetween={4}
                className="w-full"
              >
                <SwiperSlide className="!w-auto">
                  <button
                    type="button"
                    onClick={() => setLetter('all')}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                      letter === 'all'
                        ? 'bg-[#FF4D00] text-white'
                        : 'border border-[#27272A] bg-[#09090B] text-zinc-400'
                    }`}
                  >
                    A–Z
                  </button>
                </SwiperSlide>
                {ALPHABET.map((ch) => {
                  const lower = ch.toLowerCase();
                  const active = letter === lower;
                  return (
                    <SwiperSlide key={ch} className="!w-auto">
                      <button
                        type="button"
                        onClick={() => setLetter(active ? 'all' : lower)}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg font-mono text-[11px] font-bold transition ${
                          active
                            ? 'bg-[#FF4D00] text-white'
                            : 'border border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {ch}
                      </button>
                    </SwiperSlide>
                  );
                })}
              </Swiper>
            </div>
          </div>
        )}

        {/* Expandable Bulk SM-2 Deck Generator Drawer */}
        {showBulkTools && (
          <div className="animate-slide-up space-y-3 rounded-xl border border-[#FF4D00]/35 bg-[#FF4D00]/10 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#FF4D00]">
                <Database className="h-3.5 w-3.5" />
                {words.length.toLocaleString('tr-TR')} Kelimeden Toplu SM-2 Kart Üret
              </div>
              <button
                type="button"
                onClick={() => setShowBulkTools(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                value={targetDeckId}
                onChange={(e) => setTargetDeckId(e.target.value)}
                className="rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs font-semibold text-zinc-100 focus:border-[#FF4D00] focus:outline-none"
              >
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    Hedef: {d.name}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-3 gap-1.5 sm:flex">
                <button
                  type="button"
                  disabled={addingBatch || filtered.length === 0}
                  onClick={() => handleBulkAdd(10, 'frequency')}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#FF4D00] px-3 py-2 text-[11px] font-bold text-white transition hover:bg-[#FF621F] disabled:opacity-40"
                >
                  <Sparkles className="h-3 w-3" />
                  +10 Sık
                </button>
                <button
                  type="button"
                  disabled={addingBatch || filtered.length === 0}
                  onClick={() => handleBulkAdd(25, 'frequency')}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#FF4D00]/45 bg-[#09090B] px-3 py-2 text-[11px] font-bold text-[#FF4D00] disabled:opacity-40"
                >
                  <Layers className="h-3 w-3" />
                  +25 Kart
                </button>
                <button
                  type="button"
                  disabled={addingBatch || filtered.length === 0}
                  onClick={() => handleBulkAdd(50, 'random')}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-[11px] font-bold text-zinc-200 disabled:opacity-40"
                >
                  <Shuffle className="h-3 w-3 text-[#FF4D00]" />
                  +50 Rastgele
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Feedback Toast */}
      {batchFeedback && (
        <div className="animate-slide-up flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-300">
          <span>{batchFeedback}</span>
          <button
            type="button"
            onClick={() => onStartDeckReview(targetDeckId)}
            className="font-bold text-white underline"
          >
            Şimdi Çalış →
          </button>
        </div>
      )}

      {/* Results Count + List / Swiper 3D Cards View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <span className="font-mono text-xs text-zinc-400">
          <strong className="text-white">{filtered.length.toLocaleString('tr-TR')}</strong> kelime
        </span>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#27272A] bg-[#18181B] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                viewMode === 'list' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Liste
            </button>
            <button
              type="button"
              onClick={() => setViewMode('swipe')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                viewMode === 'swipe' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <GalleryHorizontalEnd className="h-3.5 w-3.5" />
              Kaydır
            </button>
          </div>

          <div className="flex items-center gap-1 font-mono text-xs text-zinc-400">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded-lg border border-[#27272A] bg-[#18181B] p-1.5 text-zinc-300 hover:text-white disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-1 text-[11px]">
              {safePage + 1}/{totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="rounded-lg border border-[#27272A] bg-[#18181B] p-1.5 text-zinc-300 hover:text-white disabled:opacity-35"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {pageItems.length === 0 ? (
        <div className="card-surface rounded-3xl p-10 text-center text-xs text-zinc-500">
          Arama kriterlerinize uyan kelime bulunamadı.
        </div>
      ) : viewMode === 'swipe' ? (
        /* =============================================================== */
        /* PREMIUM SWIPER 3D EFFECT-CARDS DISCOVERY STACK                  */
        /* =============================================================== */
        <div className="overflow-hidden py-4">
          <p className="mb-3 text-center font-mono text-[11px] text-zinc-500">
            Kartı sola veya sağa kaydırarak 45.000 sözlükte hızlıca keşfet
          </p>
          <Swiper
            modules={[EffectCards, Pagination]}
            effect="cards"
            grabCursor
            cardsEffect={{ perSlideOffset: 8, perSlideRotate: 2, slideShadows: true }}
            pagination={{ clickable: true, dynamicBullets: true }}
            className="lexicore-swiper lexicore-cards-swiper"
          >
            {pageItems.slice(0, 20).map((entry) => {
              const alreadyInPool = existingWords.has(entry.word.toLowerCase());
              return (
                <SwiperSlide key={`${entry.word}-${entry.rank}`}>
                  <div className="card-surface flex min-h-[300px] flex-col justify-between rounded-3xl border border-white/10 bg-[#141418] p-5 shadow-2xl">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md bg-[#FF4D00]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FF4D00]">
                            {entry.levelLabel.split(' ')[0]}
                          </span>
                          <span className="rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                            {entry.posTr}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-zinc-500">
                          #{entry.rank.toLocaleString('tr-TR')}
                        </span>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2">
                        <h4 className="break-words text-2xl font-extrabold tracking-tight text-white">
                          {entry.word}
                        </h4>
                        <button
                          type="button"
                          onClick={() =>
                            speakText(entry.word, { rate: ttsRate, voiceName: ttsVoiceName })
                          }
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#27272A] bg-[#09090B] text-[#FF4D00] transition hover:border-[#FF4D00]"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>

                      {entry.ipa && (
                        <p className="mt-1 font-mono text-xs text-zinc-400">{entry.ipa}</p>
                      )}

                      <p className="mt-3 text-sm leading-relaxed text-zinc-200">
                        {entry.definition}
                      </p>

                      {entry.example && (
                        <p className="mt-3 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs italic text-zinc-400">
                          “{entry.example}”
                        </p>
                      )}
                    </div>

                    <div className="mt-4 pt-2">
                      {alreadyInPool ? (
                        <div className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 py-2.5 text-xs font-bold text-emerald-300">
                          <Check className="h-4 w-4" />
                          SM-2 Havuzunda Mevcut
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleAddSingle(entry)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#FF4D00] py-2.5 text-xs font-extrabold text-white shadow-lg shadow-[#FF4D00]/20 transition hover:bg-[#FF621F] active:scale-[0.98]"
                        >
                          <Plus className="h-4 w-4" />
                          SM-2 Kartı Olarak Ekle
                        </button>
                      )}
                    </div>
                  </div>
                </SwiperSlide>
              );
            })}
          </Swiper>
        </div>
      ) : (
        /* =============================================================== */
        /* CLEAN MOBILE-FIRST GSAP STAGGERED WORD GRID                     */
        /* =============================================================== */
        <div ref={gridRef} className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {pageItems.map((entry) => {
            const alreadyInPool = existingWords.has(entry.word.toLowerCase());
            return (
              <article
                key={`${entry.word}-${entry.rank}`}
                className="lex-word-card card-surface card-interactive flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-3.5 sm:p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="break-words text-base font-extrabold text-white">
                          {entry.word}
                        </h4>
                        <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                          {entry.posTr}
                        </span>
                        <span className="rounded-md bg-[#FF4D00]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FF4D00]">
                          {entry.levelLabel.split(' ')[0]}
                        </span>
                      </div>
                      {entry.ipa && (
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-400">{entry.ipa}</p>
                      )}
                    </div>

                    <button
                      type="button"
                      title="Telaffuzu dinle"
                      onClick={() =>
                        speakText(entry.word, { rate: ttsRate, voiceName: ttsVoiceName })
                      }
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#27272A] bg-[#09090B] text-zinc-300 transition hover:border-[#FF4D00] hover:text-[#FF4D00]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-zinc-200">{entry.definition}</p>

                  {entry.example && (
                    <p className="mt-2 rounded-xl border border-[#27272A]/70 bg-[#09090B] px-2.5 py-2 text-[11px] italic text-zinc-400">
                      “{entry.example}”
                    </p>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#27272A]/60 pt-2.5">
                  <span className="font-mono text-[10px] text-zinc-500">
                    #{entry.rank.toLocaleString('tr-TR')} • {entry.posLabel}
                  </span>

                  {alreadyInPool ? (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                      <Check className="h-3 w-3" />
                      Kartta
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleAddSingle(entry)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#FF4D00] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#FF621F] active:scale-95"
                    >
                      <Plus className="h-3 w-3" />
                      Ekle
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Bottom Pagination */}
      {totalPages > 1 && viewMode === 'list' && (
        <div className="flex items-center justify-center gap-2 pt-2 font-mono text-xs text-zinc-400">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => {
              setPage((p) => Math.max(0, p - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="rounded-xl border border-[#27272A] bg-[#18181B] px-3.5 py-2 font-semibold text-zinc-200 transition hover:border-zinc-500 disabled:opacity-35"
          >
            ← Önceki
          </button>
          <span className="px-2">
            {safePage + 1} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => {
              setPage((p) => Math.min(totalPages - 1, p + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="rounded-xl border border-[#27272A] bg-[#18181B] px-3.5 py-2 font-semibold text-zinc-200 transition hover:border-zinc-500 disabled:opacity-35"
          >
            Sonraki →
          </button>
        </div>
      )}
    </div>
  );
};
