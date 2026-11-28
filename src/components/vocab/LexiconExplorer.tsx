import React, { useEffect, useMemo, useState } from 'react';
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
  { id: 'all', label: 'Tüm Türler' },
  { id: 'n', label: 'İsim (n)' },
  { id: 'v', label: 'Fiil (v)' },
  { id: 'a', label: 'Sıfat (adj)' },
  { id: 'r', label: 'Zarf (adv)' },
];

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const PAGE_SIZE = 40;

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

  // Filters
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

  // Reset pagination whenever filters change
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
    setBatchFeedback(`"${entry.word}" SM-2 çalışma destesine eklendi.`);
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
      setBatchFeedback(`${inserted} yeni kelime kartı "${deckName}" destesine eklendi!`);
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
      <div className="card-surface flex flex-col items-center justify-center gap-3 rounded-2xl p-12 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#FF4D00]" />
        <p className="text-sm font-bold text-white">
          45.000+ Çevrimdışı İngilizce Sözlük Yükleniyor...
        </p>
        <p className="font-mono text-xs text-zinc-500">
          Paket {loadProgress.loaded} / {loadProgress.total} (WordNet 3.1 + CMU IPA)
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Banner + Bulk SM-2 Card Generator */}
      <div className="rounded-2xl border border-[#FF4D00]/35 bg-gradient-to-br from-[#FF4D00]/12 via-[#18181B] to-[#18181B] p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#FF4D00]">
              <Database className="h-3.5 w-3.5" />
              {words.length.toLocaleString('tr-TR')} Çevrimdışı İngilizce Kelime
            </div>
            <h3 className="mt-1 text-base font-extrabold text-white">
              Tek Tıkla SM-2 Kart & Paket Üretici
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              İstediğin seviye ve türde kelimeleri ara, dinle, tek tek veya toplu (+10 / +25 / +50)
              olarak SM-2 kartına dönüştür.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:items-end">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-400">Hedef Deste:</span>
              <select
                value={targetDeckId}
                onChange={(e) => setTargetDeckId(e.target.value)}
                className="rounded-xl border border-[#27272A] bg-[#09090B] px-2.5 py-1.5 text-xs font-semibold text-zinc-100 focus:border-[#FF4D00] focus:outline-none"
              >
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Bulk Generate Buttons */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={addingBatch || filtered.length === 0}
            onClick={() => handleBulkAdd(10, 'frequency')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF4D00] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#FF621F] active:scale-[0.98] disabled:opacity-40"
          >
            <Sparkles className="h-3.5 w-3.5" />
            +10 Sık Kelime Ekle
          </button>
          <button
            type="button"
            disabled={addingBatch || filtered.length === 0}
            onClick={() => handleBulkAdd(25, 'frequency')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF4D00]/45 bg-[#FF4D00]/15 px-3.5 py-2 text-xs font-bold text-[#FF4D00] transition hover:bg-[#FF4D00]/25 active:scale-[0.98] disabled:opacity-40"
          >
            <Layers className="h-3.5 w-3.5" />
            +25 Kart Ekle
          </button>
          <button
            type="button"
            disabled={addingBatch || filtered.length === 0}
            onClick={() => handleBulkAdd(50, 'random')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#09090B] px-3.5 py-2 text-xs font-bold text-zinc-200 transition hover:border-zinc-500 active:scale-[0.98] disabled:opacity-40"
          >
            <Shuffle className="h-3.5 w-3.5 text-[#FF4D00]" />
            +50 Rastgele Kart
          </button>

          {batchFeedback && (
            <div className="ml-auto flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <span>{batchFeedback}</span>
              <button
                type="button"
                onClick={() => onStartDeckReview(targetDeckId)}
                className="underline hover:text-white"
              >
                Şimdi Çalış →
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Level Tabs (CEFR / Frequency Tiers) */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {LEVEL_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setLevel(opt.id)}
            className={`shrink-0 rounded-xl border px-3 py-2 text-left transition ${
              level === opt.id
                ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
                : 'border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-white'
            }`}
          >
            <div className="text-xs font-bold">{opt.label}</div>
            <div className="font-mono text-[10px] text-zinc-500">{opt.desc}</div>
          </button>
        ))}
      </div>

      {/* Search + POS + Example Filter */}
      <div className="card-surface space-y-3 rounded-2xl p-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="45.000 kelime ve tanım içinde anlık ara (örn: resilient, negotiate, algorithm)..."
              className="w-full rounded-xl border border-[#27272A] bg-[#09090B] py-2.5 pl-9 pr-3 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {POS_FILTERS.map((pf) => (
              <button
                key={pf.id}
                type="button"
                onClick={() => setPos(pf.id)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  pos === pf.id
                    ? 'bg-[#FF4D00]/20 text-[#FF4D00] ring-1 ring-[#FF4D00]/40'
                    : 'bg-[#09090B] text-zinc-400 hover:text-white'
                }`}
              >
                {pf.label}
              </button>
            ))}
          </div>
        </div>

        {/* A-Z Quick Filter + Only-With-Examples Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#27272A]/70 pt-2.5">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setLetter('all')}
              className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                letter === 'all' ? 'bg-[#FF4D00] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              A–Z
            </button>
            {ALPHABET.map((ch) => {
              const lower = ch.toLowerCase();
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setLetter(letter === lower ? 'all' : lower)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition ${
                    letter === lower
                      ? 'bg-[#FF4D00] text-white'
                      : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200'
                  }`}
                >
                  {ch}
                </button>
              );
            })}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
            <input
              type="checkbox"
              checked={onlyWithExample}
              onChange={(e) => setOnlyWithExample(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#FF4D00]"
            />
            Sadece örnek cümleliler
          </label>
        </div>
      </div>

      {/* Pagination & Count Bar */}
      <div className="flex items-center justify-between px-1 font-mono text-xs text-zinc-400">
        <span>
          <strong className="text-white">{filtered.length.toLocaleString('tr-TR')}</strong> kelime
          eşleşti
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="rounded-lg border border-[#27272A] bg-[#18181B] p-1.5 text-zinc-300 transition hover:text-white disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span>
            {safePage + 1} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            className="rounded-lg border border-[#27272A] bg-[#18181B] p-1.5 text-zinc-300 transition hover:text-white disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Paginated Word Cards Grid */}
      {pageItems.length === 0 ? (
        <div className="card-surface rounded-2xl p-10 text-center text-sm text-zinc-500">
          Arama kriterlerinize uyan kelime bulunamadı.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {pageItems.map((entry) => {
            const alreadyInPool = existingWords.has(entry.word.toLowerCase());
            return (
              <article
                key={`${entry.word}-${entry.rank}`}
                className="card-surface flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-3.5 transition hover:border-zinc-700 sm:p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-white">{entry.word}</h4>
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                          {entry.posTr}
                        </span>
                        <span className="rounded bg-[#FF4D00]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#FF4D00]">
                          {entry.levelLabel.split(' ')[0]}
                        </span>
                      </div>
                      {entry.ipa && (
                        <p className="mt-0.5 font-mono text-xs text-zinc-400">{entry.ipa}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        title="Telaffuzu dinle"
                        onClick={() =>
                          speakText(entry.word, { rate: ttsRate, voiceName: ttsVoiceName })
                        }
                        className="rounded-lg border border-[#27272A] bg-[#09090B] p-1.5 text-zinc-400 transition hover:border-[#FF4D00] hover:text-[#FF4D00]"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>

                      {alreadyInPool ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300">
                          <Check className="h-3.5 w-3.5" />
                          Kartta
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAddSingle(entry)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#FF4D00] px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#FF621F] active:scale-95"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Karta Ekle
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-zinc-200">{entry.definition}</p>

                  {entry.example && (
                    <p className="mt-2 rounded-xl border border-[#27272A]/70 bg-[#09090B] px-2.5 py-2 text-[11px] italic text-zinc-400">
                      “{entry.example}”
                    </p>
                  )}
                </div>

                <div className="mt-2.5 flex items-center justify-between font-mono text-[10px] text-zinc-600">
                  <span>Sıklık Sırası #{entry.rank.toLocaleString('tr-TR')}</span>
                  <span>{entry.posLabel}</span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Bottom Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2 font-mono text-xs text-zinc-400">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => {
              setPage((p) => Math.max(0, p - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="rounded-xl border border-[#27272A] bg-[#18181B] px-4 py-2 font-semibold text-zinc-200 transition hover:border-zinc-500 disabled:opacity-35"
          >
            ← Önceki Sayfa
          </button>
          <span>
            {safePage + 1} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => {
              setPage((p) => Math.min(totalPages - 1, p + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="rounded-xl border border-[#27272A] bg-[#18181B] px-4 py-2 font-semibold text-zinc-200 transition hover:border-zinc-500 disabled:opacity-35"
          >
            Sonraki Sayfa →
          </button>
        </div>
      )}
    </div>
  );
};
