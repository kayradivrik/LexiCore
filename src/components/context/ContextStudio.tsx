import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  FileText,
  Volume2,
  BookmarkPlus,
  Check,
  Loader2,
  Sparkles,
  RefreshCw,
  Eye,
  ArrowRight,
  WifiOff,
  CheckCircle2,
  XCircle,
  Trash2,
  AlertTriangle,
  Database,
  Highlighter,
} from 'lucide-react';
import { addWordCard, db, deleteWordCard, recordPracticeActivity } from '../../db/db';
import type { DictionaryLookupResult, WordCard } from '../../types';
import { lookupWord, playPronunciation } from '../../utils/dictionary';
import { speakText } from '../../utils/speech';
import {
  buildClozeSentence,
  isClozeAnswerCorrect,
  normalizeWord,
  tokenizeText,
  type ParsedSentence,
} from '../../utils/tokenizer';

interface ContextStudioProps {
  isOnline: boolean;
  ttsRate: number;
  ttsVoiceName: string;
}

const SAMPLE_TEXTS = [
  {
    label: 'Teknik Doküman',
    text: `Modern web applications should embrace an offline-first architecture to stay resilient on unstable mobile networks. When latency spikes or a sudden outage occurs, IndexedDB acts as a reliable local cache while background workers mitigate data loss. Developers can troubleshoot synchronization bottlenecks much faster when every payload is cleanly logged.`,
  },
  {
    label: 'Günlük Sohbet',
    text: `I ran into Alex at the coffee shop completely out of the blue this morning. We decided to catch up for twenty minutes and make sure we were on the same page about the weekend hike. He pointed out that the weather forecast looks unpredictable, so we will just play it by ear.`,
  },
  {
    label: 'Dizi Altyazısı',
    text: `1
00:01:12,000 --> 00:01:15,500
Look, we cannot put off this decision any longer.

2
00:01:16,000 --> 00:01:20,000
If we break down the evidence carefully, we will figure out what really happened before dawn.`,
  },
];

interface SelectedWordContext {
  rawWord: string;
  normalized: string;
  sentence: string;
  sentenceId: string;
  startTokenIdx: number;
  endTokenIdx: number;
}

export const ContextStudio: React.FC<ContextStudioProps> = ({
  isOnline,
  ttsRate,
  ttsVoiceName,
}) => {
  const [subMode, setSubMode] = useState<'mining' | 'cloze'>('mining');
  const [phraseMode, setPhraseMode] = useState<boolean>(false);
  const [phraseAnchor, setPhraseAnchor] = useState<{
    sentenceId: string;
    tokenIdx: number;
  } | null>(null);

  const [rawText, setRawText] = useState<string>(SAMPLE_TEXTS[0].text);
  const [selected, setSelected] = useState<SelectedWordContext | null>(null);
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [lookupResult, setLookupResult] = useState<DictionaryLookupResult | null>(null);

  // Editable save form fields
  const [definitionDraft, setDefinitionDraft] = useState('');
  const [translationDraft, setTranslationDraft] = useState('');
  const [phoneticDraft, setPhoneticDraft] = useState('');
  const [partOfSpeechDraft, setPartOfSpeechDraft] = useState('');
  const [targetDeckId, setTargetDeckId] = useState('deck-context-mined');
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  // Cloze exercise state
  const [clozeSource, setClozeSource] = useState<'all' | 'mined'>('all');
  const [clozeIndex, setClozeIndex] = useState(0);
  const [clozeInput, setClozeInput] = useState('');
  const [clozeStatus, setClozeStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [showClozeHint, setShowClozeHint] = useState(false);
  const [clozeScore, setClozeScore] = useState({ correct: 0, attempts: 0 });

  const decks = useLiveQuery(() => db.decks.orderBy('createdAt').toArray(), []) ?? [];
  const allCards = useLiveQuery(() => db.cards.orderBy('createdAt').reverse().toArray(), []) ?? [];

  const savedWordMap = useMemo(() => {
    const map = new Map<string, WordCard>();
    for (const c of allCards) {
      map.set(c.word.trim().toLowerCase(), c);
      map.set(normalizeWord(c.word), c);
    }
    return map;
  }, [allCards]);

  const parsedSentences = useMemo(() => tokenizeText(rawText), [rawText]);

  const minedCards = useMemo(
    () => allCards.filter((c) => c.source === 'context-studio' || c.deckId === 'deck-context-mined'),
    [allCards]
  );

  const clozePool = useMemo(() => {
    const base = clozeSource === 'mined' && minedCards.length > 0 ? minedCards : allCards;
    return base
      .map((card) => ({
        card,
        cloze: buildClozeSentence(card.contextSentence, card.word),
      }))
      .filter((item) => item.cloze.matched);
  }, [allCards, minedCards, clozeSource]);

  const currentClozeItem =
    clozePool.length > 0 ? clozePool[clozeIndex % clozePool.length] : null;

  const duplicateMatch = useMemo(() => {
    if (!selected) return null;
    const hit = savedWordMap.get(selected.normalized);
    if (!hit) return null;
    const deckName = decks.find((d) => d.id === hit.deckId)?.name ?? 'Havuz';
    return { card: hit, deckName };
  }, [selected, savedWordMap, decks]);

  const inspectSelection = async (ctx: SelectedWordContext) => {
    setSelected(ctx);
    setSavedFeedback(null);
    setLoadingLookup(true);
    setLookupResult(null);
    setTranslationDraft('');

    const isMultiWord = ctx.normalized.includes(' ');
    try {
      const result = await lookupWord(ctx.normalized);
      setLookupResult(result);
      setPhoneticDraft(result.phonetic || '');
      setPartOfSpeechDraft(
        result.definitions[0]?.partOfSpeech || (isMultiWord ? 'phrase' : '')
      );
      setDefinitionDraft(
        result.definitions[0]?.definition ||
          (isMultiWord
            ? `Context phrase: "${ctx.normalized}" — kendi tanımınızı veya Türkçe karşılığınızı ekleyin.`
            : isOnline
              ? 'Sözlükte tam eşleşme bulunamadı; kendi tanımınızı yazabilirsiniz.'
              : 'Çevrimdışı modda kayıt — kendi tanımınızı ve Türkçe karşılığınızı ekleyin.')
      );
    } finally {
      setLoadingLookup(false);
    }
  };

  const handleTokenClick = (
    sentence: ParsedSentence,
    tokenIdx: number,
    shiftKey: boolean
  ) => {
    const tok = sentence.tokens[tokenIdx];
    if (!tok || !tok.isWord) return;

    // Multi-word phrase range selection (via Phrase Mode toggle OR Shift+Click)
    const shouldUseRange =
      phraseMode || (shiftKey && selected?.sentenceId === sentence.id);

    if (shouldUseRange) {
      const anchor =
        phraseAnchor && phraseAnchor.sentenceId === sentence.id
          ? phraseAnchor
          : shiftKey && selected?.sentenceId === sentence.id
            ? { sentenceId: sentence.id, tokenIdx: selected.startTokenIdx }
            : null;

      if (!anchor) {
        setPhraseAnchor({ sentenceId: sentence.id, tokenIdx });
        // Also preview single word right away so inspector isn't blank
        void inspectSelection({
          rawWord: tok.raw,
          normalized: tok.normalized,
          sentence: sentence.text,
          sentenceId: sentence.id,
          startTokenIdx: tokenIdx,
          endTokenIdx: tokenIdx,
        });
        return;
      }

      const start = Math.min(anchor.tokenIdx, tokenIdx);
      const end = Math.max(anchor.tokenIdx, tokenIdx);
      const sliceText = sentence.tokens
        .slice(start, end + 1)
        .map((t) => t.raw)
        .join('')
        .replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      setPhraseAnchor(null);
      if (!sliceText) return;

      void inspectSelection({
        rawWord: sliceText,
        normalized: sliceText.toLowerCase(),
        sentence: sentence.text,
        sentenceId: sentence.id,
        startTokenIdx: start,
        endTokenIdx: end,
      });
      return;
    }

    setPhraseAnchor(null);
    void inspectSelection({
      rawWord: tok.raw,
      normalized: tok.normalized,
      sentence: sentence.text,
      sentenceId: sentence.id,
      startTokenIdx: tokenIdx,
      endTokenIdx: tokenIdx,
    });
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      await addWordCard({
        deckId: targetDeckId,
        word: selected.normalized,
        phonetic: phoneticDraft,
        partOfSpeech: partOfSpeechDraft,
        definition: definitionDraft || `Context usage of "${selected.normalized}"`,
        translation: translationDraft || definitionDraft || selected.normalized,
        contextSentence: selected.sentence,
        audioUrl: lookupResult?.audioUrl,
        source: 'context-studio',
      });
      setSavedFeedback(`"${selected.normalized}" bağlam cümlesiyle kaydedildi!`);
    } finally {
      setSaving(false);
    }
  };

  const handleCheckCloze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClozeItem || !clozeInput.trim()) return;
    const ok = isClozeAnswerCorrect(
      clozeInput,
      currentClozeItem.cloze.answer,
      currentClozeItem.card.word
    );
    setClozeStatus(ok ? 'correct' : 'wrong');
    setClozeScore((prev) => ({
      correct: prev.correct + (ok ? 1 : 0),
      attempts: prev.attempts + 1,
    }));
    await recordPracticeActivity({
      type: 'cloze',
      accuracy: ok ? 100 : 0,
      cardId: currentClozeItem.card.id,
    });
  };

  const handleNextCloze = () => {
    setClozeIndex((prev) => prev + 1);
    setClozeInput('');
    setClozeStatus('idle');
    setShowClozeHint(false);
  };

  const handleRevealClozeAnswer = () => {
    if (!currentClozeItem) return;
    setClozeInput(currentClozeItem.cloze.answer);
    setClozeStatus('wrong');
  };

  const handleDeleteMined = async (card: WordCard) => {
    await deleteWordCard(card.id);
  };

  return (
    <div className="animate-fade-in space-y-5">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#FF4D00]">
            Context Studio
          </p>
          <h2 className="mt-0.5 text-xl font-extrabold text-white sm:text-2xl">
            Bağlam Madenciliği & Cloze
          </h2>
        </div>

        <div className="grid grid-cols-2 rounded-xl border border-[#27272A] bg-[#18181B] p-1">
          <button
            type="button"
            onClick={() => setSubMode('mining')}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subMode === 'mining'
                ? 'bg-[#FF4D00] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Metin Madenciliği
          </button>
          <button
            type="button"
            onClick={() => setSubMode('cloze')}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subMode === 'cloze'
                ? 'bg-[#FF4D00] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Cloze Alıştırması
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SUBMODE 1: CONTEXT MINING                                         */}
      {/* ================================================================= */}
      {subMode === 'mining' && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Column: Text Input + Interactive Tokenized Reader */}
          <div className="space-y-4 lg:col-span-7">
            <div className="card-surface rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="context-input" className="text-xs font-semibold text-zinc-300">
                  İngilizce Metin Yapıştır (Makale, Doküman, Altyazı, Şarkı Sözü)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_TEXTS.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() => {
                        setRawText(sample.text);
                        setSelected(null);
                        setPhraseAnchor(null);
                      }}
                      className="rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1 text-[11px] font-medium text-zinc-400 transition hover:border-zinc-600 hover:text-white"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                id="context-input"
                rows={4}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setPhraseAnchor(null);
                }}
                placeholder="Herhangi bir İngilizce paragraf, teknik dokümantasyon veya SRT altyazı yapıştırın..."
                className="mt-3 w-full resize-y rounded-xl border border-[#27272A] bg-[#09090B] p-3 text-sm leading-relaxed text-zinc-200 placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
              />
            </div>

            {/* Interactive Tokenized Text Canvas */}
            <div className="card-surface rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#27272A] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white">Etkileşimli Kelime Ayrıştırıcı</h3>
                  <p className="text-xs text-zinc-400">
                    {phraseMode
                      ? phraseAnchor
                        ? 'Şimdi kalıbın BİTİŞ kelimesine dokunun.'
                        : 'Kalıp Modu: Başlangıç ve bitiş kelimesine dokunarak çoklu ifade seçin.'
                      : 'Tek kelimeye dokunun veya kalıp seçmek için Shift+Tık / Kalıp Modu kullanın.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPhraseMode((v) => !v);
                    setPhraseAnchor(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    phraseMode
                      ? 'border-[#FF4D00] bg-[#FF4D00]/20 text-[#FF4D00]'
                      : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:text-white'
                  }`}
                >
                  <Highlighter className="h-3.5 w-3.5" />
                  {phraseMode ? 'Kalıp Seçimi Açık' : 'Çoklu Kelime Seç'}
                </button>
              </div>

              {parsedSentences.length === 0 ? (
                <p className="py-8 text-center text-sm text-zinc-500">
                  Ayrıştırmak için yukarıya İngilizce metin girin.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {parsedSentences.map((sentence) => (
                    <div
                      key={sentence.id}
                      className={`group rounded-xl border p-3 transition ${
                        selected?.sentenceId === sentence.id
                          ? 'border-[#FF4D00]/45 bg-[#FF4D00]/5'
                          : 'border-[#27272A]/60 bg-[#09090B]/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm leading-7 text-zinc-200 sm:text-[15px]">
                          {sentence.tokens.map((tok, tIdx) => {
                            if (!tok.isWord) {
                              const inSelectedRange =
                                selected?.sentenceId === sentence.id &&
                                tIdx > selected.startTokenIdx &&
                                tIdx < selected.endTokenIdx;
                              return (
                                <span
                                  key={tok.id}
                                  className={inSelectedRange ? 'bg-[#FF4D00]/40' : undefined}
                                >
                                  {tok.raw}
                                </span>
                              );
                            }

                            const isSaved = savedWordMap.has(tok.normalized);
                            const isAnchor =
                              phraseAnchor?.sentenceId === sentence.id &&
                              phraseAnchor.tokenIdx === tIdx;
                            const isInSelected =
                              selected?.sentenceId === sentence.id &&
                              tIdx >= selected.startTokenIdx &&
                              tIdx <= selected.endTokenIdx;

                            return (
                              <button
                                key={tok.id}
                                type="button"
                                onClick={(e) => handleTokenClick(sentence, tIdx, e.shiftKey)}
                                className={`inline rounded px-0.5 transition ${
                                  isAnchor
                                    ? 'bg-amber-500 font-bold text-[#09090B]'
                                    : isInSelected
                                      ? 'bg-[#FF4D00] font-semibold text-white'
                                      : isSaved
                                        ? 'bg-emerald-500/15 text-emerald-300 underline decoration-emerald-500/50 underline-offset-4 hover:bg-emerald-500/25'
                                        : 'hover:bg-[#FF4D00]/20 hover:text-white'
                                }`}
                              >
                                {tok.raw}
                              </button>
                            );
                          })}
                        </p>
                        <button
                          type="button"
                          title="Cümleyi sesli dinle"
                          onClick={() =>
                            speakText(sentence.text, { rate: ttsRate, voiceName: ttsVoiceName })
                          }
                          className="shrink-0 rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-[#FF4D00]"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded bg-emerald-500/40" />
                  Havuzda kayıtlı
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded bg-[#FF4D00]" />
                  Seçili kelime / kalıp
                </span>
                <span className="font-mono text-[10px] text-zinc-600">
                  {parsedSentences.length} cümle
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Dictionary Inspector & Save to IndexedDB */}
          <div className="space-y-4 lg:col-span-5">
            <div className="card-surface sticky top-20 rounded-2xl p-4 sm:p-5">
              {!selected ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#09090B] text-zinc-500 ring-1 ring-[#27272A]">
                    <BookmarkPlus className="h-6 w-6" />
                  </div>
                  <h4 className="mt-4 text-sm font-bold text-zinc-200">
                    Kelime veya Kalıp Seçin
                  </h4>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-500">
                    Soldaki metinden bir kelimeye (veya Kalıp Modu ile yan yana kelimelere)
                    dokunduğunuzda sözlük tanımı, fonetik ve telaffuz anında hazırlanır.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSaveCard} className="space-y-4">
                  {/* Word Header + Audio */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-2xl font-extrabold tracking-tight text-white">
                          {selected.normalized}
                        </h3>
                        {partOfSpeechDraft && (
                          <span className="rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                            {partOfSpeechDraft}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-[#FF4D00]">
                        {phoneticDraft || (loadingLookup ? 'Sorgulanıyor...' : 'Fonetik yok')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        playPronunciation(
                          selected.normalized,
                          lookupResult?.audioUrl,
                          ttsRate,
                          ttsVoiceName
                        )
                      }
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF4D00]/15 text-[#FF4D00] ring-1 ring-[#FF4D00]/35 transition hover:bg-[#FF4D00] hover:text-white"
                      title="Telaffuzu dinle"
                    >
                      <Volume2 className="h-5 w-5" />
                    </button>
                  </div>

                  {/* Duplicate Word Warning */}
                  {duplicateMatch && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <div>
                        <strong className="text-amber-100">Bu ifade havuzunda zaten var</strong> (
                        {duplicateMatch.deckName}: “{duplicateMatch.card.translation}”). Farklı bir
                        bağlam için istersen yine de kaydedebilirsin.
                      </div>
                    </div>
                  )}

                  {/* Loading / Local Cache / Offline Fallback Badges */}
                  {loadingLookup && (
                    <div className="flex items-center gap-2 rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2.5 text-xs text-zinc-400">
                      <Loader2 className="h-4 w-4 animate-spin text-[#FF4D00]" />
                      <span>dictionaryapi.dev üzerinden anlam ve ses aranıyor...</span>
                    </div>
                  )}

                  {!loadingLookup && lookupResult?.source === 'indexeddb-cache' && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-300">
                      <Database className="h-3.5 w-3.5 shrink-0" />
                      <span>Kalıcı yerel IndexedDB sözlük önbelleğinden anında yüklendi.</span>
                    </div>
                  )}

                  {!loadingLookup && lookupResult?.source === 'offline-lexicon' && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-300">
                      <Database className="h-3.5 w-3.5 shrink-0" />
                      <span>Yerleşik 45.000+ çevrimdışı İngilizce sözlükten anında yüklendi.</span>
                    </div>
                  )}

                  {!loadingLookup && lookupResult?.source === 'offline-fallback' && (
                    <div className="flex items-start gap-2 rounded-xl border border-zinc-700 bg-[#09090B] px-3 py-2.5 text-xs text-zinc-400">
                      <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <span>
                        {isOnline
                          ? 'Sözlük API’sinde bu ifade bulunamadı. Web Speech TTS ile dinleyip kendi tanımınızla kaydedebilirsiniz.'
                          : 'Çevrimdışı moddasınız: Telaffuz için cihaz içi Web Speech API aktiftir. Anlamı yazıp kaydedebilirsiniz.'}
                      </span>
                    </div>
                  )}

                  {/* Quick-pick definitions from API */}
                  {!loadingLookup && lookupResult && lookupResult.definitions.length > 1 && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-zinc-400">
                        Sözlük Tanımları (seçmek için dokun):
                      </span>
                      <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1">
                        {lookupResult.definitions.map((d, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              setDefinitionDraft(d.definition);
                              setPartOfSpeechDraft(d.partOfSpeech);
                            }}
                            className={`w-full rounded-lg border p-2 text-left text-xs transition ${
                              definitionDraft === d.definition
                                ? 'border-[#FF4D00]/50 bg-[#FF4D00]/10 text-white'
                                : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:border-zinc-600'
                            }`}
                          >
                            <span className="mr-1.5 font-mono text-[10px] text-[#FF4D00]">
                              [{d.partOfSpeech}]
                            </span>
                            {d.definition}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Context Sentence Preview */}
                  <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-3">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      Orijinal Bağlam Cümlesi
                    </span>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-200">
                      “{selected.sentence}”
                    </p>
                  </div>

                  {/* Editable Fields */}
                  <div className="space-y-3">
                    <div>
                      <label className="text-[11px] font-medium text-zinc-400">
                        İngilizce Tanım
                      </label>
                      <textarea
                        rows={2}
                        value={definitionDraft}
                        onChange={(e) => setDefinitionDraft(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-zinc-100 focus:border-[#FF4D00] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-zinc-400">
                        Türkçe Karşılık / Kişisel Not
                      </label>
                      <input
                        type="text"
                        value={translationDraft}
                        onChange={(e) => setTranslationDraft(e.target.value)}
                        placeholder="Örn: dayanıklı, akışına bırakmak..."
                        className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-medium text-zinc-400">Hedef Deste</label>
                      <select
                        value={targetDeckId}
                        onChange={(e) => setTargetDeckId(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#27272A] bg-[#09090B] px-3 py-2 text-xs text-zinc-100 focus:border-[#FF4D00] focus:outline-none"
                      >
                        {decks.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {savedFeedback && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300">
                      <Check className="h-4 w-4 shrink-0" />
                      <span>{savedFeedback}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={saving}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF4D00] py-3 text-sm font-bold text-white transition hover:bg-[#FF621F] active:scale-[0.98] disabled:opacity-50"
                  >
                    <BookmarkPlus className="h-4 w-4" />
                    {saving ? 'Kaydediliyor...' : 'Bağlam Cümlesiyle Kaydet'}
                  </button>
                </form>
              )}
            </div>

            {/* Recently Mined Cards List */}
            {minedCards.length > 0 && (
              <div className="card-surface rounded-2xl p-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Madencilikle Eklediklerin ({minedCards.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setClozeSource('mined');
                      setClozeIndex(0);
                      setSubMode('cloze');
                    }}
                    className="text-xs font-semibold text-[#FF4D00] hover:underline"
                  >
                    Cloze Çalış →
                  </button>
                </div>
                <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
                  {minedCards.slice(0, 8).map((card) => (
                    <div
                      key={card.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-[#27272A] bg-[#09090B] p-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">{card.word}</span>
                          {card.translation && (
                            <span className="truncate text-[11px] text-zinc-400">
                              — {card.translation}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-zinc-500">
                          {card.contextSentence}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteMined(card)}
                        className="rounded-lg p-1 text-zinc-600 transition hover:bg-zinc-800 hover:text-rose-400"
                        title="Kartı sil"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUBMODE 2: AUTOMATIC CLOZE EXERCISE GENERATOR                     */}
      {/* ================================================================= */}
      {subMode === 'cloze' && (
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setClozeSource('all');
                  setClozeIndex(0);
                  setClozeInput('');
                  setClozeStatus('idle');
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  clozeSource === 'all'
                    ? 'bg-[#FF4D00]/20 text-[#FF4D00] ring-1 ring-[#FF4D00]/40'
                    : 'bg-[#18181B] text-zinc-400 ring-1 ring-[#27272A]'
                }`}
              >
                Tüm Bağlam Cümleleri ({allCards.length})
              </button>
              <button
                type="button"
                disabled={minedCards.length === 0}
                onClick={() => {
                  setClozeSource('mined');
                  setClozeIndex(0);
                  setClozeInput('');
                  setClozeStatus('idle');
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                  clozeSource === 'mined'
                    ? 'bg-[#FF4D00]/20 text-[#FF4D00] ring-1 ring-[#FF4D00]/40'
                    : 'bg-[#18181B] text-zinc-400 ring-1 ring-[#27272A]'
                }`}
              >
                Sadece Madencilik ({minedCards.length})
              </button>
            </div>

            <div className="font-mono text-xs text-zinc-400">
              Skor: <span className="font-bold text-emerald-400">{clozeScore.correct}</span> /{' '}
              {clozeScore.attempts}
            </div>
          </div>

          {!currentClozeItem ? (
            <div className="card-surface rounded-2xl p-8 text-center">
              <p className="text-sm text-zinc-400">
                Boşluk doldurma üretebilmek için en az bir bağlam cümleli kart gereklidir.
              </p>
            </div>
          ) : (
            <div className="card-surface rounded-2xl p-5 sm:p-7">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-zinc-500">
                  Soru {(clozeIndex % clozePool.length) + 1} / {clozePool.length} · Günlük seriye
                  eklenir
                </span>
                <button
                  type="button"
                  onClick={() =>
                    speakText(currentClozeItem.card.contextSentence, {
                      rate: ttsRate,
                      voiceName: ttsVoiceName,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#09090B] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-[#FF4D00] hover:text-white"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#FF4D00]" />
                  Cümleyi Dinle
                </button>
              </div>

              {/* Cloze Sentence Display */}
              <div className="mt-6 rounded-2xl border border-[#27272A] bg-[#09090B] p-5">
                <p className="text-lg font-medium leading-relaxed text-zinc-100 sm:text-xl">
                  {currentClozeItem.cloze.before}
                  <span
                    className={`mx-1 inline-block rounded-lg border-b-2 px-2.5 py-0.5 font-mono text-base font-bold ${
                      clozeStatus === 'correct'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                        : clozeStatus === 'wrong'
                          ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                          : 'border-[#FF4D00] bg-[#FF4D00]/15 text-[#FF4D00]'
                    }`}
                  >
                    {clozeStatus === 'idle'
                      ? showClozeHint
                        ? `${currentClozeItem.cloze.answer.slice(0, 2)}${'_'.repeat(
                            Math.max(2, currentClozeItem.cloze.answer.length - 2)
                          )}`
                        : '______'
                      : currentClozeItem.cloze.answer}
                  </span>
                  {currentClozeItem.cloze.after}
                </p>

                {/* Semantic Clue */}
                <div className="mt-4 border-t border-[#27272A]/70 pt-3 text-xs text-zinc-400">
                  <span className="font-semibold text-zinc-300">İpucu (Anlam):</span>{' '}
                  {currentClozeItem.card.translation || currentClozeItem.card.definition}
                  {currentClozeItem.card.definition &&
                    currentClozeItem.card.translation !== currentClozeItem.card.definition && (
                      <p className="mt-1 text-zinc-500">{currentClozeItem.card.definition}</p>
                    )}
                </div>
              </div>

              {/* Answer Input Form */}
              <form onSubmit={handleCheckCloze} className="mt-5 space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={clozeInput}
                    onChange={(e) => {
                      setClozeInput(e.target.value);
                      if (clozeStatus !== 'idle') setClozeStatus('idle');
                    }}
                    placeholder="Boşluğa gelecek İngilizce kelime/kalıbı yaz..."
                    className="flex-1 rounded-xl border border-[#27272A] bg-[#09090B] px-4 py-3 font-mono text-sm text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#FF4D00] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#FF621F] active:scale-[0.98]"
                  >
                    Kontrol Et
                  </button>
                </div>

                {clozeStatus === 'correct' && (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <CheckCircle2 className="h-4 w-4" />
                      Harika! Doğru yanıt: “{currentClozeItem.cloze.answer}”
                    </span>
                    <button
                      type="button"
                      onClick={handleNextCloze}
                      className="inline-flex items-center gap-1 font-bold text-white hover:underline"
                    >
                      Sonraki <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {clozeStatus === 'wrong' && (
                  <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                    <span className="inline-flex items-center gap-2">
                      <XCircle className="h-4 w-4 shrink-0" />
                      Doğru ifade:{' '}
                      <strong className="font-mono text-white">
                        {currentClozeItem.cloze.answer}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={handleNextCloze}
                      className="inline-flex items-center gap-1 font-bold text-white hover:underline"
                    >
                      Geç <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowClozeHint((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#09090B] px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:text-white"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Harf İpucu
                    </button>
                    <button
                      type="button"
                      onClick={handleRevealClozeAnswer}
                      className="rounded-lg border border-[#27272A] bg-[#09090B] px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:text-white"
                    >
                      Cevabı Göster
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleNextCloze}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Sonraki Cümle
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
