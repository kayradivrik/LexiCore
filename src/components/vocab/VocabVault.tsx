import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Search,
  Plus,
  FolderPlus,
  Volume2,
  Pencil,
  Trash2,
  RotateCcw,
  X,
  Check,
  BookMarked,
  Layers,
  Globe2,
} from 'lucide-react';
import {
  addWordCard,
  createDeck,
  db,
  deleteDeck,
  deleteWordCard,
  resetCardProgress,
  updateWordCard,
} from '../../db/db';
import type { WordCard } from '../../types';
import { playPronunciation } from '../../utils/dictionary';
import { LexiconExplorer } from './LexiconExplorer';

interface VocabVaultProps {
  ttsRate: number;
  ttsVoiceName: string;
  onStartDeckReview: (deckId: string) => void;
}

const DECK_COLORS = ['#FF4D00', '#3B82F6', '#10B981', '#A855F7', '#F59E0B', '#EC4899'];

const STATE_FILTER_OPTIONS = [
  { id: 'all', label: 'Tümü' },
  { id: 'new', label: 'Yeni' },
  { id: 'learning', label: 'Öğreniliyor' },
  { id: 'review', label: 'Tekrar' },
  { id: 'mastered', label: 'Uzmanlaşılan (7g+)' },
] as const;

export const VocabVault: React.FC<VocabVaultProps> = ({
  ttsRate,
  ttsVoiceName,
  onStartDeckReview,
}) => {
  const [vaultTab, setVaultTab] = useState<'lexicon' | 'my-cards'>('lexicon');
  const [search, setSearch] = useState('');
  const [deckFilter, setDeckFilter] = useState<string>('all');
  const [stateFilter, setStateFilter] = useState<string>('all');

  // Modals
  const [showNewDeckModal, setShowNewDeckModal] = useState(false);
  const [showNewCardModal, setShowNewCardModal] = useState(false);
  const [editingCard, setEditingCard] = useState<WordCard | null>(null);

  // New Deck Form
  const [deckName, setDeckName] = useState('');
  const [deckDesc, setDeckDesc] = useState('');
  const [deckColor, setDeckColor] = useState(DECK_COLORS[0]);

  // Card Form (shared for New & Edit)
  const [cardWord, setCardWord] = useState('');
  const [cardPhonetic, setCardPhonetic] = useState('');
  const [cardPos, setCardPos] = useState('');
  const [cardTranslation, setCardTranslation] = useState('');
  const [cardDefinition, setCardDefinition] = useState('');
  const [cardSentence, setCardSentence] = useState('');
  const [cardDeckId, setCardDeckId] = useState('deck-context-mined');

  const decks = useLiveQuery(() => db.decks.orderBy('createdAt').toArray(), []) ?? [];
  const cards = useLiveQuery(() => db.cards.orderBy('createdAt').reverse().toArray(), []) ?? [];

  const deckMap = useMemo(() => {
    const m = new Map<string, (typeof decks)[number]>();
    for (const d of decks) m.set(d.id, d);
    return m;
  }, [decks]);

  const existingWordSet = useMemo(() => {
    const s = new Set<string>();
    for (const c of cards) {
      s.add(c.word.trim().toLowerCase());
    }
    return s;
  }, [cards]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (deckFilter !== 'all' && c.deckId !== deckFilter) return false;
      if (stateFilter === 'mastered') {
        if (c.interval < 7) return false;
      } else if (stateFilter !== 'all' && c.state !== stateFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.word.toLowerCase().includes(q) ||
        c.translation.toLowerCase().includes(q) ||
        c.definition.toLowerCase().includes(q) ||
        c.contextSentence.toLowerCase().includes(q)
      );
    });
  }, [cards, deckFilter, stateFilter, search]);

  const openNewCardModal = () => {
    setEditingCard(null);
    setCardWord('');
    setCardPhonetic('');
    setCardPos('');
    setCardTranslation('');
    setCardDefinition('');
    setCardSentence('');
    setCardDeckId(deckFilter !== 'all' ? deckFilter : 'deck-context-mined');
    setShowNewCardModal(true);
  };

  const openEditCardModal = (card: WordCard) => {
    setEditingCard(card);
    setCardWord(card.word);
    setCardPhonetic(card.phonetic || '');
    setCardPos(card.partOfSpeech || '');
    setCardTranslation(card.translation);
    setCardDefinition(card.definition);
    setCardSentence(card.contextSentence);
    setCardDeckId(card.deckId);
    setShowNewCardModal(true);
  };

  const handleCreateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deckName.trim()) return;
    const created = await createDeck({
      name: deckName,
      description: deckDesc,
      color: deckColor,
    });
    setDeckName('');
    setDeckDesc('');
    setDeckColor(DECK_COLORS[0]);
    setShowNewDeckModal(false);
    setDeckFilter(created.id);
  };

  const handleDeleteCustomDeck = async (deckId: string, name: string) => {
    if (!window.confirm(`"${name}" destesini ve içindeki kartları silmek istediğinize emin misiniz?`)) {
      return;
    }
    await deleteDeck(deckId);
    if (deckFilter === deckId) setDeckFilter('all');
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardWord.trim() || !cardSentence.trim()) return;

    if (editingCard) {
      await updateWordCard(editingCard.id, {
        word: cardWord,
        phonetic: cardPhonetic,
        partOfSpeech: cardPos,
        translation: cardTranslation || cardWord,
        definition: cardDefinition || cardTranslation || cardWord,
        contextSentence: cardSentence,
        deckId: cardDeckId,
      });
    } else {
      await addWordCard({
        word: cardWord,
        phonetic: cardPhonetic,
        partOfSpeech: cardPos,
        translation: cardTranslation || cardWord,
        definition: cardDefinition || cardTranslation || cardWord,
        contextSentence: cardSentence,
        deckId: cardDeckId,
        source: 'manual',
      });
    }
    setShowNewCardModal(false);
    setEditingCard(null);
  };

  const handleDeleteCard = async (card: WordCard) => {
    if (!window.confirm(`"${card.word}" kartını silmek istiyor musunuz?`)) return;
    await deleteWordCard(card.id);
  };

  return (
    <div className="animate-fade-in space-y-5">
      {/* Header & Action Buttons */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#FF4D00]">
            Vocab Vault • 45.000+ Sözlük
          </p>
          <h2 className="mt-0.5 text-xl font-extrabold text-white sm:text-2xl">
            Kelime Havuzu & Desteler
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewDeckModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#18181B] px-3.5 py-2.5 text-xs font-bold text-zinc-200 transition hover:border-zinc-500 hover:text-white active:scale-[0.98]"
          >
            <FolderPlus className="h-4 w-4 text-[#FF4D00]" />
            Yeni Deste
          </button>
          <button
            type="button"
            onClick={openNewCardModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF4D00] px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-[#FF621F] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Yeni Kart
          </button>
        </div>
      </div>

      {/* Main Vault Sub-Tabs: 45,000+ Offline Lexicon vs My Study Cards */}
      <div className="grid grid-cols-2 rounded-xl border border-[#27272A] bg-[#18181B] p-1">
        <button
          type="button"
          onClick={() => setVaultTab('lexicon')}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-bold transition ${
            vaultTab === 'lexicon'
              ? 'bg-[#FF4D00] text-white'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Globe2 className="h-4 w-4" />
          45.000+ İngilizce Sözlük
        </button>
        <button
          type="button"
          onClick={() => setVaultTab('my-cards')}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-bold transition ${
            vaultTab === 'my-cards'
              ? 'bg-[#FF4D00] text-white'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <BookMarked className="h-4 w-4" />
          SM-2 Kartlarım ({cards.length})
        </button>
      </div>

      {vaultTab === 'lexicon' ? (
        <LexiconExplorer
          decks={decks}
          existingWords={existingWordSet}
          ttsRate={ttsRate}
          ttsVoiceName={ttsVoiceName}
          onStartDeckReview={onStartDeckReview}
        />
      ) : (
        <>
      {/* Deck Strip with Custom Deck Management */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setDeckFilter('all')}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            deckFilter === 'all'
              ? 'border-[#FF4D00] bg-[#FF4D00] text-white'
              : 'border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-white'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Tüm Desteler ({cards.length})
        </button>

        {decks.map((d) => {
          const count = cards.filter((c) => c.deckId === d.id).length;
          const active = deckFilter === d.id;
          return (
            <div
              key={d.id}
              className={`inline-flex shrink-0 items-center rounded-xl border transition ${
                active
                  ? 'border-[#FF4D00] bg-[#FF4D00]/15 text-white'
                  : 'border-[#27272A] bg-[#18181B] text-zinc-400 hover:text-white'
              }`}
            >
              <button
                type="button"
                onClick={() => setDeckFilter(d.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold"
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
                {d.name}
                <span className="font-mono text-[10px] opacity-75">({count})</span>
              </button>
              {!d.isSystem && (
                <button
                  type="button"
                  title="Özel desteyi sil"
                  onClick={() => handleDeleteCustomDeck(d.id, d.name)}
                  className="mr-1.5 rounded-lg p-1 text-zinc-500 transition hover:bg-rose-500/20 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Search Bar & State Filters */}
      <div className="card-surface flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kelime, Türkçe anlam veya cümle içinde ara..."
            className="w-full rounded-xl border border-[#27272A] bg-[#09090B] py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STATE_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStateFilter(opt.id)}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                stateFilter === opt.id
                  ? 'bg-[#FF4D00]/20 text-[#FF4D00] ring-1 ring-[#FF4D00]/40'
                  : 'bg-[#09090B] text-zinc-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between px-1">
        <span className="font-mono text-xs text-zinc-500">
          {filteredCards.length} kart listeleniyor
        </span>
        {deckFilter !== 'all' && (
          <button
            type="button"
            onClick={() => onStartDeckReview(deckFilter)}
            className="text-xs font-semibold text-[#FF4D00] hover:underline"
          >
            Bu Desteyi Çalış →
          </button>
        )}
      </div>

      {/* Card Grid */}
      {filteredCards.length === 0 ? (
        <div className="card-surface rounded-2xl p-10 text-center">
          <BookMarked className="mx-auto h-8 w-8 text-zinc-600" />
          <p className="mt-3 text-sm font-semibold text-zinc-300">Eşleşen kart bulunamadı</p>
          <p className="mt-1 text-xs text-zinc-500">
            Arama filtresini temizleyin veya yeni bir kart ekleyin.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredCards.map((card) => {
            const deck = deckMap.get(card.deckId);
            return (
              <article
                key={card.id}
                className="card-surface flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-3.5 transition hover:border-zinc-700 sm:p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-white">{card.word}</h3>
                        {card.phonetic && (
                          <span className="font-mono text-xs text-[#FF4D00]">
                            {card.phonetic}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs font-semibold text-zinc-300">
                        {card.translation}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        title="Dinle"
                        onClick={() =>
                          playPronunciation(card.word, card.audioUrl, ttsRate, ttsVoiceName)
                        }
                        className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-[#FF4D00]"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Düzenle"
                        onClick={() => openEditCardModal(card)}
                        className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="SM-2 ilerlemesini sıfırla"
                        onClick={() => resetCardProgress(card.id)}
                        className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-amber-400"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Sil"
                        onClick={() => handleDeleteCard(card)}
                        className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="mt-2.5 rounded-xl border border-[#27272A]/80 bg-[#09090B] p-2.5 text-xs leading-relaxed text-zinc-300">
                    “{card.contextSentence}”
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[#27272A]/60 pt-2.5 font-mono text-[10px] text-zinc-500">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: deck?.color || '#71717A' }}
                    />
                    <span className="truncate">{deck?.name || 'Deste'}</span>
                  </span>
                  <span className="shrink-0">
                    EF {card.easeFactor.toFixed(2)} · Rep {card.repetition} ·{' '}
                    {card.interval >= 1 ? `${Math.round(card.interval)}g` : 'Yeni'}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Modal: Create Custom Deck */}
      {showNewDeckModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setShowNewDeckModal(false)}
        >
          <form
            onSubmit={handleCreateDeck}
            onClick={(e) => e.stopPropagation()}
            className="animate-slide-up w-full max-w-md space-y-4 rounded-2xl border border-[#27272A] bg-[#18181B] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Yeni Özel Deste Oluştur</h3>
              <button
                type="button"
                onClick={() => setShowNewDeckModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-zinc-400">Deste Adı *</label>
                <input
                  type="text"
                  required
                  value={deckName}
                  onChange={(e) => setDeckName(e.target.value)}
                  placeholder="Örn: IELTS Akademik, İş Mülakatı..."
                  className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-sm text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-400">Açıklama</label>
                <input
                  type="text"
                  value={deckDesc}
                  onChange={(e) => setDeckDesc(e.target.value)}
                  placeholder="Kısa açıklama..."
                  className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-400">Renk Etiketi</label>
                <div className="mt-2 flex items-center gap-2.5">
                  {DECK_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setDeckColor(c)}
                      className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                        deckColor === c ? 'ring-2 ring-white ring-offset-2 ring-offset-[#18181B]' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    >
                      {deckColor === c && <Check className="h-4 w-4 text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#FF4D00] py-3 text-sm font-bold text-white transition hover:bg-[#FF621F]"
            >
              Desteyi Oluştur
            </button>
          </form>
        </div>
      )}

      {/* Modal: Add or Edit WordCard */}
      {showNewCardModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setShowNewCardModal(false)}
        >
          <form
            onSubmit={handleSaveCard}
            onClick={(e) => e.stopPropagation()}
            className="animate-slide-up max-h-[90vh] w-full max-w-lg space-y-3.5 overflow-y-auto rounded-2xl border border-[#27272A] bg-[#18181B] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {editingCard ? 'Kartı Düzenle' : 'Yeni Kelime Kartı Ekle'}
              </h3>
              <button
                type="button"
                onClick={() => setShowNewCardModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[11px] font-semibold text-zinc-400">
                  Kelime / Kalıp *
                </label>
                <input
                  type="text"
                  required
                  value={cardWord}
                  onChange={(e) => setCardWord(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-zinc-400">Deste</label>
                <select
                  value={cardDeckId}
                  onChange={(e) => setCardDeckId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
                >
                  {decks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-zinc-400">Fonetik (IPA)</label>
                <input
                  type="text"
                  value={cardPhonetic}
                  onChange={(e) => setCardPhonetic(e.target.value)}
                  placeholder="/rɪˈzɪliənt/"
                  className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 font-mono text-xs text-white focus:border-[#FF4D00] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-zinc-400">Tür (POS)</label>
                <input
                  type="text"
                  value={cardPos}
                  onChange={(e) => setCardPos(e.target.value)}
                  placeholder="verb, noun, idiom..."
                  className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-zinc-400">
                  Türkçe Karşılık
                </label>
                <input
                  type="text"
                  value={cardTranslation}
                  onChange={(e) => setCardTranslation(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-zinc-400">
                  İngilizce Tanım
                </label>
                <textarea
                  rows={2}
                  value={cardDefinition}
                  onChange={(e) => setCardDefinition(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-zinc-400">
                  Bağlam Cümlesi *
                </label>
                <textarea
                  rows={2}
                  required
                  value={cardSentence}
                  onChange={(e) => setCardSentence(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#FF4D00] py-3 text-sm font-bold text-white transition hover:bg-[#FF621F]"
            >
              {editingCard ? 'Değişiklikleri Kaydet' : 'Kartı Havuza Ekle'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
