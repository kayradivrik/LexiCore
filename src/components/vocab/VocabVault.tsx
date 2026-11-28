import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import gsap from 'gsap';
import { Swiper, SwiperSlide } from 'swiper/react';
import { EffectCards, FreeMode, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/effect-cards';
import 'swiper/css/free-mode';
import 'swiper/css/pagination';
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
  Play,
  LayoutGrid,
  GalleryHorizontalEnd,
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
  { id: 'mastered', label: 'Uzman (7g+)' },
] as const;

export const VocabVault: React.FC<VocabVaultProps> = ({
  ttsRate,
  ttsVoiceName,
  onStartDeckReview,
}) => {
  const [vaultTab, setVaultTab] = useState<'lexicon' | 'my-cards'>('my-cards');
  const [cardViewMode, setCardViewMode] = useState<'list' | 'swipe'>('list');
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

  // Card Form
  const [cardWord, setCardWord] = useState('');
  const [cardPhonetic, setCardPhonetic] = useState('');
  const [cardPos, setCardPos] = useState('');
  const [cardTranslation, setCardTranslation] = useState('');
  const [cardDefinition, setCardDefinition] = useState('');
  const [cardSentence, setCardSentence] = useState('');
  const [cardDeckId, setCardDeckId] = useState('deck-context-mined');

  const cardsContainerRef = useRef<HTMLDivElement | null>(null);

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

  // GSAP stagger reveal for My Cards grid
  useEffect(() => {
    if (vaultTab !== 'my-cards' || cardViewMode !== 'list' || !cardsContainerRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.vault-card-item',
        { opacity: 0, y: 14 },
        {
          opacity: 1,
          y: 0,
          duration: 0.32,
          stagger: 0.025,
          ease: 'power3.out',
          clearProps: 'transform',
        }
      );
    }, cardsContainerRef);
    return () => ctx.revert();
  }, [vaultTab, cardViewMode, deckFilter, stateFilter, search]);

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
    setVaultTab('my-cards');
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
    <div className="animate-fade-in space-y-4">
      {/* Compact Premium Mobile Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#FF4D00]">
            Vocab Vault • 45k
          </p>
          <h2 className="truncate text-lg font-extrabold text-white sm:text-2xl">
            Kelime Havuzu
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowNewDeckModal(true)}
            title="Yeni Deste"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#27272A] bg-[#18181B] px-2.5 py-2 text-xs font-bold text-zinc-200 transition hover:border-zinc-500 hover:text-white active:scale-95 sm:px-3.5"
          >
            <FolderPlus className="h-4 w-4 text-[#FF4D00]" />
            <span className="hidden min-[390px]:inline">Deste</span>
          </button>
          <button
            type="button"
            onClick={openNewCardModal}
            className="inline-flex items-center gap-1 rounded-xl bg-[#FF4D00] px-3 py-2 text-xs font-bold text-white shadow-lg shadow-[#FF4D00]/20 transition hover:bg-[#FF621F] active:scale-95 sm:px-3.5"
          >
            <Plus className="h-4 w-4" />
            <span>Kart</span>
          </button>
        </div>
      </div>

      {/* Crisp 1-Line Segmented Switcher (320px safe!) */}
      <div className="grid grid-cols-2 rounded-2xl border border-[#27272A] bg-[#18181B] p-1">
        <button
          type="button"
          onClick={() => setVaultTab('my-cards')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition ${
            vaultTab === 'my-cards'
              ? 'bg-[#FF4D00] text-white shadow-md'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <BookMarked className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Kartlarım ({cards.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setVaultTab('lexicon')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition ${
            vaultTab === 'lexicon'
              ? 'bg-[#FF4D00] text-white shadow-md'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Globe2 className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">45.000 Sözlük</span>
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
          {/* Premium Swiper Deck Cards Carousel */}
          <div className="overflow-hidden">
            <Swiper
              modules={[FreeMode]}
              freeMode
              slidesPerView="auto"
              spaceBetween={10}
              className="w-full py-0.5"
            >
              <SwiperSlide className="!w-[148px] sm:!w-[172px]">
                <button
                  type="button"
                  onClick={() => setDeckFilter('all')}
                  className={`flex h-full w-full flex-col justify-between rounded-2xl border p-3 text-left transition ${
                    deckFilter === 'all'
                      ? 'border-[#FF4D00] bg-gradient-to-br from-[#FF4D00]/20 to-[#18181B] text-white'
                      : 'border-[#27272A] bg-[#18181B]/90 text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Layers className="h-4 w-4 text-[#FF4D00]" />
                    <span className="rounded-md bg-black/40 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                      {cards.length}
                    </span>
                  </div>
                  <div className="mt-3">
                    <div className="truncate text-xs font-extrabold">Tüm Desteler</div>
                    <div className="text-[10px] text-zinc-400">{decks.length} aktif deste</div>
                  </div>
                </button>
              </SwiperSlide>

              {decks.map((d) => {
                const deckCards = cards.filter((c) => c.deckId === d.id);
                const learned = deckCards.filter((c) => c.repetition >= 1).length;
                const pct = deckCards.length > 0 ? Math.round((learned / deckCards.length) * 100) : 0;
                const active = deckFilter === d.id;

                return (
                  <SwiperSlide key={d.id} className="!w-[168px] sm:!w-[196px]">
                    <div
                      className={`relative flex h-full flex-col justify-between rounded-2xl border p-3 transition ${
                        active
                          ? 'border-[#FF4D00] bg-[#18181B] text-white ring-1 ring-[#FF4D00]/40'
                          : 'border-[#27272A] bg-[#18181B]/90 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setDeckFilter(d.id)}
                        className="w-full text-left"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: d.color, boxShadow: `0 0 10px ${d.color}88` }}
                          />
                          <span className="font-mono text-[10px] font-bold text-zinc-400">
                            {deckCards.length} kart
                          </span>
                        </div>
                        <div className="mt-2.5 truncate text-xs font-extrabold text-white">
                          {d.name}
                        </div>
                        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#09090B]">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: d.color }}
                          />
                        </div>
                      </button>

                      <div className="mt-2 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => onStartDeckReview(d.id)}
                          className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#FF4D00] hover:underline"
                        >
                          <Play className="h-2.5 w-2.5 fill-current" />
                          Çalış
                        </button>
                        {!d.isSystem && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteCustomDeck(d.id, d.name)}
                            className="rounded p-0.5 text-zinc-500 hover:text-rose-400"
                            title="Desteyi sil"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </SwiperSlide>
                );
              })}
            </Swiper>
          </div>

          {/* Compact Search + Swiper State Pills */}
          <div className="card-surface space-y-2.5 rounded-2xl p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Kelime, anlam veya örnek cümle ara..."
                className="w-full rounded-xl border border-[#27272A] bg-[#09090B] py-2 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#FF4D00] focus:outline-none"
              />
            </div>

            <div className="overflow-hidden">
              <Swiper modules={[FreeMode]} freeMode slidesPerView="auto" spaceBetween={6}>
                {STATE_FILTER_OPTIONS.map((opt) => (
                  <SwiperSlide key={opt.id} className="!w-auto">
                    <button
                      type="button"
                      onClick={() => setStateFilter(opt.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        stateFilter === opt.id
                          ? 'bg-[#FF4D00] text-white'
                          : 'border border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  </SwiperSlide>
                ))}
              </Swiper>
            </div>
          </div>

          {/* Count + View Mode Switch (List vs 3D Swiper Flashcard Stack) */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="font-mono text-xs text-zinc-400">
              <strong className="text-white">{filteredCards.length}</strong> kart
            </span>

            <div className="inline-flex rounded-xl border border-[#27272A] bg-[#18181B] p-0.5">
              <button
                type="button"
                onClick={() => setCardViewMode('list')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  cardViewMode === 'list' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Liste
              </button>
              <button
                type="button"
                onClick={() => setCardViewMode('swipe')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  cardViewMode === 'swipe' ? 'bg-[#FF4D00] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <GalleryHorizontalEnd className="h-3.5 w-3.5" />
                3D Kartlar
              </button>
            </div>
          </div>

          {/* Cards View */}
          {filteredCards.length === 0 ? (
            <div className="card-surface rounded-3xl p-10 text-center">
              <BookMarked className="mx-auto h-8 w-8 text-zinc-600" />
              <p className="mt-3 text-sm font-semibold text-zinc-300">Eşleşen kart bulunamadı</p>
              <p className="mt-1 text-xs text-zinc-500">
                Filtreyi temizleyin veya 45.000 sözlükten yeni kart ekleyin.
              </p>
            </div>
          ) : cardViewMode === 'swipe' ? (
            /* 3D Swiper Cards Stack for My Cards */
            <div className="overflow-hidden py-4">
              <p className="mb-3 text-center font-mono text-[11px] text-zinc-500">
                Kartları kaydırarak hızlıca gözden geçir
              </p>
              <Swiper
                modules={[EffectCards, Pagination]}
                effect="cards"
                grabCursor
                cardsEffect={{ perSlideOffset: 8, perSlideRotate: 2, slideShadows: true }}
                pagination={{ clickable: true, dynamicBullets: true }}
                className="lexicore-swiper lexicore-cards-swiper"
              >
                {filteredCards.slice(0, 30).map((card) => {
                  const deck = deckMap.get(card.deckId);
                  return (
                    <SwiperSlide key={card.id}>
                      <div className="card-surface flex min-h-[290px] flex-col justify-between rounded-3xl border border-white/10 bg-[#141418] p-5 shadow-2xl">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#09090B] px-2 py-1 text-[10px] font-semibold text-zinc-300">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: deck?.color || '#FF4D00' }}
                              />
                              <span className="max-w-[140px] truncate">{deck?.name || 'Deste'}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                playPronunciation(card.word, card.audioUrl, ttsRate, ttsVoiceName)
                              }
                              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#27272A] bg-[#09090B] text-[#FF4D00]"
                            >
                              <Volume2 className="h-4 w-4" />
                            </button>
                          </div>

                          <h3 className="mt-4 break-words text-2xl font-extrabold text-white">
                            {card.word}
                          </h3>
                          {card.phonetic && (
                            <p className="mt-0.5 font-mono text-xs text-[#FF4D00]">{card.phonetic}</p>
                          )}
                          <p className="mt-2 text-sm font-semibold text-zinc-200">
                            {card.translation}
                          </p>
                          <p className="mt-3 rounded-xl border border-[#27272A] bg-[#09090B] p-3 text-xs leading-relaxed text-zinc-300">
                            “{card.contextSentence}”
                          </p>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-[#27272A]/70 pt-2.5 font-mono text-[10px] text-zinc-500">
                          <span>
                            EF {card.easeFactor.toFixed(2)} · Rep {card.repetition}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditCardModal(card)}
                            className="font-sans text-xs font-bold text-[#FF4D00] hover:underline"
                          >
                            Düzenle
                          </button>
                        </div>
                      </div>
                    </SwiperSlide>
                  );
                })}
              </Swiper>
            </div>
          ) : (
            /* Clean Mobile-Spacious Cards Grid with Bottom Action Bar */
            <div ref={cardsContainerRef} className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {filteredCards.map((card) => {
                const deck = deckMap.get(card.deckId);
                return (
                  <article
                    key={card.id}
                    className="vault-card-item card-surface card-interactive flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-3.5 sm:p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="break-words text-base font-extrabold text-white">
                              {card.word}
                            </h3>
                            {card.phonetic && (
                              <span className="font-mono text-[11px] text-[#FF4D00]">
                                {card.phonetic}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs font-semibold text-zinc-300">
                            {card.translation}
                          </p>
                        </div>

                        <button
                          type="button"
                          title="Dinle"
                          onClick={() =>
                            playPronunciation(card.word, card.audioUrl, ttsRate, ttsVoiceName)
                          }
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#27272A] bg-[#09090B] text-zinc-300 transition hover:border-[#FF4D00] hover:text-[#FF4D00]"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p className="mt-2.5 rounded-xl border border-[#27272A]/80 bg-[#09090B] p-2.5 text-xs leading-relaxed text-zinc-300">
                        “{card.contextSentence}”
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#27272A]/60 pt-2.5">
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[10px] text-zinc-500">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: deck?.color || '#71717A' }}
                        />
                        <span className="truncate">{deck?.name || 'Deste'}</span>
                        <span className="shrink-0 opacity-70">
                          · {card.interval >= 1 ? `${Math.round(card.interval)}g` : 'Yeni'}
                        </span>
                      </span>

                      <div className="flex shrink-0 items-center gap-1">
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
                          title="SM-2 sıfırla"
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
                  placeholder="Örn: IELTS Akademik, Sistem Tasarımı..."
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
                <label className="text-[11px] font-semibold text-zinc-400">Kelime / Kalıp *</label>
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
                <label className="text-[11px] font-semibold text-zinc-400">Türkçe Karşılık</label>
                <input
                  type="text"
                  value={cardTranslation}
                  onChange={(e) => setCardTranslation(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-zinc-400">İngilizce Tanım</label>
                <textarea
                  rows={2}
                  value={cardDefinition}
                  onChange={(e) => setCardDefinition(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-zinc-400">Bağlam Cümlesi *</label>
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
