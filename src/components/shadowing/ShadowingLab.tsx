import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Volume2,
  Square,
  Mic,
  MicOff,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  Edit3,
  Radio,
  Play,
  BookmarkCheck,
} from 'lucide-react';
import { db, recordPracticeActivity } from '../../db/db';
import {
  comparePronunciation,
  createSpeechRecognition,
  getSpeechErrorMessageTr,
  isSpeechRecognitionSupported,
  isTTSSupported,
  speakText,
  stopSpeaking,
  type BrowserSpeechRecognition,
} from '../../utils/speech';

interface ShadowingLabProps {
  defaultRate: number;
  voiceName: string;
}

const SPEED_OPTIONS = [0.75, 1.0, 1.25] as const;

export const ShadowingLab: React.FC<ShadowingLabProps> = ({ defaultRate, voiceName }) => {
  const [sourceMode, setSourceMode] = useState<'decks' | 'custom'>('decks');
  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');
  const [cardIndex, setCardIndex] = useState<number>(0);
  const [customSentence, setCustomSentence] = useState<string>(
    'An offline-first architecture makes the mobile app resilient even inside subway tunnels.'
  );

  const [speed, setSpeed] = useState<number>(
    SPEED_OPTIONS.includes(defaultRate as 0.75 | 1 | 1.25) ? defaultRate : 1.0
  );
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Speech Recognition (STT) state
  const sttSupported = useMemo(() => isSpeechRecognitionSupported(), []);
  const ttsSupported = useMemo(() => isTTSSupported(), []);
  const recorderSupported = useMemo(
    () =>
      typeof window !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined',
    []
  );

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const finalTranscriptRef = useRef<string>('');

  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [sttError, setSttError] = useState<string | null>(null);
  const [scoreSaved, setScoreSaved] = useState(false);

  // Self-recording playback (MediaRecorder — 100% local Blob, zero server)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);

  const decks = useLiveQuery(() => db.decks.orderBy('createdAt').toArray(), []) ?? [];
  const allCards = useLiveQuery(() => db.cards.toArray(), []) ?? [];
  const shadowingLogs =
    useLiveQuery(
      () => db.practiceLogs.where('type').equals('shadowing').toArray(),
      []
    ) ?? [];

  const avgAccuracy = useMemo(() => {
    if (shadowingLogs.length === 0) return null;
    const sum = shadowingLogs.reduce((acc, l) => acc + l.accuracy, 0);
    return Math.round(sum / shadowingLogs.length);
  }, [shadowingLogs]);

  const filteredCards = useMemo(() => {
    if (selectedDeckId === 'all') return allCards;
    return allCards.filter((c) => c.deckId === selectedDeckId);
  }, [allCards, selectedDeckId]);

  const currentCard =
    filteredCards.length > 0
      ? filteredCards[
          ((cardIndex % filteredCards.length) + filteredCards.length) % filteredCards.length
        ]
      : null;

  const targetSentence =
    sourceMode === 'custom'
      ? customSentence.trim()
      : currentCard?.contextSentence ?? '';

  const cleanupRecordingUrl = (url: string | null) => {
    if (url) URL.revokeObjectURL(url);
  };

  const stopMediaRecorder = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecordingAudio(false);
  };

  useEffect(() => {
    return () => {
      stopSpeaking();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      stopMediaRecorder();
      cleanupRecordingUrl(recordedAudioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  const resetAttempt = () => {
    stopListening();
    stopMediaRecorder();
    finalTranscriptRef.current = '';
    setTranscript('');
    setSttError(null);
    setRecordError(null);
    setScoreSaved(false);
    setRecordedAudioUrl((prev) => {
      cleanupRecordingUrl(prev);
      return null;
    });
  };

  const handleSpeak = () => {
    if (!targetSentence) return;
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    stopListening();
    speakText(targetSentence, {
      rate: speed,
      voiceName,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const handleToggleMic = () => {
    if (!sttSupported) return;
    if (isListening) {
      stopListening();
      return;
    }

    stopSpeaking();
    stopMediaRecorder();
    setIsSpeaking(false);
    setSttError(null);
    setScoreSaved(false);
    finalTranscriptRef.current = '';
    setTranscript('');

    const recognition = createSpeechRecognition('en-US');
    if (!recognition) {
      setSttError('Tarayıcınız Web Speech Recognition API desteklemiyor.');
      return;
    }

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const piece = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalTranscriptRef.current = `${finalTranscriptRef.current} ${piece}`.trim();
        } else {
          interim = `${interim} ${piece}`.trim();
        }
      }
      const combined = `${finalTranscriptRef.current} ${interim}`.trim();
      setTranscript(combined);
    };

    recognition.onerror = (event) => {
      if (event.error !== 'aborted') {
        setSttError(getSpeechErrorMessageTr(event.error));
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setSttError('Mikrofon dinleme başlatılamadı. Lütfen tekrar deneyin.');
      setIsListening(false);
    }
  };

  const handleToggleSelfRecord = async () => {
    if (!recorderSupported) return;
    if (isRecordingAudio) {
      stopMediaRecorder();
      return;
    }

    stopListening();
    stopSpeaking();
    setIsSpeaking(false);
    setRecordError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedAudioUrl((prev) => {
          cleanupRecordingUrl(prev);
          return url;
        });
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        setIsRecordingAudio(false);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingAudio(true);
    } catch {
      setRecordError('Ses kaydı için mikrofon izni alınamadı.');
      setIsRecordingAudio(false);
    }
  };

  const comparison = useMemo(() => {
    if (!targetSentence || !transcript.trim()) return null;
    return comparePronunciation(targetSentence, transcript);
  }, [targetSentence, transcript]);

  const handleSaveScore = async () => {
    if (!comparison || scoreSaved) return;
    await recordPracticeActivity({
      type: 'shadowing',
      accuracy: comparison.accuracy,
      cardId: sourceMode === 'decks' ? currentCard?.id : undefined,
    });
    setScoreSaved(true);
  };

  const navigateCard = (delta: number) => {
    resetAttempt();
    stopSpeaking();
    setIsSpeaking(false);
    setCardIndex((prev) => prev + delta);
  };

  const pickRandomCard = () => {
    if (filteredCards.length <= 1) return;
    resetAttempt();
    stopSpeaking();
    setIsSpeaking(false);
    setCardIndex(Math.floor(Math.random() * filteredCards.length));
  };

  return (
    <div className="animate-fade-in mx-auto max-w-3xl space-y-5">
      {/* Header & Source Toggle */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#FF4D00]">
            Shadowing Lab
          </p>
          <h2 className="mt-0.5 text-xl font-extrabold text-white sm:text-2xl">
            Gölgeleme & Telaffuz Laboratuvarı
          </h2>
          {avgAccuracy !== null && (
            <p className="mt-0.5 font-mono text-[11px] text-emerald-400">
              Kayıtlı {shadowingLogs.length} oturum · Ortalama Doğruluk: %{avgAccuracy}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 rounded-xl border border-[#27272A] bg-[#18181B] p-1">
          <button
            type="button"
            onClick={() => {
              setSourceMode('decks');
              resetAttempt();
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              sourceMode === 'decks'
                ? 'bg-[#FF4D00] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Deste Cümleleri
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceMode('custom');
              resetAttempt();
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              sourceMode === 'custom'
                ? 'bg-[#FF4D00] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" />
            Özel Cümle
          </button>
        </div>
      </div>

      {/* Browser SpeechRecognition Unsupported Notice */}
      {!sttSupported && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <p className="font-bold text-amber-100">
              Tarayıcınız Ses Tanıma (SpeechRecognition) Desteklemiyor
            </p>
            <p className="mt-1 text-amber-200/85">
              Mikrofon ile anlık kelime karşılaştırma özelliği Chrome, Edge, Samsung Internet ve
              Safari (iOS/macOS) tarayıcılarında çalışır. Yine de sesli okuma (TTS) ve kendi sesini
              kaydetme özellikleriyle gölgeleme çalışmaya devam edebilirsiniz.
            </p>
          </div>
        </div>
      )}

      {/* Deck Filter */}
      {sourceMode === 'decks' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <select
            value={selectedDeckId}
            onChange={(e) => {
              setSelectedDeckId(e.target.value);
              setCardIndex(0);
              resetAttempt();
            }}
            className="rounded-xl border border-[#27272A] bg-[#18181B] px-3 py-2 text-xs font-medium text-zinc-200 focus:border-[#FF4D00] focus:outline-none"
          >
            <option value="all">Tüm Desteler ({allCards.length} cümle)</option>
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigateCard(-1)}
              className="rounded-xl border border-[#27272A] bg-[#18181B] p-2 text-zinc-300 transition hover:border-zinc-600 hover:text-white"
              title="Önceki cümle"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[64px] text-center font-mono text-xs text-zinc-400">
              {filteredCards.length > 0
                ? `${(((cardIndex % filteredCards.length) + filteredCards.length) % filteredCards.length) + 1}/${filteredCards.length}`
                : '0/0'}
            </span>
            <button
              type="button"
              onClick={() => navigateCard(1)}
              className="rounded-xl border border-[#27272A] bg-[#18181B] p-2 text-zinc-300 transition hover:border-zinc-600 hover:text-white"
              title="Sonraki cümle"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={pickRandomCard}
              className="rounded-xl border border-[#27272A] bg-[#18181B] p-2 text-zinc-300 transition hover:border-[#FF4D00] hover:text-[#FF4D00]"
              title="Rastgele cümle"
            >
              <Shuffle className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Custom Sentence Editor */}
      {sourceMode === 'custom' && (
        <div className="card-surface rounded-2xl p-4">
          <label className="text-xs font-semibold text-zinc-400">
            Çalışmak istediğiniz İngilizce cümleyi yazın:
          </label>
          <textarea
            rows={2}
            value={customSentence}
            onChange={(e) => {
              setCustomSentence(e.target.value);
              resetAttempt();
            }}
            placeholder="Write or paste an English sentence to shadow..."
            className="mt-2 w-full rounded-xl border border-[#27272A] bg-[#09090B] p-3 text-sm text-white placeholder-zinc-600 focus:border-[#FF4D00] focus:outline-none"
          />
        </div>
      )}

      {/* Main Target Sentence & Word-by-Word Comparison Card */}
      <section className="card-surface rounded-3xl p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
              Hedef Cümle
            </span>
            {sourceMode === 'decks' && currentCard && (
              <span className="rounded-md bg-[#FF4D00]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#FF4D00]">
                {currentCard.word}
              </span>
            )}
          </div>

          {comparison && (
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-bold ${
                  comparison.accuracy >= 85
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35'
                    : comparison.accuracy >= 55
                      ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/35'
                      : 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/35'
                }`}
              >
                {comparison.accuracy >= 85 && <CheckCircle2 className="h-3.5 w-3.5" />}
                Doğruluk: %{comparison.accuracy} ({comparison.matchedCount}/{comparison.totalCount})
              </span>
              <button
                type="button"
                disabled={scoreSaved}
                onClick={handleSaveScore}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition ${
                  scoreSaved
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-[#FF4D00] text-white hover:bg-[#FF621F]'
                }`}
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                {scoreSaved ? 'Seriye Eklendi' : 'Skoru Kaydet'}
              </button>
            </div>
          )}
        </div>

        {/* Highlighted Word-by-Word Pronunciation Display */}
        <div className="mt-4 rounded-2xl border border-[#27272A] bg-[#09090B] p-5">
          {!targetSentence ? (
            <p className="text-sm text-zinc-500">Gölgeleme için bir cümle seçin veya yazın.</p>
          ) : comparison ? (
            <p className="flex flex-wrap gap-x-2 gap-y-2 text-lg font-semibold leading-relaxed sm:text-xl">
              {comparison.items.map((item, idx) => (
                <span
                  key={`${item.normalized}-${idx}`}
                  className={`rounded-lg px-2 py-0.5 transition ${
                    item.matched
                      ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                      : 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40'
                  }`}
                >
                  {item.target}
                </span>
              ))}
            </p>
          ) : (
            <p className="text-lg font-semibold leading-relaxed text-zinc-100 sm:text-xl">
              {targetSentence}
            </p>
          )}

          {sourceMode === 'decks' && currentCard && (
            <p className="mt-3 border-t border-[#27272A]/70 pt-3 text-xs text-zinc-400">
              <strong className="text-zinc-300">{currentCard.word}</strong>
              {currentCard.phonetic && (
                <span className="ml-2 font-mono text-[#FF4D00]">{currentCard.phonetic}</span>
              )}
              {' — '}
              {currentCard.translation}
            </p>
          )}
        </div>

        {/* TTS Speed Controls + Play Button + Local Self-Recorder */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-zinc-500">Hız:</span>
            <div className="inline-flex rounded-xl border border-[#27272A] bg-[#09090B] p-1">
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setSpeed(rate)}
                  className={`rounded-lg px-3 py-1 font-mono text-xs font-semibold transition ${
                    speed === rate
                      ? 'bg-[#FF4D00] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {rate.toFixed(2).replace('.00', '.0')}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!ttsSupported || !targetSentence}
              onClick={handleSpeak}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition active:scale-[0.98] disabled:opacity-40 sm:flex-none ${
                isSpeaking
                  ? 'bg-zinc-800 text-white ring-1 ring-[#FF4D00]'
                  : 'bg-zinc-100 text-[#09090B] hover:bg-white'
              }`}
            >
              {isSpeaking ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current text-[#FF4D00]" />
                  Durdur
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" />
                  Dinle ({speed}x)
                </>
              )}
            </button>

            {recorderSupported && (
              <button
                type="button"
                onClick={handleToggleSelfRecord}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition active:scale-[0.98] sm:flex-none ${
                  isRecordingAudio
                    ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                    : 'border-[#27272A] bg-[#09090B] text-zinc-200 hover:border-zinc-500'
                }`}
              >
                <Radio className={`h-3.5 w-3.5 ${isRecordingAudio ? 'animate-pulse text-rose-400' : 'text-[#FF4D00]'}`} />
                {isRecordingAudio ? 'Kaydı Bitir' : 'Kendi Sesini Kaydet'}
              </button>
            )}
          </div>
        </div>

        {/* Recorded Self-Audio Comparison Bar */}
        {(recordedAudioUrl || recordError) && (
          <div className="mt-4 rounded-2xl border border-[#27272A] bg-[#09090B] p-3.5">
            {recordError ? (
              <p className="text-xs text-rose-300">{recordError}</p>
            ) : (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                  <Play className="h-3.5 w-3.5 text-[#FF4D00]" />
                  <span>Kendi Ses Kaydın (Cihaz İçi):</span>
                </div>
                <audio
                  controls
                  src={recordedAudioUrl || undefined}
                  className="h-9 w-full sm:max-w-xs"
                />
              </div>
            )}
          </div>
        )}

        {/* STT Microphone Recording Control */}
        <div className="mt-6 border-t border-[#27272A] pt-6">
          <div className="flex flex-col items-center gap-4">
            <div className="relative">
              {isListening && (
                <span className="animate-pulse-ring absolute inset-0 rounded-full bg-[#FF4D00]/40" />
              )}
              <button
                type="button"
                disabled={!sttSupported || !targetSentence}
                onClick={handleToggleMic}
                className={`relative flex h-20 w-20 items-center justify-center rounded-full text-white shadow-xl transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 ${
                  isListening
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-[#FF4D00] hover:bg-[#FF621F]'
                }`}
                aria-label={isListening ? 'Dinlemeyi durdur' : 'Mikrofonu başlat ve konuş'}
              >
                {isListening ? <MicOff className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
              </button>
            </div>

            <div className="text-center">
              <p className="text-sm font-semibold text-white">
                {isListening
                  ? 'Dinleniyor... Cümleyi yüksek sesle okuyun'
                  : 'Anlık Telaffuz Analizi (STT) için mikrofona dokunun'}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Doğru kelimeler <span className="text-emerald-400">yeşil</span>, eksik veya hatalı
                kelimeler <span className="text-rose-400">kırmızı</span> vurgulanır.
              </p>
            </div>

            {sttError && (
              <div className="w-full rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-center text-xs text-rose-300">
                {sttError}
              </div>
            )}

            {/* Live Transcript Output */}
            {transcript && (
              <div className="w-full space-y-2 rounded-2xl border border-[#27272A] bg-[#09090B] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Algılanan Konuşmanız
                  </span>
                  <button
                    type="button"
                    onClick={resetAttempt}
                    className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Temizle
                  </button>
                </div>
                <p className="font-mono text-sm leading-relaxed text-zinc-200">{transcript}</p>
                {comparison && comparison.extraWords.length > 0 && (
                  <p className="text-[11px] text-zinc-500">
                    Fazladan algılanan kelimeler:{' '}
                    <span className="font-mono text-rose-400">
                      {comparison.extraWords.join(', ')}
                    </span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
