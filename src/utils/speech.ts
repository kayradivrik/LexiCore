export interface TTSOptions {
  rate?: number;
  voiceName?: string;
  lang?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export interface WordComparisonItem {
  target: string;
  normalized: string;
  matched: boolean;
}

export interface PronunciationComparison {
  items: WordComparisonItem[];
  matchedCount: number;
  totalCount: number;
  accuracy: number; // 0-100
  extraWords: string[];
}

export function isTTSSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getEnglishVoices(): SpeechSynthesisVoice[] {
  if (!isTTSSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  return voices
    .filter((v) => v.lang.toLowerCase().startsWith('en'))
    .sort((a, b) => {
      // Prefer en-US and en-GB local voices
      const score = (v: SpeechSynthesisVoice) =>
        (v.localService ? 2 : 0) +
        (v.lang === 'en-US' ? 3 : v.lang === 'en-GB' ? 2 : 1);
      return score(b) - score(a);
    });
}

export function stopSpeaking(): void {
  if (isTTSSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function speakText(text: string, options: TTSOptions = {}): void {
  if (!isTTSSupported() || !text.trim()) {
    options.onError?.();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = options.lang || 'en-US';
  utterance.rate = options.rate ?? 1.0;
  utterance.pitch = 1.0;

  const voices = getEnglishVoices();
  if (options.voiceName) {
    const preferred = voices.find((v) => v.name === options.voiceName);
    if (preferred) utterance.voice = preferred;
  } else if (voices.length > 0) {
    utterance.voice = voices[0];
  }

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onError?.();

  window.speechSynthesis.speak(utterance);
}

// =========================================================================
// Web Speech Recognition (STT) Types & Helper
// =========================================================================

export interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: {
        transcript: string;
        confidence: number;
      };
    };
  };
}

export interface BrowserSpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  }
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createSpeechRecognition(lang: string = 'en-US'): BrowserSpeechRecognition | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = lang;
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  return recognition;
}

export function getSpeechErrorMessageTr(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Mikrofon erişimi reddedildi. Tarayıcı ayarlarından mikrofon izni verin.';
    case 'no-speech':
      return 'Ses algılanamadı. Mikrofona biraz daha yakın konuşmayı deneyin.';
    case 'audio-capture':
      return 'Aktif bir mikrofon bulunamadı. Cihazınızın ses girişini kontrol edin.';
    case 'network':
      return 'Tarayıcı ses tanıma servisi ağ bağlantısı gerektiriyor olabilir.';
    case 'aborted':
      return 'Dinleme durduruldu.';
    default:
      return `Ses tanıma hatası oluştu (${errorCode}).`;
  }
}

// =========================================================================
// Word-by-Word Pronunciation Alignment (LCS)
// =========================================================================

const CONTRACTION_EXPANSIONS: Record<string, string[]> = {
  "don't": ['do', 'not'],
  "doesn't": ['does', 'not'],
  "didn't": ['did', 'not'],
  "can't": ['cannot'],
  "won't": ['will', 'not'],
  "isn't": ['is', 'not'],
  "aren't": ['are', 'not'],
  "wasn't": ['was', 'not'],
  "weren't": ['were', 'not'],
  "haven't": ['have', 'not'],
  "hasn't": ['has', 'not'],
  "i'm": ['i', 'am'],
  "it's": ['it', 'is'],
  "let's": ['let', 'us'],
  "that's": ['that', 'is'],
  "there's": ['there', 'is'],
  "we're": ['we', 'are'],
  "they're": ['they', 'are'],
  "you're": ['you', 'are'],
  "i'll": ['i', 'will'],
  "we'll": ['we', 'will'],
  "you'll": ['you', 'will'],
  "i've": ['i', 'have'],
  "we've": ['we', 'have'],
};

function cleanToken(word: string): string {
  return word
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^a-z0-9']/g, '')
    .replace(/^'+|'+$/g, '');
}

function expandSpokenTokens(transcript: string): string[] {
  const raw = transcript.trim().split(/\s+/).filter(Boolean);
  const result: string[] = [];
  for (const r of raw) {
    const norm = cleanToken(r);
    if (!norm) continue;
    result.push(norm);
    if (CONTRACTION_EXPANSIONS[norm]) {
      result.push(...CONTRACTION_EXPANSIONS[norm]);
    }
  }
  return result;
}

function wordsMatch(targetNorm: string, spokenNorm: string): boolean {
  if (!targetNorm || !spokenNorm) return false;
  if (targetNorm === spokenNorm) return true;
  if (targetNorm.replace(/'/g, '') === spokenNorm.replace(/'/g, '')) return true;
  // Handle basic number homophones or minor singular/contraction equivalence
  const expanded = CONTRACTION_EXPANSIONS[targetNorm];
  if (expanded && expanded.join('') === spokenNorm) return true;
  return false;
}

/**
 * Compares the target sentence against the user's live spoken transcript using
 * Longest Common Subsequence (LCS) alignment so skipped or extra words do not
 * falsely mark the rest of the sentence as wrong.
 */
export function comparePronunciation(
  targetSentence: string,
  spokenTranscript: string
): PronunciationComparison {
  const targetRawWords = targetSentence.trim().split(/\s+/).filter(Boolean);
  const targetNorms = targetRawWords.map(cleanToken);
  const spokenNorms = expandSpokenTokens(spokenTranscript);

  const m = targetNorms.length;
  const n = spokenNorms.length;

  // DP table for LCS
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (wordsMatch(targetNorms[i], spokenNorms[j])) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  // Backtrack to mark matched target indices and identify extra spoken words
  const matchedTargetIndices = new Set<number>();
  const matchedSpokenIndices = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (wordsMatch(targetNorms[i], spokenNorms[j])) {
      matchedTargetIndices.add(i);
      matchedSpokenIndices.add(j);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }

  const items: WordComparisonItem[] = targetRawWords.map((word, idx) => ({
    target: word,
    normalized: targetNorms[idx],
    matched: matchedTargetIndices.has(idx),
  }));

  const matchedCount = matchedTargetIndices.size;
  const totalCount = targetRawWords.length;
  const accuracy = totalCount > 0 ? Math.round((matchedCount / totalCount) * 100) : 0;

  // Extra words spoken that weren't matched (from raw split, not duplicated expansions)
  const rawSpokenWords = spokenTranscript.trim().split(/\s+/).filter(Boolean);
  const targetSet = new Set(targetNorms);
  const extraWords = rawSpokenWords.filter((w) => {
    const norm = cleanToken(w);
    return norm && !targetSet.has(norm);
  });

  return {
    items,
    matchedCount,
    totalCount,
    accuracy,
    extraWords,
  };
}
